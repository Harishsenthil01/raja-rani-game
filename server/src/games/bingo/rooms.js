// A Paper Bingo table: connects the rules (engine.js) to players, clocks and saved history.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, sanitizeConfig } from './config.js';
import { advance, begin, callNumber, createMatch, endMatch, removePlayer, stepMs, timeUp, viewMatch } from './engine.js';
import { finalRecord, roundRecord } from './record.js';

const TIMING = {
  ...PACE,
  awayTurnSeconds: 15, // an offline player's turn is not worth waiting the full time for
};
const noMatch = () => ({ match: null, matchId: null, names: {}, saved: 0, clock: null });

export class BingoRooms extends GameRooms {
  constructor({ timing = {}, ...rest }) {
    super({ ...rest, game: 'bingo', timing: { ...TIMING, ...timing } });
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
    // Everyone left a match before a single number was called: nothing worth keeping.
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
    if (room.clock?.step !== step) room.clock = { step, opened: now, ends: now + (stepMs(m, this.timing) ?? room.config.turnSeconds * 1000) };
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
    if (m.phase === 'start') begin(m);
    else if (m.phase === 'choose') timeUp(m, { cause: this.isOnline(m.callerId) ? 'timeout' : 'away' });
    else if (m.phase === 'called') advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: save new calls, finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    const { matchId } = room;
    for (const entry of m.log) {
      if (entry.n <= room.saved) continue;
      room.saved = entry.n;
      const detail = roundRecord(m, entry);
      this.background(room, `call ${entry.n}`, () => this.matches.saveRound(matchId, entry.n, detail));
    }
    if (m.phase === 'done' && room.status === 'playing') {
      room.status = 'finished';
      room.finishedAt = Date.now();
      const record = finalRecord(m);
      this.background(room, 'final result', () => this.matches.finish(matchId, record));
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
      const matchId = await this.matches.create({ roomCode: room.code, hostId: room.hostId, settings: { config: room.config, order: match.seats, mode: match.mode }, players: room.players });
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

  /** A player calls a number for the turn they are looking at. */
  call(user, { number, turn }) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      if (room.status !== 'playing') throw new PlayError('No match is being played.');
      callNumber(room.match, { userId: user.id, number, turn });
      this.moved(room);
      this.touch(room);
    });
  }

  /** The host stops the match: most lines wins. */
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

  /** Back to the lobby with the same players and rules. The next match writes new sheets. */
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
