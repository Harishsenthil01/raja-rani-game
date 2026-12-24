// Room manager: the single source of truth for every live room.
// All mutations run one at a time through `exclusive()`, so concurrent socket
// events (two players clicking at once, a timer firing mid-guess) can never race.

import crypto from 'node:crypto';
import { sanitizeConfig, buildDeck, LIMITS } from './game/config.js';
import { dealRound, applyGuess, applyTimeout, forcedCandidate, candidates, roundResults, viewRound, GameError } from './game/engine.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const DEFAULT_TIMING = { revealMs: 5000, forcedMs: 2200, awayTurnSeconds: 20, hostAwayMs: 45_000 };
const TOO_FEW = 'Not enough players left to continue.';

export const normalizeCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export class RoomManager {
  constructor({ store, emitToUser, timing = {} }) {
    this.store = store;
    this.emitToUser = emitToUser;
    this.timing = { ...DEFAULT_TIMING, ...timing };
    this.rooms = new Map(); // code -> room
    this.userRoom = new Map(); // userId -> code
    this.online = new Map(); // userId -> open socket count
    this.timers = new Map(); // `${code}:${name}` -> timeout
    this.queue = Promise.resolve();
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
      this.arm(room);
    }
    return saved.length;
  }

  touch(room) {
    room.updatedAt = Date.now();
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

  presenceChanged(room, userId) {
    this.exclusive(() => {
      if (this.rooms.get(room.code) !== room) return;
      this.hostBack(room, userId);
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

  /** Save to history. The live table never waits on, or breaks because of, a database problem. */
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
      const inGame = room.status === 'playing' || room.status === 'round_end';
      if (!existing) {
        if (this.activePlayers(room).length >= room.config.maxPlayers) throw new GameError('This room is full.');
        if (inGame && !room.config.allowLateJoin) throw new GameError('This game has already started. Ask the host to allow late joins.');
      }
      if (this.userRoom.get(user.id) !== code) await this._leave(user.id);
      if (existing) existing.left = false; // rejoining mid-round after leaving
      else room.players.push({ userId: user.id, username: user.username, joinedAt: Date.now() });
      this.userRoom.set(user.id, code);
      this.watchHost(room);
      this.touch(room);
      return code;
    });
  }

  leave(user) {
    return this.exclusive(() => this._leave(user.id));
  }

  async _leave(userId) {
    const room = this.roomOf(userId);
    this.userRoom.delete(userId);
    if (!room) return;
    const idx = room.players.findIndex((p) => p.userId === userId);
    if (idx === -1) return;
    const midRound = room.status === 'playing' && room.round?.seats.includes(userId);
    // A seated player who leaves mid-round keeps their seat (the turn timer plays for
    // them) and is removed when the round is scored.
    if (midRound) room.players[idx].left = true;
    else room.players.splice(idx, 1);
    this.emitToUser(userId, 'room:none', {});

    const remaining = this.activePlayers(room);
    if (remaining.length === 0) return this.closeRoom(room);
    if (room.hostWas === userId) delete room.hostWas;
    if (room.hostId === userId) {
      const next = remaining.find((p) => this.isOnline(p.userId)) ?? remaining[0];
      room.hostId = next.userId;
    }
    if (room.status === 'playing') this.arm(room, { keepDeadline: true });
    this.watchHost(room);
    this.touch(room);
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
        id: await this.store.createGame({
          roomCode: room.code,
          hostId: room.hostId,
          config,
          totalRounds: config.rounds,
          players,
        }),
        config,
        totalRounds: config.rounds,
        totals: Object.fromEntries(players.map((p) => [p.userId, 0])),
        history: [],
        standings: null,
        startedAt: Date.now(),
        finishedAt: null,
      };
      await this.dealNext(room);
    });
  }

  async dealNext(room) {
    const game = room.game;
    const players = this.activePlayers(room);
    for (const p of players) {
      if (!(p.userId in game.totals)) {
        game.totals[p.userId] = 0;
        await this.record('late player', () => this.store.addGamePlayer(game.id, p));
      }
    }
    room.round = dealRound({ number: game.history.length + 1, playerIds: players.map((p) => p.userId), config: game.config });
    room.status = 'playing';
    this.setTimer(room, 'reveal', this.timing.revealMs, () => {
      if (room.round?.phase !== 'reveal') return;
      room.round.phase = 'seeking';
      room.round.log.push({ kind: 'start', seekerId: room.round.seekerId, at: Date.now() });
      this.arm(room);
      this.touch(room);
    });
    this.touch(room);
  }

  /** (Re)arm the forced-move and turn timers for the current seeker. */
  arm(room, { keepDeadline = false } = {}) {
    this.clearTimer(room, 'forced');
    const round = room.round;
    if (room.status !== 'playing' || round?.phase !== 'seeking') {
      this.clearTimer(room, 'turn');
      return;
    }
    const forced = forcedCandidate(round);
    if (forced) {
      this.clearTimer(room, 'turn');
      round.turnDeadline = null;
      this.setTimer(room, 'forced', this.timing.forcedMs, () => this.autoGuess(room, forced, 'forced'));
      return;
    }
    const seeker = room.players.find((p) => p.userId === round.seekerId);
    const away = !seeker || seeker.left || !this.isOnline(seeker.userId);
    let seconds = room.game.config.turnSeconds;
    if (away) seconds = seconds ? Math.min(seconds, this.timing.awayTurnSeconds) : this.timing.awayTurnSeconds;
    if (!seconds) {
      this.clearTimer(room, 'turn');
      round.turnDeadline = null;
      return;
    }
    let deadline = Date.now() + seconds * 1000;
    if (keepDeadline && round.turnDeadline) deadline = Math.min(round.turnDeadline, deadline);
    if (keepDeadline && round.turnDeadline && !away) deadline = round.turnDeadline;
    round.turnDeadline = deadline;
    // Out of time: the seeker scores 0 this round and the hidden card is revealed.
    this.setTimer(room, 'turn', Math.max(0, deadline - Date.now()), () => this.timeOut(room));
  }

  async autoGuess(room, accusedId, cause) {
    const round = room.round;
    if (room.status !== 'playing' || round?.phase !== 'seeking') return;
    applyGuess(round, { seekerId: round.seekerId, accusedId, config: room.game.config, cause });
    await this.afterMove(room);
  }

  async timeOut(room) {
    const round = room.round;
    if (room.status !== 'playing' || round?.phase !== 'seeking') return;
    applyTimeout(round);
    await this.afterMove(room);
  }

  /** `turn` is the turn the player was looking at, so that a double tap counts once. */
  guess(user, accusedId, turn) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      if (room.status !== 'playing' || !room.round) throw new GameError('No round is being played.');
      applyGuess(room.round, { seekerId: user.id, accusedId: Number(accusedId), config: room.game.config, cause: 'player', turn });
      await this.afterMove(room);
    });
  }

  async afterMove(room) {
    if (room.round.phase === 'done') {
      this.clearTimer(room, 'turn');
      this.clearTimer(room, 'forced');
      await this.finishRound(room);
    } else {
      this.arm(room);
    }
    this.touch(room);
  }

  async finishRound(room) {
    const { game, round } = room;
    const names = new Map(room.players.map((p) => [p.userId, p.username]));
    const results = roundResults(round).map((r) => ({ ...r, username: names.get(r.userId) ?? 'Player' }));
    for (const r of results) game.totals[r.userId] = (game.totals[r.userId] ?? 0) + r.earned;
    game.history.push({ number: round.number, results, finishedAt: Date.now() });
    await this.record(`round ${round.number}`, () => this.store.saveRound(game.id, round.number, results, game.totals));

    room.players = room.players.filter((p) => !p.left); // drop players who left mid-round
    const enough = this.activePlayers(room).length >= LIMITS.minPlayers;
    if (game.history.length >= game.totalRounds || !enough) await this.finishGame(room, enough ? null : TOO_FEW);
    else room.status = 'round_end';
  }

  async finishGame(room, reason = null) {
    const game = room.game;
    const names = new Map(room.players.map((p) => [p.userId, p.username]));
    for (const h of game.history) for (const r of h.results) if (!names.has(r.userId)) names.set(r.userId, r.username);
    const sorted = Object.entries(game.totals)
      .map(([userId, total]) => ({ userId: Number(userId), username: names.get(Number(userId)) ?? 'Player', total }))
      .sort((a, b) => b.total - a.total);
    let rank = 0;
    game.standings = sorted.map((s, i) => {
      if (i === 0 || s.total < sorted[i - 1].total) rank = i + 1;
      return { ...s, rank };
    });
    game.finishedAt = Date.now();
    game.endReason = reason;
    room.status = 'finished';
    await this.record('final result', () => this.store.finishGame(game.id, game.standings));
  }

  nextRound(user) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      const hostAway = !this.isOnline(room.hostId);
      if (room.hostId !== user.id && !hostAway) throw new GameError('Waiting for the host to start the next round.');
      if (room.status !== 'round_end') throw new GameError('The round is not over yet.');
      if (this.activePlayers(room).length < LIMITS.minPlayers) {
        // Someone left while the results were on screen: the money so far decides.
        await this.finishGame(room, TOO_FEW);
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
        endReason: game.endReason ?? null,
        startedAt: game.startedAt,
        finishedAt: game.finishedAt,
      },
      round: room.round && room.status !== 'lobby' ? viewRound(room.round, viewerId) : null,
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
