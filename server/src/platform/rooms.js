// Live rooms for the games on Retro Game: everything a multiplayer room needs that has nothing to do with
// the rules of one game. Room codes, joining and leaving, who is online, timers, saving and
// restoring all live here; a game extends GameRooms and supplies its rules through the hooks.
//
// The server's memory is the single source of truth. Every change runs one at a time through
// `exclusive()`, so two taps at once, or a tap and a timer, can never race.

import crypto from 'node:crypto';
import { AWAY_TOO_LONG, Absence, Farewell } from './absence.js';
import { PlayError } from './errors.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const HOST_AWAY_MS = 45_000;

export const normalizeCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export class GameRooms {
  /**
   * @param game    the game's id; its events are `<id>:state`, `<id>:none` and `<id>:kicked`
   * @param store   accounts
   * @param saved   saved rooms and everybody's totals, from createGameStore(sql, game)
   */
  constructor({ game, store, saved, emitToUser, timing = {} }) {
    this.game = game;
    this.store = store;
    this.saved = saved;
    this.emitToUser = emitToUser;
    this.timing = timing;
    this.rooms = new Map(); // code -> room
    this.userRoom = new Map(); // userId -> code
    this.online = new Map(); // userId -> open socket count
    this.timers = new Map(); // `${code}:${name}` -> timeout
    this.writes = new Map(); // code -> chain of database writes
    this.queue = Promise.resolve();
    this.absence = new Absence(this, timing); // who is missing, and for how long the table waits
    this.farewell = new Farewell((userId, event, payload) => this.send(userId, event, payload));
  }

  // ---------- hooks: what a game has to supply

  /** Check a host's settings; returns what to store on the room. Throws PlayError. */
  async settings() { throw new Error('settings() is not implemented'); }
  /** The most players this room takes. */
  capacity() { throw new Error('capacity() is not implemented'); }
  /** True while a match is running, when settings and seats are locked. */
  inPlay(room) { return room.status === 'playing'; }
  /** (Re)start the clock for whatever the match is waiting for. Must be safe to call at any time. */
  arm() {}
  /** Someone is out while a match is running. `why`: 'left', or 'away' if they didn't come back in time. */
  playerLeft() {}
  /** Someone took a seat or gave one up (set by the server, e.g. to turn their mic off). */
  onSeat() {}
  /** Someone is no longer in the room: forget what it kept for them. */
  vacated() {}
  /** What one player may see. */
  stateFor() { throw new Error('stateFor() is not implemented'); }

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
        if (this.rooms.get(room.code) === room) await fn();
      }).catch((e) => console.error(`${this.game} timer ${key} failed`, e));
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
    for (const [key, t] of [...this.timers]) {
      if (!key.startsWith(`${room.code}:`)) continue;
      clearTimeout(t);
      this.timers.delete(key);
    }
  }

  /**
   * Write to the database in the background, in order for each room. A slow or failing database
   * never holds up the table: the write is tried twice, then logged.
   */
  background(room, what, fn) {
    const run = (this.writes.get(room.code) ?? Promise.resolve()).then(async () => {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          return await fn();
        } catch (e) {
          console.error(`${this.game} ${what} not saved (attempt ${attempt})`, e);
        }
      }
    });
    this.writes.set(room.code, run);
    run.then(() => { if (this.writes.get(room.code) === run) this.writes.delete(room.code); });
    return run;
  }

  /** Wait until everything written so far is in the database. */
  async settled() {
    await this.queue;
    while (this.writes.size) await Promise.all(this.writes.values());
  }

  send(userId, event, payload = {}) {
    this.emitToUser(userId, `${this.game}:${event}`, payload);
  }

  broadcast(room) {
    for (const p of room.players) this.send(p.userId, 'state', this.stateFor(room, p.userId));
  }

  /** Something changed: tell everyone in the room and save it shortly. */
  touch(room) {
    room.updatedAt = Date.now();
    this.absence.plan(room);
    this.broadcast(room);
    if (this.timers.has(`${room.code}:save`)) return;
    this.setTimer(room, 'save', 200, () => { this.saveNow(room); });
  }

  saveNow(room) {
    return this.background(room, 'room', () => (this.rooms.get(room.code) === room ? this.saved.saveRoom(room) : null));
  }

  async restore() {
    const saved = await this.saved.loadRooms();
    for (const room of saved) {
      this.rooms.set(room.code, room);
      for (const p of room.players) this.userRoom.set(p.userId, room.code);
      this.absence.reset(room);
      this.arm(room);
    }
    return saved.length;
  }

  async uniqueCode() {
    for (let i = 0; i < 50; i++) {
      const code = [...crypto.randomBytes(6)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
      if (!this.rooms.has(code) && !(await this.store.roomCodeTaken(code))) return code; // checks every game
    }
    throw new Error('Could not allocate a room code');
  }

  // ---------- looking things up

  roomOf(userId) {
    const code = this.userRoom.get(userId);
    return code ? this.rooms.get(code) ?? null : null;
  }

  requireRoom(userId) {
    const room = this.roomOf(userId);
    if (!room) throw new PlayError('You are not in a room.');
    return room;
  }

  requireHost(room, userId) {
    if (room.hostId !== userId) throw new PlayError('Only the host can do that.', 403);
  }

  /** Why this player can't join, or null. */
  blocked(room, userId) {
    if (room.kicked.includes(userId)) return 'The host removed you from this room.';
    if (this.inPlay(room) && room.outed?.includes(userId)) return AWAY_TOO_LONG;
    if (this.inPlay(room)) return 'This match has already started. You can join when it ends.';
    if (room.players.length >= this.capacity(room)) return 'This room is full.';
    return null;
  }

  lookup(rawCode, userId) {
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room) return null;
    const member = room.players.some((p) => p.userId === userId);
    const reason = member ? null : this.blocked(room, userId);
    return {
      game: this.game,
      code: room.code,
      status: room.status,
      hostName: room.players.find((p) => p.userId === room.hostId)?.username ?? null,
      players: room.players.length,
      maxPlayers: this.capacity(room),
      member,
      joinable: !reason,
      reason,
    };
  }

  // ---------- presence

  isOnline(userId) {
    return (this.online.get(userId) ?? 0) > 0;
  }

  anyoneOnline(room) {
    return room.players.some((p) => this.isOnline(p.userId));
  }

  seated(room) {
    return room.players.map((p) => p.userId);
  }

  /** The phone says whether this game is in front of the player. */
  setAway(userId, away) {
    const news = this.absence.setAway(userId, away);
    const back = !away && this.absence.isThere(userId);
    if (news || back) this.presenceChanged(userId);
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
      for (const id of userIds) this.send(id, 'none');
      await this.closeRoom(room); // nobody is left to play
    }
  }

  /**
   * One clock for a step of the match: `room.clock` is { step, opened, ends }. The time only starts again when the
   * match has moved on (`step` has changed). While `userId`, whose turn it is, is missing it stands still, and
   * nobody plays for them. Returns the clock, or null while the table waits.
   */
  stepClock(room, step, ms, userId = null) {
    const now = Date.now();
    if (room.clock?.step !== step) room.clock = { step, opened: now, ends: now + ms };
    const { clock } = room;
    if (userId !== null && this.absence.waitsFor(room, userId)) {
      clock.stopped ??= now;
      this.clearTimer(room, 'clock');
      return null;
    }
    if (clock.stopped) {
      // They are back: the time goes on where it stopped, with enough of it left to see where they are.
      clock.ends = Math.max(clock.ends + now - clock.stopped, now + Math.min(ms, 10_000));
      clock.opened = clock.ends - ms;
      delete clock.stopped;
    }
    return clock;
  }

  connect(userId) {
    const first = !this.isOnline(userId);
    this.online.set(userId, (this.online.get(userId) ?? 0) + 1);
    this.absence.isThere(userId);
    this.farewell.back(userId);
    this.sync(userId);
    if (first) this.presenceChanged(userId);
  }

  disconnect(userId) {
    const n = (this.online.get(userId) ?? 1) - 1;
    if (n > 0) return void this.online.set(userId, n);
    this.online.delete(userId);
    this.presenceChanged(userId);
  }

  presenceChanged(userId) {
    const room = this.roomOf(userId);
    if (!room) return;
    this.exclusive(() => {
      if (this.rooms.get(room.code) !== room) return;
      this.hostBack(room, userId);
      this.absence.plan(room);
      this.arm(room);
      this.watchHost(room);
      this.broadcast(room);
    });
  }

  /** Send one player where they stand, e.g. when their app comes back to the front. */
  sync(userId) {
    const room = this.roomOf(userId);
    if (room) this.send(userId, 'state', this.stateFor(room, userId));
    else this.send(userId, 'none');
  }

  /** If the host drops out for a while, someone who is here stands in, so nobody gets stuck. */
  watchHost(room) {
    if (this.isOnline(room.hostId) || !this.anyoneOnline(room)) return this.clearTimer(room, 'host');
    if (this.timers.has(`${room.code}:host`)) return;
    this.setTimer(room, 'host', this.timing.hostAwayMs ?? HOST_AWAY_MS, () => {
      const next = room.players.find((p) => this.isOnline(p.userId));
      if (this.isOnline(room.hostId) || !next) return;
      room.hostWas ??= room.hostId;
      this.makeHost(room, next);
      this.touch(room);
    });
  }

  /** A host who only lost the connection, or was in another app, is host again on coming back. */
  hostBack(room, userId) {
    if (room.hostWas !== userId || !this.isOnline(userId)) return;
    delete room.hostWas;
    const player = room.players.find((p) => p.userId === userId);
    if (!player || room.hostId === userId) return;
    this.makeHost(room, player);
    this.touch(room);
  }

  makeHost(room, player) {
    room.hostId = player.userId;
  }

  // ---------- accounts

  /** Stop someone whose account was deleted while their phone was still signed in. */
  async requireAccount(user) {
    if ((await this.store.existingUsers([user.id])).has(user.id)) return;
    await this._leave(user.id);
    this.onAccountGone?.(user.id);
    throw new PlayError('This account no longer exists. Please create a new one.');
  }

  /** Remove players whose account was deleted; returns their names. */
  async dropDeleted(room) {
    const exists = await this.store.existingUsers(room.players.map((p) => p.userId));
    const gone = room.players.filter((p) => !exists.has(p.userId));
    for (const p of gone) {
      await this._leave(p.userId);
      this.onAccountGone?.(p.userId);
    }
    return gone.map((p) => p.username);
  }

  renameUser(userId, username) {
    return this.exclusive(() => {
      const room = this.roomOf(userId);
      const p = room?.players.find((x) => x.userId === userId);
      if (!p) return;
      p.username = username;
      this.renamed?.(room, userId, username);
      this.touch(room);
    });
  }

  // ---------- the lobby

  createRoom(user, raw) {
    return this.exclusive(async () => {
      await this.requireAccount(user);
      const settings = await this.settings(user, raw, null);
      await this._leave(user.id);
      const room = {
        code: await this.uniqueCode(),
        hostId: user.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        status: 'lobby',
        players: [{ userId: user.id, username: user.username, ready: true }],
        kicked: [],
        ...settings,
      };
      this.rooms.set(room.code, room);
      this.userRoom.set(user.id, room.code);
      this.touch(room);
      this.onSeat(user.id);
      return room.code;
    });
  }

  updateSettings(user, raw) {
    return this.exclusive(async () => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      if (this.inPlay(room)) throw new PlayError('Settings can only change between matches.');
      const next = await this.settings(user, raw, room);
      if (this.capacity({ ...room, ...next }) < room.players.length) throw new PlayError(`${room.players.length} players are already here. Raise the player limit or remove someone first.`);
      Object.assign(room, next);
      this.touch(room);
    });
  }

  join(user, rawCode) {
    return this.exclusive(async () => {
      await this.requireAccount(user);
      const code = normalizeCode(rawCode);
      const room = this.rooms.get(code);
      if (!room) throw new PlayError('No room with that code. Check it and try again.', 404);
      if (!room.players.some((p) => p.userId === user.id)) {
        const reason = this.blocked(room, user.id);
        if (reason) throw new PlayError(reason);
        await this._leave(user.id);
        room.players.push({ userId: user.id, username: user.username, ready: false });
        this.farewell.forget(user.id);
        this.userRoom.set(user.id, code);
        this.watchHost(room);
        this.touch(room);
        this.onSeat(user.id);
      } else this.touch(room);
      return code;
    });
  }

  setReady(user, ready) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      if (this.inPlay(room)) throw new PlayError('The match has already started.');
      const p = room.players.find((x) => x.userId === user.id);
      p.ready = room.hostId === user.id || Boolean(ready); // the host starts the match, so is always ready
      this.touch(room);
    });
  }

  kick(user, targetId) {
    return this.exclusive(() => {
      const room = this.requireRoom(user.id);
      this.requireHost(room, user.id);
      const id = Number(targetId);
      if (id === user.id) throw new PlayError('You cannot remove yourself.');
      if (this.inPlay(room)) throw new PlayError('Players can only be removed between matches.');
      if (!room.players.some((p) => p.userId === id)) throw new PlayError('That player is not in the room.');
      room.players = room.players.filter((p) => p.userId !== id);
      room.kicked.push(id);
      this.vacated(room, id);
      if (room.hostWas === id) delete room.hostWas;
      this.userRoom.delete(id);
      this.send(id, 'kicked', { code: room.code });
      this.touch(room);
      this.onSeat(id);
    });
  }

  leave(user) {
    return this.exclusive(() => this._leave(user.id));
  }

  /** `why`: 'left' (they wanted to) or 'away' (they didn't come back in time). */
  async _leave(userId, why = 'left') {
    const room = this.roomOf(userId);
    this.userRoom.delete(userId);
    const player = room?.players.find((p) => p.userId === userId);
    if (!player) return;
    room.players = room.players.filter((p) => p !== player);
    this.vacated(room, userId);
    this.absence.forget(room, userId);
    this.send(userId, 'none');
    this.onSeat(userId);
    if (!room.players.length) return this.closeRoom(room);
    if (room.hostWas === userId) delete room.hostWas;
    if (room.hostId === userId) this.makeHost(room, room.players.find((p) => this.isOnline(p.userId)) ?? room.players[0]);
    if (this.inPlay(room)) {
      room.news = { id: (room.news?.id ?? 0) + 1, kind: 'out', why, userId, username: player.username };
      await this.playerLeft(room, player, why);
    }
    this.watchHost(room);
    this.touch(room);
  }

  async closeRoom(room) {
    this.clearAllTimers(room);
    this.rooms.delete(room.code);
    for (const p of room.players) if (this.userRoom.get(p.userId) === room.code) this.userRoom.delete(p.userId);
    await this.background(room, 'closed room', () => this.saved.deleteRoom(room.code));
  }

  /** Close rooms nobody has touched for a while and nobody is connected to. */
  async sweep(maxIdleMs = 6 * 3600_000) {
    for (const room of [...this.rooms.values()]) {
      if (!this.anyoneOnline(room) && Date.now() - room.updatedAt > maxIdleMs) await this.exclusive(() => this.closeRoom(room));
    }
  }
}
