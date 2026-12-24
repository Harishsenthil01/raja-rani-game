// An Ace in Cards table: connects the rules (engine.js) to players, clocks and saved history.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, sanitizeConfig } from './config.js';
import { advance, begin, createMatch, endMatch, isIdle, nextRound, playCard, removePlayer, stepMs, timeUp, viewMatch } from './engine.js';
import { finalRecord, roundRecord } from './record.js';

const TIMING = {
  ...PACE,
  awayTurnSeconds: 10, // an offline player's turn is not worth waiting the full time for
  idleTurnSeconds: 5, // nor is the turn of someone who has let the last ones run out
  goneTurnSeconds: 2, // and least of all if they are offline as well
};
const noMatch = () => ({ match: null, matchId: null, names: {}, saved: 0, clock: null });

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

  playerLeft(room, player) {
    removePlayer(room.match, player.userId);
    this.moved(room);
  }

  closed(room) {
    // Everyone left before a single round was over: nothing worth keeping.
    if (room.matchId && room.status === 'playing' && !room.saved) this.background(room, 'empty match', () => this.matches.discard(room.matchId));
  }

  /** Whoever comes back gets the full time for their turns again. */
  connect(userId) {
    const idle = this.isOnline(userId) ? null : this.roomOf(userId)?.match?.idle;
    if (idle?.[userId]) idle[userId] = 0;
    super.connect(userId);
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
    const now = Date.now();
    const step = `${m.phase}:${m.round}:${m.turn}`;
    if (room.clock?.step !== step) room.clock = { step, opened: now };
    const { opened } = room.clock;
    const choosing = m.phase === 'play';
    let ends = opened + (choosing ? this.turnMs(room) : stepMs(m, this.timing));
    if (choosing && !this.isOnline(m.turnId)) {
      const { awayTurnSeconds, goneTurnSeconds } = this.timing;
      ends = Math.min(ends, Math.max(opened, this.offlineSince(m.turnId)) + (isIdle(m, m.turnId) ? goneTurnSeconds : awayTurnSeconds) * 1000);
    }
    m.opened = opened; // with the deadline, tells a phone that joins late how far along this step is
    m.deadline = ends;
    const wait = choosing ? ends + this.timing.graceMs : ends;
    this.setTimer(room, 'clock', Math.max(0, wait - now), () => this.tick(room));
  }

  turnMs(room) {
    const full = room.config.turnSeconds * 1000;
    return isIdle(room.match, room.match.turnId) ? Math.min(full, this.timing.idleTurnSeconds * 1000) : full;
  }

  // ---------- the match

  tick(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;
    if (m.phase === 'deal') begin(m);
    else if (m.phase === 'play') timeUp(m, { cause: this.isOnline(m.turnId) ? 'timeout' : 'away' });
    else advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: save finished rounds, finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    const { matchId } = room;
    for (const entry of m.log) {
      if (entry.round <= room.saved) continue;
      room.saved = entry.round;
      const detail = roundRecord(entry);
      this.background(room, `round ${entry.round}`, () => this.matches.saveRound(matchId, entry.round, detail));
    }
    if (m.phase === 'done' && room.status === 'playing') {
      room.status = 'finished';
      room.finishedAt = Date.now();
      if (m.log.length) {
        const record = finalRecord(m);
        this.background(room, 'final result', () => this.matches.finish(matchId, record));
      } else this.background(room, 'empty match', () => this.matches.discard(matchId));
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
      const matchId = await this.matches.create({ roomCode: room.code, hostId: room.hostId, settings: { config: room.config, order: match.seats }, players: room.players });
      Object.assign(room, {
        match,
        matchId,
        saved: 0,
        clock: null,
        names: Object.fromEntries(room.players.map((p) => [p.userId, p.username])),
        status: 'playing',
        startedAt: Date.now(),
        finishedAt: null,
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
      if (!room.match.log.length) {
        const { matchId } = room;
        this.background(room, 'empty match', () => this.matches.discard(matchId));
        this.toLobby(room);
      } else {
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
      players: room.players.map((p) => ({ userId: p.userId, username: p.username, ready: Boolean(p.ready), online: this.isOnline(p.userId) })),
      match: room.match && { ...viewMatch(room.match, viewerId), names: room.names, startedAt: room.startedAt, finishedAt: room.finishedAt },
      serverNow: Date.now(),
    };
  }
}
