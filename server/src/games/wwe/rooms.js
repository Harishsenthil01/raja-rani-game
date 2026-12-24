// A WWE Cards table: connects the rules (engine.js) to players, clocks and saved history.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, sanitizeConfig } from './config.js';
import { createMatch, begin, callStat, advance, timeUp, removePlayer, endMatch, viewMatch } from './engine.js';
import { finalRecord, roundRecord } from './record.js';

const TIMING = {
  ...PACE,
  awayTurnSeconds: 20, // an offline player's turn is not worth waiting the full time for
};
const KEEP_LOG = 30;

export class WweRooms extends GameRooms {
  constructor({ cards, timing = {}, ...rest }) {
    super({ ...rest, game: 'wwe', timing: { ...TIMING, ...timing } });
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
    const base = room ? {} : { match: null, matchId: null, names: {}, saved: 0 };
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

  playerLeft(room, player) {
    removePlayer(room.match, player.userId);
    this.moved(room);
  }

  closed(room) {
    // Everyone left a match before a single card was compared: nothing worth keeping.
    if (room.matchId && room.status === 'playing' && !room.saved) this.background(room, 'empty match', () => this.matches.discard(room.matchId));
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
    const now = Date.now();
    const step = `${m.phase}:${m.turn}`;
    if (room.clock?.step !== step) {
      const { dealMs, revealMs, cardMs } = this.timing;
      const ms = m.phase === 'deal' ? dealMs
        : m.phase === 'reveal' ? revealMs + m.showdown.plays.length * cardMs
          : room.config.turnSeconds * 1000;
      room.clock = { step, opened: now, ends: now + ms };
    }
    let { ends } = room.clock;
    if (m.phase === 'choose' && !this.isOnline(m.callerId)) {
      ends = Math.min(ends, Math.max(room.clock.opened, this.offlineSince(m.callerId)) + this.timing.awayTurnSeconds * 1000);
    }
    m.opened = room.clock.opened; // with the deadline, tells a phone that joins late how far along this step is
    m.deadline = ends;
    const wait = m.phase === 'choose' ? ends + this.timing.graceMs : ends;
    this.setTimer(room, 'clock', Math.max(0, wait - now), () => this.tick(room));
  }

  // ---------- the match

  tick(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;
    if (m.phase === 'deal') begin(m);
    else if (m.phase === 'choose') timeUp(m, { cause: this.isOnline(m.callerId) ? 'timeout' : 'away' });
    else if (m.phase === 'reveal') advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: save new results, finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    for (const entry of m.log) {
      if (entry.n <= room.saved) continue;
      room.saved = entry.n;
      const detail = roundRecord(m, entry);
      const { matchId } = room;
      this.background(room, `result ${entry.n}`, () => this.matches.saveRound(matchId, entry.n, detail));
    }
    if (m.log.length > KEEP_LOG * 2) m.log.splice(0, m.log.length - KEEP_LOG); // the rest is in the database
    if (m.phase === 'done' && room.status === 'playing') this.finished(room);
    this.arm(room);
  }

  finished(room) {
    room.status = 'finished';
    room.finishedAt = Date.now();
    this.clearTimer(room, 'clock');
    const { matchId } = room;
    const record = finalRecord(room.match);
    this.background(room, 'final result', () => this.matches.finish(matchId, record));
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
      const matchId = await this.matches.create({ roomCode: room.code, hostId: room.hostId, settings: { config: room.config, set: { id: set.id, name: set.name }, total: match.total }, players: room.players });
      Object.assign(room, {
        match,
        matchId,
        saved: 0,
        clock: null,
        names: Object.fromEntries(room.players.map((p) => [p.userId, p.username])),
        set: { ...room.set, name: set.name, cards: cards.length, attributes: set.attributes },
        status: 'playing',
        startedAt: Date.now(),
        finishedAt: null,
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
      if (!room.match.log.length) {
        const { matchId } = room;
        this.background(room, 'empty match', () => this.matches.discard(matchId));
        this.toLobby(room);
      } else {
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
    Object.assign(room, { status: 'lobby', match: null, matchId: null, names: {}, saved: 0, clock: null });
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
      players: room.players.map((p) => ({ userId: p.userId, username: p.username, ready: Boolean(p.ready), online: this.isOnline(p.userId) })),
      match: room.match && { ...viewMatch(room.match, viewerId), names: room.names, startedAt: room.startedAt, finishedAt: room.finishedAt },
      serverNow: Date.now(),
    };
  }
}
