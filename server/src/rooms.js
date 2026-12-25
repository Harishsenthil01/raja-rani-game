// Room manager: the single source of truth for every live room.
// All mutations run one at a time through `exclusive()`, so concurrent socket
// events (two players clicking at once, a timer firing mid-guess) can never race.

import { createRajaTotals } from './game/totals.js';
import crypto from 'node:crypto';
import { sanitizeConfig, buildDeck, LIMITS } from './game/config.js';
import { dealRound, applyGuess, applyTimeout, removePlayer, roundResults, targetOf, viewRound, GameError } from './game/engine.js';
import { AWAY_TOO_LONG, Absence, Farewell } from './platform/absence.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const DEFAULT_TIMING = { revealMs: 5000, hostAwayMs: 45_000 };
const TOO_FEW = 'Not enough players left to continue.';

export const normalizeCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export class RoomManager {
  constructor({ store, emitToUser, timing = {} }) {
    this.store = store;
    this.totals = createRajaTotals(store.sql); // what everybody has done, added up
    this.emitToUser = emitToUser;
    this.timing = { ...DEFAULT_TIMING, ...timing };
    this.rooms = new Map(); // code -> room
    this.userRoom = new Map(); // userId -> code
    this.online = new Map(); // userId -> open socket count
    this.timers = new Map(); // `${code}:${name}` -> timeout
    this.queue = Promise.resolve();
    this.absence = new Absence(this, timing); // who is missing, and for how long the table waits
    this.farewell = new Farewell((userId, event, payload) => emitToUser(userId, `room:${event}`, payload));
  }

  // ---------- infrastructure

  exclusive(fn) {
    const run = this.queue.then(fn);
    this.queue = run.catch(() => {});
    return run;
  }

  setTimer(room, name, ms, fn) {
    this.clearTimer(room, name);
    const key = `${room.code}:${name}`;
    const t = setTimeout(() => {
      this.timers.delete(key);
      this.exclusive(async () => {
        if (this.rooms.get(room.code) !== room) return;
        await fn();
      }).catch((e) => console.error(`timer ${key} failed`, e));
    }, ms);
    t.unref?.();
    this.timers.set(key, t);
  }

  clearTimer(room, name) {
    const key = `${room.code}:${name}`;
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
  }

  clearAllTimers(room) {
    for (const key of [...this.timers.keys()]) {
      if (key.startsWith(`${room.code}:`)) {
        clearTimeout(this.timers.get(key));
        this.timers.delete(key);
      }
    }
  }

  isOnline(userId) {
    return (this.online.get(userId) ?? 0) > 0;
  }

  async restore() {
    const saved = await this.store.loadRooms();
    for (const room of saved) {
      this.rooms.set(room.code, room);
      for (const p of room.players) if (!p.left) this.userRoom.set(p.userId, room.code);
      if (room.status === 'playing' && room.round?.phase === 'reveal') room.round.phase = 'seeking';
      if (room.round) room.round.turnDeadline = null;
      this.absence.reset(room);
      this.arm(room);
    }
    return saved.length;
  }

  touch(room) {
    room.updatedAt = Date.now();
    this.absence.plan(room);
    this.broadcast(room);
    this.setTimer(room, 'persist', 200, () => this.store.saveRoom(room));
  }

  broadcast(room) {
    for (const p of room.players) {
      if (!p.left) this.emitToUser(p.userId, 'room:state', this.stateFor(room, p.userId));
    }
  }

  roomOf(userId) {
    const code = this.userRoom.get(userId);
    return code ? this.rooms.get(code) ?? null : null;
  }

  activePlayers(room) {
    return room.players.filter((p) => !p.left);
  }

  seated(room) {
    return this.activePlayers(room).map((p) => p.userId);
  }

  inPlay(room) {
    return room.status === 'playing' || room.status === 'round_end';
  }

  requireRoom(userId) {
    const room = this.roomOf(userId);
    if (!room) throw new GameError('You are not in a room.');
    return room;
  }

  requireHost(room, userId) {
    if (room.hostId !== userId) throw new GameError('Only the host can do that.');
  }

  async uniqueCode() {
    for (let i = 0; i < 50; i++) {
      const bytes = crypto.randomBytes(6);
      const code = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
      if (!this.rooms.has(code) && !(await this.store.roomCodeTaken(code))) return code;
    }
    throw new Error('Could not allocate a room code');
  }

  // ---------- presence

  connect(userId) {
    this.online.set(userId, (this.online.get(userId) ?? 0) + 1);
    this.absence.isThere(userId);
    this.farewell.back(userId);
    const room = this.roomOf(userId);
    if (room) {
      this.emitToUser(userId, 'room:state', this.stateFor(room, userId));
      if (this.online.get(userId) === 1) this.presenceChanged(room, userId);
    } else {
      this.emitToUser(userId, 'room:none', {});
    }
  }

  disconnect(userId) {
    const n = (this.online.get(userId) ?? 1) - 1;
    if (n > 0) return this.online.set(userId, n);
    this.online.delete(userId);
    const room = this.roomOf(userId);
    if (room) this.presenceChanged(room, userId);
  }

  /** The phone says whether this game is in front of the player. */
  setAway(userId, away) {
    const news = this.absence.setAway(userId, away);
    const back = !away && this.absence.isThere(userId);
    const room = this.roomOf(userId);
    if (room && (news || back)) this.presenceChanged(room, userId);
  }

  /** These players didn't come back in time. They are out, and the others go on. */
  async outOfTime(room, userIds) {
    const all = this.seated(room);
    for (const id of userIds) {
      this.farewell.say(id, { code: room.code, playing: this.inPlay(room) }, this.isOnline(id));
      (room.outed ??= []).push(id);
    }
    if (userIds.length < all.length) for (const id of userIds) await this._leave(id, 'away');
    else {
      for (const id of userIds) this.emitToUser(id, 'room:none', {});
      await this.closeRoom(room); // nobody is left to play
    }
  }

  presenceChanged(room, userId) {
    this.exclusive(() => {
      if (this.rooms.get(room.code) !== room) return;
      this.hostBack(room, userId);
      this.absence.plan(room);
      this.arm(room, { keepDeadline: true });
      this.watchHost(room);
      this.broadcast(room);
    });
  }

  /** If the host drops out for a while, someone who is here stands in, so nobody gets stuck. */
  watchHost(room) {
    const here = this.activePlayers(room).filter((p) => this.isOnline(p.userId));
    if (this.isOnline(room.hostId) || !here.length) return this.clearTimer(room, 'host');
    if (this.timers.has(`${room.code}:host`)) return;
    this.setTimer(room, 'host', this.timing.hostAwayMs, () => {
      const next = this.activePlayers(room).find((p) => this.isOnline(p.userId));
      if (this.isOnline(room.hostId) || !next) return;
      room.hostWas ??= room.hostId;
      room.hostId = next.userId;
      this.touch(room);
    });
  }

  /** A host who only lost the connection, or was in another app, is host again on coming back. */
  hostBack(room, userId) {
    if (room.hostWas !== userId || !this.isOnline(userId)) return;
    delete room.hostWas;
    if (room.hostId === userId) return;
    room.hostId = userId;
    this.touch(room);
  }

  // ---------- accounts & saving

  /** Stop someone whose account was deleted while their phone was still signed in. */
  async requireAccount(user) {
    if ((await this.store.existingUsers([user.id])).has(user.id)) return;
    await this._leave(user.id);
    this.onAccountGone?.(user.id);
    throw new GameError('This account no longer exists. Please create a new one.');
  }

  /** Remove players whose account was deleted; returns their names. */
  async dropDeleted(room) {
    const players = this.activePlayers(room);
    const exists = await this.store.existingUsers(players.map((p) => p.userId));
    const gone = players.filter((p) => !exists.has(p.userId));
    for (const p of gone) {
      await this._leave(p.userId);
      this.onAccountGone?.(p.userId);
    }
    return gone.map((p) => p.username);
  }

  /** The live table never waits on, or breaks because of, a database problem. */
  async record(what, fn) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return await fn();
      } catch (e) {
        console.error(`${what} not saved (attempt ${attempt})`, e);
      }
    }
    return undefined;
  }

  // ---------- lobby actions

  createRoom(user, rawConfig) {
    return this.exclusive(async () => {
      const { config, errors } = sanitizeConfig(rawConfig);
      if (errors.length) throw new GameError(errors[0]);
      await this.requireAccount(user);
      await this._leave(user.id);
      const room = {
        code: await this.uniqueCode(),
        hostId: user.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        config,
        players: [{ userId: user.id, username: user.username, joinedAt: Date.now() }],
        kicked: [],
        status: 'lobby',
        game: null,
        round: null,
      };
      this.rooms.set(room.code, room);
      this.userRoom.set(user.id, room.code);
      this.touch(room);
      return room.code;
    });
  }

  join(user, rawCode) {
    return this.exclusive(async () => {
      await this.requireAccount(user);
      const code = normalizeCode(rawCode);
      const room = this.rooms.get(code);
      if (!room) throw new GameError('No room with that ID. Check the code and try again.');
      const existing = room.players.find((p) => p.userId === user.id);
      if (existing && !existing.left) {
        this.userRoom.set(user.id, code);
        this.touch(room);
        return code;
      }
      if (room.kicked.includes(user.id)) throw new GameError('The host removed you from this room.');
      if (this.inPlay(room) && room.outed?.includes(user.id)) throw new GameError(AWAY_TOO_LONG);
      if (this.activePlayers(room).length >= room.config.maxPlayers) throw new GameError('This room is full.');
      if (this.inPlay(room) && !room.config.allowLateJoin) throw new GameError('This game has already started. Ask the host to allow late joins.');
      if (this.userRoom.get(user.id) !== code) await this._leave(user.id);
      room.players.push({ userId: user.id, username: user.username, joinedAt: Date.now() });
      this.farewell.forget(user.id);
      this.userRoom.set(user.id, code);
      this.watchHost(room);
      this.touch(room);
      return code;
    });
  }

  leave(user) {
    return this.exclusive(() => this._leave(user.id));
  }

  /** `why`: 'left' (they wanted to) or 'away' (they didn't come back in time). */
  async _leave(userId, why = 'left') {
    const room = this.roomOf(userId);
    this.userRoom.delete(userId);
    if (!room) return;
    const idx = room.players.findIndex((p) => p.userId === userId);
    if (idx === -1) return;
    const [{ username }] = room.players.splice(idx, 1);
    this.absence.forget(room, userId);
    this.emitToUser(userId, 'room:none', {});
    if (this.inPlay(room)) room.news = { id: (room.news?.id ?? 0) + 1, kind: 'out', why, userId, username };

    const remaining = this.activePlayers(room);
    if (remaining.length === 0) return this.closeRoom(room);
    if (room.hostWas === userId) delete room.hostWas;
    if (room.hostId === userId) {
      const next = remaining.find((p) => this.isOnline(p.userId)) ?? remaining[0];
      room.hostId = next.userId;
    }
    await this.goOnWithout(room, userId, why);
    this.watchHost(room);
    this.touch(room);
  }

  /** Nobody plays for a player who is gone: their card leaves the round, and with too few players the game ends. */
  async goOnWithout(room, userId, why) {
    if (!this.inPlay(room)) return;
    if (this.activePlayers(room).length < LIMITS.minPlayers) return this.tooFew(room);
    if (room.status !== 'playing') return;
    const { round } = room;
    const changed = removePlayer(round, userId, why);
    if (round.phase === 'done') {
      this.clearTimer(room, 'reveal');
      await this.finishRound(room);
    } else if (round.phase === 'seeking') this.arm(room, { keepDeadline: !changed });
  }

  /** The game can't go on with so few. What has been scored decides; without a finished round it's back to the lobby. */
  async tooFew(room) {
    for (const name of ['reveal', 'turn']) this.clearTimer(room, name);
    room.news = { id: (room.news?.id ?? 0) + 1, kind: 'too_few', need: LIMITS.minPlayers };
    if (room.status === 'playing') room.round = null; // an unfinished round is not scored
    if (room.game.history.length) return this.finishGame(room, TOO_FEW);
    Object.assign(room, { status: 'lobby', game: null, round: null });
  }

  async closeRoom(room) {
    this.clearAllTimers(room);
    this.rooms.delete(room.code);
    for (const p of room.players) if (this.userRoom.get(p.userId) === room.code) this.userRoom.delete(p.userId);
    await this.record('closed room', () => this.store.deleteRoom(room.code));
  }

  updateConfig(user, rawConfig) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (!['lobby', 'finished'].includes(room.status)) throw new GameError('Settings can only change between games.');
      const { config, errors } = sanitizeConfig(rawConfig);
      if (errors.length) throw new GameError(errors[0]);
      const count = this.activePlayers(room).length;
      if (config.maxPlayers < count) throw new GameError(`${count} players are already here. Raise the player limit or remove someone first.`);
      room.config = config;
      this.touch(room);
      return config;
    });
  }

  kick(user, targetId) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      targetId = Number(targetId);
      if (targetId === user.id) throw new GameError('You cannot remove yourself.');
      if (!['lobby', 'finished'].includes(room.status)) throw new GameError('Players can only be removed between games.');
      const idx = room.players.findIndex((p) => p.userId === targetId);
      if (idx === -1) throw new GameError('That player is not in the room.');
      room.players.splice(idx, 1);
      room.kicked.push(targetId);
      if (room.hostWas === targetId) delete room.hostWas;
      this.userRoom.delete(targetId);
      this.emitToUser(targetId, 'room:kicked', { code: room.code });
      this.touch(room);
    });
  }

  // ---------- game flow

  start(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (!['lobby', 'finished'].includes(room.status)) throw new GameError('A game is already running.');
      await this.requireAccount(user);
      const gone = await this.dropDeleted(room);
      if (gone.length) throw new GameError(`${gone.join(', ')} left: that account was deleted. Tap Start again to play without them.`);
      const players = this.activePlayers(room);
      if (players.length < LIMITS.minPlayers) throw new GameError(`You need at least ${LIMITS.minPlayers} players to start.`);
      buildDeck(room.config, players.length); // throws a readable error if roles don't fit
      const config = structuredClone(room.config);
      room.game = {
        id: Date.now(),
        config,
        totalRounds: config.rounds,
        totals: Object.fromEntries(players.map((p) => [p.userId, 0])),
        names: Object.fromEntries(players.map((p) => [p.userId, p.username])), // also of those who leave
        history: [],
        standings: null,
        startedAt: Date.now(),
        finishedAt: null,
      };
      room.outed = [];
      await this.dealNext(room);
    });
  }

  async dealNext(room) {
    const game = room.game;
    const players = this.activePlayers(room);
    for (const p of players) {
      (game.names ??= {})[p.userId] = p.username;
      game.totals[p.userId] ??= 0;
    }
    room.round = dealRound({ number: game.history.length + 1, playerIds: players.map((p) => p.userId), config: game.config });
    room.status = 'playing';
    this.setTimer(room, 'reveal', this.timing.revealMs, () => {
      if (room.round?.phase !== 'reveal') return;
      room.round.phase = 'seeking';
      room.round.log.push({ kind: 'start', seekerId: room.round.seekerId, seekerRole: room.round.step, targetRole: targetOf(room.round), at: Date.now() });
      this.arm(room);
      this.touch(room);
    });
    this.touch(room);
  }

  /** (Re)start the clock of the current seeker. While they are missing the turn waits for them. */
  arm(room, { keepDeadline = false } = {}) {
    this.absence.plan(room);
    const round = room.round;
    const full = (room.game?.config.turnSeconds ?? 0) * 1000;
    if (room.status !== 'playing' || round?.phase !== 'seeking' || !full) {
      this.clearTimer(room, 'turn');
      if (round) round.turnDeadline = null;
      return;
    }
    const now = Date.now();
    if (!keepDeadline) round.turnLeft = null;
    if (this.absence.waitsFor(room, round.seekerId)) {
      if (round.turnDeadline) round.turnLeft = keepDeadline ? round.turnDeadline - now : full;
      round.turnDeadline = null;
      this.clearTimer(room, 'turn');
      return;
    }
    // Somebody who has just come back gets what was left of their time, and enough of it to see where they are.
    const left = keepDeadline && round.turnDeadline ? round.turnDeadline - now : round.turnLeft ? Math.min(full, Math.max(round.turnLeft, 10_000)) : full;
    round.turnLeft = null;
    round.turnDeadline = now + left;
    this.setTimer(room, 'turn', Math.max(0, left), () => this.timeOut(room));
  }

  async timeOut(room) {
    const round = room.round;
    if (room.status !== 'playing' || round?.phase !== 'seeking') return;
    this.absence.missedTurn(round.seekerId);
    applyTimeout(round);
    await this.afterMove(room);
  }

  /** `turn` is the turn the player was looking at, so that a double tap counts once. */
  guess(user, accusedId, turn) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      if (room.status !== 'playing' || !room.round) throw new GameError('No round is being played.');
      applyGuess(room.round, { seekerId: user.id, accusedId: Number(accusedId), config: room.game.config, turn });
      this.absence.isThere(user.id);
      await this.afterMove(room);
    });
  }

  async afterMove(room) {
    if (room.round.phase === 'done') {
      this.clearTimer(room, 'turn');
      await this.finishRound(room);
    } else {
      this.arm(room);
    }
    this.touch(room);
  }

  async finishRound(room) {
    const { game, round } = room;
    const results = roundResults(round).map((r) => ({ ...r, username: room.players.find((p) => p.userId === r.userId)?.username ?? game.names?.[r.userId] ?? 'Player' }));
    for (const r of results) game.totals[r.userId] = (game.totals[r.userId] ?? 0) + r.earned;
    game.history.push({ number: round.number, results, finishedAt: Date.now() });

    room.players = room.players.filter((p) => !p.left); // drop players who left mid-round
    const enough = this.activePlayers(room).length >= LIMITS.minPlayers;
    if (game.history.length >= game.totalRounds || !enough) await this.finishGame(room, enough ? null : TOO_FEW);
    else room.status = 'round_end';
  }

  async finishGame(room, reason = null) {
    const game = room.game;
    const names = new Map([...Object.entries(game.names ?? {}).map(([id, name]) => [Number(id), name]), ...room.players.map((p) => [p.userId, p.username])]);
    for (const h of game.history) for (const r of h.results) if (!names.has(r.userId)) names.set(r.userId, r.username);
    // Whoever left keeps their name and money, but comes after everybody who stayed: a winner played to the end.
    const here = new Set(this.seated(room));
    const sorted = Object.entries(game.totals)
      .map(([id, total]) => ({ userId: Number(id), username: names.get(Number(id)) ?? 'Player', total, left: !here.has(Number(id)) }))
      .sort((a, b) => a.left - b.left || b.total - a.total);
    let rank = 0;
    game.standings = sorted.map((s, i) => {
      if (i === 0 || s.total < sorted[i - 1].total || s.left !== sorted[i - 1].left) rank = i + 1;
      return { ...s, rank };
    });
    game.finishedAt = Date.now();
    game.endReason = reason;
    room.status = 'finished';
    await this.record('final result', () => this.totals.add(game));
  }

  nextRound(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      const hostAway = !this.isOnline(room.hostId);
      if (room.hostId !== user.id && !hostAway) throw new GameError('Waiting for the host to start the next round.');
      if (room.status !== 'round_end') throw new GameError('The round is not over yet.');
      if (this.activePlayers(room).length < LIMITS.minPlayers) {
        await this.tooFew(room);
        return this.touch(room);
      }
      await this.dealNext(room);
    });
  }

  endGame(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (!['playing', 'round_end'].includes(room.status)) throw new GameError('No game is running.');
      this.clearAllTimers(room);
      room.round = room.status === 'round_end' ? room.round : null; // an unfinished round is not scored
      room.players = room.players.filter((p) => !p.left);
      if (room.game.history.length === 0) {
        room.status = 'lobby';
        room.game = null;
        room.round = null;
      } else {
        await this.finishGame(room, 'The host ended the game early.');
      }
      this.touch(room);
    });
  }

  playAgain(user) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (room.status !== 'finished') throw new GameError('The game is not over yet.');
      room.status = 'lobby';
      room.game = null;
      room.round = null;
      this.touch(room);
    });
  }

  /** Keep a renamed player's name current in their live room. */
  renameUser(userId, username) {
    return this.exclusive(() => {
      const room = this.roomOf(userId);
      const p = room?.players.find((x) => x.userId === userId);
      if (!p) return;
      p.username = username;
      if (room.game?.names) room.game.names[userId] = username;
      this.touch(room);
    });
  }

  /** Everyone who sits (or sat this game) at the table, for the leaderboard. Members only. */
  memberIds(rawCode, userId) {
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room || !room.players.some((p) => p.userId === userId)) return null;
    const ids = new Set(room.players.map((p) => p.userId));
    for (const id of Object.keys(room.game?.totals ?? {})) ids.add(Number(id));
    return [...ids];
  }

  // ---------- views

  lookup(rawCode, userId) {
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room) return null;
    const host = room.players.find((p) => p.userId === room.hostId);
    const count = this.activePlayers(room).length;
    const member = room.players.some((p) => p.userId === userId && !p.left);
    let reason = null;
    if (!member) {
      if (room.kicked.includes(userId)) reason = 'The host removed you from this room.';
      else if (this.inPlay(room) && room.outed?.includes(userId)) reason = AWAY_TOO_LONG;
      else if (count >= room.config.maxPlayers) reason = 'This room is full.';
      else if (['playing', 'round_end'].includes(room.status) && !room.config.allowLateJoin) reason = 'This game has already started.';
    }
    return {
      code: room.code,
      status: room.status,
      hostName: host?.username ?? null,
      players: count,
      maxPlayers: room.config.maxPlayers,
      member,
      joinable: !reason,
      reason,
    };
  }

  stateFor(room, viewerId) {
    const game = room.game;
    const active = this.activePlayers(room);
    let deckPreview = null;
    try {
      deckPreview = buildDeck(room.config, Math.max(LIMITS.minPlayers, active.length)).map((r) => r.name);
    } catch {
      deckPreview = null;
    }
    return {
      code: room.code,
      me: viewerId,
      hostId: room.hostId,
      status: room.status,
      config: room.config,
      deckPreview,
      players: room.players.map((p) => ({
        userId: p.userId,
        username: p.username,
        online: this.isOnline(p.userId),
        left: Boolean(p.left),
        missing: this.absence.view(room, p.userId), // { why, until }, or null
        seated: Boolean(room.round?.seats.includes(p.userId)),
        total: game?.totals[p.userId] ?? 0,
      })),
      game: game && {
        config: game.config,
        totalRounds: game.totalRounds,
        roundsPlayed: game.history.length,
        totals: game.totals,
        history: game.history,
        standings: game.standings,
        names: game.names ?? {},
        endReason: game.endReason ?? null,
        startedAt: game.startedAt,
        finishedAt: game.finishedAt,
      },
      round: room.round && room.status !== 'lobby' ? viewRound(room.round, viewerId) : null,
      news: room.news ?? null, // somebody is out, or there are too few to go on
      serverNow: Date.now(),
    };
  }

  /** Drop rooms nobody has touched for a while and nobody is connected to. */
  async sweep(maxIdleMs = 6 * 3600_000) {
    for (const room of [...this.rooms.values()]) {
      const anyoneOnline = room.players.some((p) => this.isOnline(p.userId));
      if (!anyoneOnline && Date.now() - room.updatedAt > maxIdleMs) await this.exclusive(() => this.closeRoom(room));
    }
  }
}
