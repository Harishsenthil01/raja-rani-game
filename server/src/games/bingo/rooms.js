// A Paper Bingo table: connects the rules (engine.js) to players, clocks and what is saved.
//
// Before a match everybody fills in a sheet: `room.sheets` is userId -> { way, grid, ready }. It lives here, is
// saved with the room, and only its owner is ever sent it: the others see who is ready, and nothing else.
// A sheet is only accepted when it is complete, and it can't change while its owner is ready.

import { GameRooms } from '../../platform/rooms.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, PACE, modeOf, sanitizeConfig } from './config.js';
import { advance, begin, callNumber, createMatch, endMatch, removePlayer, stepMs, timeUp, viewMatch } from './engine.js';
import { isSheet, makeOther } from './grid.js';
import { tally } from './record.js';

const TIMING = { ...PACE };
const noMatch = () => ({ match: null, names: {}, clock: null, sheets: {} });

export class BingoRooms extends GameRooms {
  constructor({ timing = {}, ...rest }) {
    super({ ...rest, game: 'bingo', timing: { ...TIMING, ...timing } });
  }

  // ---------- hooks

  async settings(user, raw, room) {
    const { config, errors } = sanitizeConfig(raw);
    if (errors.length) throw new PlayError(errors[0]);
    if (!room) return { ...noMatch(), config };
    // Another size: the sheets that are filled in don't fit any more, so everybody starts again.
    return { config, ...(modeOf(config).id === modeOf(room.config).id ? {} : { sheets: {} }) };
  }

  capacity(room) {
    return room.config.maxPlayers;
  }

  vacated(room, userId) {
    delete room.sheets?.[userId];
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
    const choosing = m.phase === 'choose';
    const clock = this.stepClock(room, `${m.phase}:${m.turn}`, stepMs(m, this.timing) ?? room.config.turnSeconds * 1000, choosing ? m.callerId : null);
    m.opened = clock?.opened ?? null; // with the deadline, tells a phone that joins late how far along this step is
    m.deadline = clock?.ends ?? null;
    if (clock) this.setTimer(room, 'clock', Math.max(0, clock.ends + (choosing ? this.timing.graceMs : 0) - Date.now()), () => this.tick(room));
  }

  // ---------- the match

  tick(room) {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;
    if (m.phase === 'start') begin(m);
    else if (m.phase === 'choose') {
      this.absence.missedTurn(m.callerId);
      timeUp(m);
    }
    else if (m.phase === 'called') advance(m);
    this.moved(room);
    this.touch(room);
  }

  /** The match changed: finish it if it is over, and restart the clock. */
  moved(room) {
    const m = room.match;
    if (m.phase === 'done' && room.status === 'playing') {
      room.status = 'finished';
      room.finishedAt = Date.now();
      const players = m.log.length ? tally(m) : []; // nobody called a number: that was no match
      if (players.length) this.background(room, 'final result', () => this.saved.add(players));
    }
    this.arm(room);
  }

  // ---------- the sheets

  /** The room, if sheets can still be filled in. `mode` is the size the player was looking at. */
  desk(user, mode) {
    const room = this.requireRoom(user.id);
    if (this.inPlay(room)) throw new PlayError('The match has already started.');
    if (room.status !== 'lobby') throw new PlayError('Wait until the host opens the next match.');
    if (mode !== undefined && mode !== modeOf(room.config).id) throw new PlayError('The host has just changed the size. Fill in the new sheet.');
    room.sheets ??= {};
    return room;
  }

  isReady(room, userId) {
    return Boolean(room.sheets?.[userId]?.ready);
  }

  /** A random sheet, unlike every other one in the room. */
  randomSheet(room, userId) {
    const others = Object.entries(room.sheets).filter(([id]) => Number(id) !== userId).map(([, sheet]) => sheet.grid);
    return { way: 'random', grid: makeOther(others, modeOf(room.config)), ready: false };
  }

