// An Ace in Cards table: connects the rules (engine.js) to players, clocks and what is saved.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, sanitizeConfig } from './config.js';
import { advance, begin, createMatch, endMatch, nextRound, playCard, removePlayer, stepMs, timeUp, viewMatch } from './engine.js';
import { tally } from './record.js';

const TIMING = { ...PACE };
const noMatch = () => ({ match: null, names: {}, clock: null });

export class AceRooms extends GameRooms {
  constructor({ timing = {}, ...rest }) {
    super({ ...rest, game: 'ace', timing: { ...TIMING, ...timing } });
  }

  // ---------- hooks

  async settings(user, raw, room) {
    const { config, errors } = sanitizeConfig(raw);
    if (errors.length) throw new PlayError(errors[0]);
    return { ...(room ? {} : noMatch()), config };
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
   * time only starts again when the match has moved to a new step.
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
    const choosing = m.phase === 'play';
    const clock = this.stepClock(room, `${m.phase}:${m.round}:${m.turn}`, choosing ? room.config.turnSeconds * 1000 : stepMs(m, this.timing), choosing ? m.turnId : null);
    m.opened = clock?.opened ?? null; // with the deadline, tells a phone that joins late how far along this step is
    m.deadline = clock?.ends ?? null;
    if (clock) this.setTimer(room, 'clock', Math.max(0, clock.ends + (choosing ? this.timing.graceMs : 0) - Date.now()), () => this.tick(room));
  }

  // ---------- the match

  tick(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;
    if (m.phase === 'deal') begin(m);
    else if (m.phase === 'play') {
      this.absence.missedTurn(m.turnId);
      timeUp(m);
    }
    else advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    if (m.phase === 'done' && room.status === 'playing') {
      room.status = 'finished';
      room.finishedAt = Date.now();
      const players = m.log.length ? tally(m) : []; // not one round was played to its end: that was no match
      if (players.length) this.background(room, 'final result', () => this.saved.add(players));
    }
    this.arm(room);
  }

  start(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (this.inPlay(room)) throw new PlayError('A match is already running.');
      await this.requireAccount(user);
      const gone = await this.dropDeleted(room);
      if (gone.length) throw new PlayError(`${gone.join(', ')} left: that account was deleted. Tap Start again to play without them.`);
      const match = createMatch({ playerIds: room.players.map((p) => p.userId), config: room.config });
      Object.assign(room, {
        match,
        clock: null,
        names: Object.fromEntries(room.players.map((p) => [p.userId, p.username])),
        status: 'playing',
        startedAt: Date.now(),
        finishedAt: null,
        outed: [],
      });
      this.arm(room);
      this.touch(room);
    });
  }

  /** A player plays a card for the turn they are looking at. */
  play(user, { card, turn }) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      if (room.status !== 'playing') throw new PlayError('No match is being played.');
      playCard(room.match, { userId: user.id, card, turn });
      this.absence.isThere(user.id);
      this.moved(room);
      this.touch(room);
    });
  }

  /** The host doesn't wait for the clock: on to the next round, or to the winner. */
  next(user, { turn }) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (room.status !== 'playing') throw new PlayError('No match is being played.');
      nextRound(room.match, { turn });
      this.moved(room);
      this.touch(room);
    });
  }

  /** The host stops the match. The round that is being played doesn't count. */
  end(user) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (room.status !== 'playing') throw new PlayError('No match is running.');
      if (!room.match.log.length) this.toLobby(room);
      else {
        endMatch(room.match);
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
    Object.assign(room, { status: 'lobby' }, noMatch());
    for (const p of room.players) p.ready = p.userId === room.hostId;
  }

  // ---------- views

  stateFor(room, viewerId) {
    return {
      game: this.game,
      code: room.code,
      me: viewerId,
      hostId: room.hostId,
      status: room.status,
      config: room.config,
      minPlayers: LIMITS.minPlayers,
      players: room.players.map((p) => ({ userId: p.userId, username: p.username, ready: Boolean(p.ready), online: this.isOnline(p.userId), missing: this.absence.view(room, p.userId) })),
      news: room.news ?? null,
      match: room.match && { ...viewMatch(room.match, viewerId), names: room.names, startedAt: room.startedAt, finishedAt: room.finishedAt },
      serverNow: Date.now(),
    };
  }
}
