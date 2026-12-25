// A WWE Cards table (and a Cricket Cards one): connects the rules (engine.js) to players, clocks and what is saved.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, sanitizeConfig } from './config.js';
import { createMatch, begin, callStat, advance, timeUp, removePlayer, endMatch, viewMatch } from './engine.js';
import { tally } from './record.js';

const TIMING = { ...PACE };
const KEEP_LOG = 30;

export class WweRooms extends GameRooms {
  /** `game`: whose table this is. Cricket Cards plays at the same one, with cards of its own. */
  constructor({ cards, game = 'wwe', timing = {}, ...rest }) {
    super({ ...rest, game, timing: { ...TIMING, ...timing } });
    this.cards = cards;
  }

  // ---------- hooks

  async settings(user, raw, room) {
    const { config, errors } = sanitizeConfig(raw);
    if (errors.length) throw new PlayError(errors[0]);
    config.setId ??= this.cards.builtInId;
    // A new host may keep playing with the private set the previous host brought to this room.
    const by = room && config.setId === room.config.setId ? room.set.by : user.id;
    const set = await this.cards.summary(config.setId, by);
    const base = room ? {} : { match: null, names: {} };
    return { ...base, config, set: { ...set, by } };
  }

  capacity(room) {
    return room.config.maxPlayers;
  }

  makeHost(room, player) {
    super.makeHost(room, player);
    player.ready = true;
  }

  renamed(room, userId, username) {
    if (userId in room.names) room.names[userId] = username;
  }

  playerLeft(room, player, why) {
    removePlayer(room.match, player.userId, why);
    this.moved(room);
  }

  /**
   * One clock per table, for whatever the match is waiting for. It can be called at any time: the
   * time left only starts again when the match has moved to a new step.
   */
  arm(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return this.clearTimer(room, 'clock');
    if (!this.anyoneOnline(room)) {
      // Nobody is here, so the match waits for them instead of playing itself out.
      this.clearTimer(room, 'clock');
      room.clock = null;
      m.opened = null;
      m.deadline = null;
      return;
    }
    const { dealMs, revealMs, cardMs, graceMs } = this.timing;
    const choosing = m.phase === 'choose';
    const ms = choosing ? room.config.turnSeconds * 1000 : m.phase === 'deal' ? dealMs : revealMs + m.showdown.plays.length * cardMs;
    const clock = this.stepClock(room, `${m.phase}:${m.turn}`, ms, choosing ? m.callerId : null);
    m.opened = clock?.opened ?? null; // with the deadline, tells a phone that joins late how far along this step is
    m.deadline = clock?.ends ?? null;
    if (clock) this.setTimer(room, 'clock', Math.max(0, clock.ends + (choosing ? graceMs : 0) - Date.now()), () => this.tick(room));
  }

  // ---------- the match

  tick(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;
    if (m.phase === 'deal') begin(m);
    else if (m.phase === 'choose') {
      this.absence.missedTurn(m.callerId);
      timeUp(m);
    }
    else if (m.phase === 'reveal') advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    if (m.log.length > KEEP_LOG * 2) m.log.splice(0, m.log.length - KEEP_LOG);
    if (m.phase === 'done' && room.status === 'playing') this.finished(room);
    this.arm(room);
  }

  finished(room) {
    room.status = 'finished';
    room.finishedAt = Date.now();
    this.clearTimer(room, 'clock');
    if (!room.match.log.length) return; // everybody left before a single card was compared
    const players = tally(room.match);
    this.background(room, 'final result', () => this.saved.add(players));
  }

  start(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (this.inPlay(room)) throw new PlayError('A match is already running.');
      await this.requireAccount(user);
      const gone = await this.dropDeleted(room);
      if (gone.length) throw new PlayError(`${gone.join(', ')} left: that account was deleted. Tap Start again to play without them.`);
      if (room.players.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
      // Read the cards now, so the match uses the latest edits and only cards that are switched on.
      const { set, cards } = await this.cards.deck(room.config.setId, room.set.by);
      const match = createMatch({ playerIds: room.players.map((p) => p.userId), cards, attributes: set.attributes, config: room.config });
      Object.assign(room, {
        match,
        clock: null,
        names: Object.fromEntries(room.players.map((p) => [p.userId, p.username])),
        set: { ...room.set, name: set.name, cards: cards.length, attributes: set.attributes },
        status: 'playing',
        startedAt: Date.now(),
        finishedAt: null,
        outed: [],
      });
      this.arm(room);
      this.touch(room);
    });
  }

  /** A player calls a stat for the turn they are looking at. */
  pick(user, { stat, turn }) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      if (room.status !== 'playing') throw new PlayError('No match is being played.');
      // Any tap shows that they are there, also one that comes too late. Without this, two late taps in a row
      // counted as somebody who had gone, and the whole table waited for them.
      if (this.absence.isThere(user.id)) this.presenceChanged(user.id);
      callStat(room.match, { userId: user.id, stat: String(stat ?? ''), turn: Number(turn) });
      this.moved(room);
      this.touch(room);
    });
  }

  /** The host stops the match: most cards wins. */
  end(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (room.status !== 'playing') throw new PlayError('No match is running.');
      if (!room.match.log.length) this.toLobby(room);
      else {
        endMatch(room.match, 'host');
        this.moved(room);
      }
      this.touch(room);
    });
  }

  /** Back to the lobby with the same players and rules. */
  again(user) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      if (this.isOnline(room.hostId)) this.requireHost(room, user.id);
      if (room.status !== 'finished') throw new PlayError('The match is not over yet.');
      this.toLobby(room);
      this.touch(room);
    });
  }

  toLobby(room) {
    this.clearTimer(room, 'clock');
    Object.assign(room, { status: 'lobby', match: null, names: {}, clock: null });
    for (const p of room.players) p.ready = p.userId === room.hostId;
  }

  // ---------- views

  stateFor(room, viewerId) {
    const { id, name, cards, attributes } = room.set;
    return {
      game: this.game,
      code: room.code,
      me: viewerId,
      hostId: room.hostId,
      status: room.status,
      config: room.config,
      set: { id, name, cards, attributes },
      minPlayers: LIMITS.minPlayers,
      players: room.players.map((p) => ({ userId: p.userId, username: p.username, ready: Boolean(p.ready), online: this.isOnline(p.userId), missing: this.absence.view(room, p.userId) })),
      news: room.news ?? null,
      match: room.match && { ...viewMatch(room.match, viewerId), names: room.names, startedAt: room.startedAt, finishedAt: room.finishedAt },
      serverNow: Date.now(),
    };
  }
}