  /**
   * A player fills in their sheet: `way` is 'random' (the server writes it) or 'own' (they send the `grid` they
   * filled in). Anything else puts the sheet away. Once they are ready it stays as it is, until they take that back.
   */
  fill(user, { way, grid, mode }) {
    return this.exclusive(() => {
      const room = this.desk(user, mode);
      if (this.isReady(room, user.id)) throw new PlayError('You are ready, so your sheet is locked. Tap Change my sheet first.');
      if (way === 'random') room.sheets[user.id] = this.randomSheet(room, user.id);
      else if (way === 'own') {
        if (!isSheet(grid, modeOf(room.config))) throw new PlayError('That sheet is not complete. Every box needs its own number.');
        room.sheets[user.id] = { way, grid: [...grid], ready: false };
      } else delete room.sheets[user.id];
      this.touch(room);
    });
  }

  /** The sheet is full and the player confirms it, or takes that back to change it. */
  setReady(user, ready, mode) {
    return this.exclusive(() => {
      const room = this.desk(user, mode);
      if (ready) {
        // App 2.0.0 has no sheets to fill in and doesn't name a size: it gets a random one.
        if (!room.sheets[user.id] && mode === undefined) room.sheets[user.id] = this.randomSheet(room, user.id);
        if (!room.sheets[user.id]) throw new PlayError('Fill in your sheet first.');
      }
      if (room.sheets[user.id]) room.sheets[user.id].ready = Boolean(ready);
      this.touch(room);
    });
  }

  start(user, mode) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (this.inPlay(room)) throw new PlayError('A match is already running.');
      if (room.status !== 'lobby') throw new PlayError('Open the next match first.');
      await this.requireAccount(user);
      const gone = await this.dropDeleted(room);
      if (gone.length) throw new PlayError(`${gone.join(', ')} left: that account was deleted. Tap Start again to play without them.`);
      if (room.players.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
      room.sheets ??= {};
      if (mode === undefined && !this.isReady(room, user.id)) room.sheets[user.id] = { ...this.randomSheet(room, user.id), ...room.sheets[user.id], ready: true }; // app 2.0.0, as above
      const waiting = room.players.filter((p) => !this.isReady(room, p.userId));
      if (waiting.length) {
        this.touch(room);
        throw new PlayError(`Not ready yet: ${waiting.map((p) => p.username).join(', ')}. The match starts when everybody is.`);
      }
      const match = createMatch({ playerIds: room.players.map((p) => p.userId), config: room.config, sheets: Object.fromEntries(room.players.map((p) => [p.userId, room.sheets[p.userId].grid])) });
      Object.assign(room, {
        match,
        clock: null,
        names: Object.fromEntries(room.players.map((p) => [p.userId, p.username])),
        status: 'playing',
        startedAt: Date.now(),
        finishedAt: null,
        outed: [],
        sheets: {}, // they belong to the match now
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
      this.absence.isThere(user.id);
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
      if (!room.match.log.length) this.toLobby(room);
      else {
        endMatch(room.match);
        this.moved(room);
      }
      this.touch(room);
    });
  }

  /** Back to the lobby with the same players and rules. Everybody fills in a new sheet. */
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
  }

  // ---------- views

  stateFor(room, viewerId) {
    const mine = room.sheets?.[viewerId];
    return {
      game: this.game,
      code: room.code,
      me: viewerId,
      hostId: room.hostId,
      status: room.status,
      config: room.config,
      minPlayers: LIMITS.minPlayers,
      players: room.players.map((p) => ({ userId: p.userId, username: p.username, ready: this.isReady(room, p.userId), online: this.isOnline(p.userId), missing: this.absence.view(room, p.userId) })),
      news: room.news ?? null,
      sheet: mine ? { way: mine.way, grid: mine.grid } : null, // the viewer's own, and nobody else's
      match: room.match && { ...viewMatch(room.match, viewerId), names: room.names, startedAt: room.startedAt, finishedAt: room.finishedAt },
      serverNow: Date.now(),
    };
  }
}
