import { GameError } from './game/engine.js';

/**
 * Voice chat for a room. The audio itself flows phone-to-phone (WebRTC, encrypted);
 * the server only relays connection setup between players of the same room and
 * tells everyone who has their mic on. A private talk is sent only to its listener,
 * so other phones never receive that audio at all.
 */
export class Voice {
  /**
   * `channel` goes in front of the event names, so every game has a voice line of its own.
   * `awayMs`: how long a phone may be without connection before its mic counts as off.
   */
  constructor({ rooms, emitToUser, channel = '', awayMs = 20_000 }) {
    this.rooms = rooms;
    this.awayMs = awayMs;
    this.gone = new Map(); // userId -> timer
    this.emitToUser = (userId, event, payload) => emitToUser(userId, channel + event, payload);
    this.live = new Map(); // userId -> { code, to: userId | null }
  }

  members(room) {
    return room.players.filter((p) => !p.left).map((p) => p.userId);
  }

  requireMate(userId, otherId) {
    const room = this.rooms.requireRoom(userId);
    const id = Number(otherId);
    if (id === userId || !this.members(room).includes(id)) throw new GameError('That player is not in your room.');
    return { room, id };
  }

  /** Relay an offer / answer / ICE candidate to another player in the same room. */
  signal(userId, { to, data }) {
    const { id } = this.requireMate(userId, to);
    if (!data || typeof data !== 'object' || JSON.stringify(data).length > 20_000) throw new GameError('Bad voice data.');
    this.emitToUser(id, 'voice:signal', { from: userId, data });
    return { there: this.rooms.isOnline(id) };
  }

  /** Mic on (to everyone, or privately to one player) or off. */
  status(userId, { live, to = null }) {
    const room = this.rooms.requireRoom(userId);
    if (live) {
      const target = to == null ? null : this.requireMate(userId, to).id;
      this.live.set(userId, { code: room.code, to: target });
    } else {
      this.live.delete(userId);
    }
    this.broadcast(room);
    return { live: !!live, to: live ? this.live.get(userId).to : null };
  }

  /** What one viewer may know: who is talking, and whether a private talk is for them. */
  stateFor(room, viewerId) {
    const members = new Set(this.members(room));
    const speakers = [];
    for (const [userId, v] of this.live) {
      if (v.code !== room.code || !members.has(userId)) continue;
      if (v.to !== null && !members.has(v.to)) continue;
      speakers.push({
        userId,
        private: v.to !== null,
        toMe: v.to === viewerId,
        ...(userId === viewerId ? { to: v.to } : {}),
      });
    }
    return { code: room.code, speakers };
  }

  broadcast(room) {
    for (const id of this.members(room)) this.emitToUser(id, 'voice:state', this.stateFor(room, id));
  }

  /** Send the current voice picture to one user (on connect). */
  sync(userId) {
    const room = this.rooms.roomOf(userId);
    if (room) this.emitToUser(userId, 'voice:state', this.stateFor(room, userId));
  }

  /**
   * A phone has lost its connection. Voices go from phone to phone, so they often carry on, and most breaks last a
   * second or two: the mic stays on, and so does a private talk to that player. Only a long absence switches it off.
   */
  away(userId) {
    clearTimeout(this.gone.get(userId));
    const timer = setTimeout(() => this.drop(userId), this.awayMs);
    timer.unref?.();
    this.gone.set(userId, timer);
  }

  back(userId) {
    clearTimeout(this.gone.get(userId));
    this.gone.delete(userId);
  }

  /** Mic off when someone leaves, is removed or stays away; tell whoever was in their room. */
  drop(userId) {
    this.back(userId);
    const v = this.live.get(userId);
    const was = v ? this.rooms.rooms.get(v.code) : null;
    this.live.delete(userId);
    const rooms = new Set(was ? [was] : []);
    // Anyone talking privately to them goes quiet (never fall back to everyone: that would expose a private talk).
    for (const [id, other] of this.live) {
      if (other.to !== userId) continue;
      this.live.delete(id);
      const r = this.rooms.rooms.get(other.code);
      if (r) rooms.add(r);
    }
    const now = this.rooms.roomOf(userId);
    if (now) rooms.add(now);
    for (const r of rooms) this.broadcast(r);
  }
}
