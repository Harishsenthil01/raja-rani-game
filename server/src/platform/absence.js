// Players who are not at the table: the same rules for every game on Retro Game.
//
// Nobody ever plays for somebody else. When a player loses the connection, minimises the app or opens another
// page, the others see it at once, the player has some time to come back, and a turn of theirs waits meanwhile.
// Whoever comes back finds everything as it was. Whoever doesn't is taken out of the match for good, and the
// others play on, or the match ends if too few are left.
//
// `room.missing` holds userId -> { why, since, playing } for everybody who is missing right now.

const seconds = (name, usual) => (Number(process.env[name]) > 0 ? Number(process.env[name]) : usual) * 1000;

export const BACK = {
  backMs: seconds('RECONNECT_SECONDS', 60), // how long a match waits for a player
  lobbyBackMs: seconds('LOBBY_AWAY_SECONDS', 600), // before and after a match there is no hurry: they may be sending the code to friends
  missedTurns: 2, // so many turns in a row without a move: are they still there?
};

export class Absence {
  /**
   * `rooms`: the game's room manager. It has isOnline(userId), roomOf(userId), inPlay(room), seated(room) (the ids of
   * everybody in the room), setTimer, clearTimer, and outOfTime(room, userIds), which takes people out.
   */
  constructor(rooms, timing = {}) {
    this.rooms = rooms;
    this.timing = { ...BACK, ...timing };
    this.elsewhere = new Set(); // userIds with a connection, but without this game in front of them
    this.idle = new Map(); // userId -> turns in a row that ran out
  }

  /** Why somebody is missing, or null. */
  why(room, userId) {
    if (!this.rooms.isOnline(userId)) return 'offline';
    if (this.elsewhere.has(userId)) return 'away';
    if (this.rooms.inPlay(room) && (this.idle.get(userId) ?? 0) >= this.timing.missedTurns) return 'idle';
    return null;
  }

  /** The phone says whether this game is in front. True if that is news. */
  setAway(userId, away) {
    if (away === this.elsewhere.has(userId)) return false;
    if (away) this.elsewhere.add(userId);
    else this.elsewhere.delete(userId);
    return true;
  }

  /** Their time ran out without a move. */
  missedTurn(userId) {
    this.idle.set(userId, (this.idle.get(userId) ?? 0) + 1);
  }

  /** They did something, or said that they are there. True if they counted as missing until now. */
  isThere(userId) {
    const was = (this.idle.get(userId) ?? 0) >= this.timing.missedTurns;
    this.idle.delete(userId);
    return was;
  }

  /** When this player's time to come back is over. */
  until({ since, playing }) {
    return since + (playing ? this.timing.backMs : this.timing.lobbyBackMs);
  }

  /** The player the table is waiting for, or null: their turn doesn't start, and nobody plays it for them. */
  waitsFor(room, userId) {
    return this.rooms.inPlay(room) ? room.missing?.[userId] ?? null : null;
  }

  /** What the others may know about it. */
  view(room, userId) {
    const m = room.missing?.[userId];
    return m ? { why: m.why, until: this.until(m) } : null;
  }

  /** Look who is missing, and set the clock for whoever's time is over first. It can be called at any time. */
  plan(room) {
    const now = Date.now();
    const playing = this.rooms.inPlay(room);
    const before = room.missing ?? {};
    const missing = {};
    for (const userId of this.rooms.seated(room)) {
      const why = this.why(room, userId);
      if (!why) continue;
      const m = before[userId];
      missing[userId] = m && m.playing === playing ? { ...m, why } : { why, since: now, playing };
    }
    room.missing = missing;
    const all = Object.values(missing);
    if (!all.length) return this.rooms.clearTimer(room, 'missing');
    this.rooms.setTimer(room, 'missing', Math.max(0, Math.min(...all.map((m) => this.until(m))) - now), () => this.expire(room));
  }

  async expire(room) {
    const now = Date.now();
    this.plan(room); // whoever has just come back is not missing any more
    const over = Object.entries(room.missing).filter(([, m]) => this.until(m) <= now).sort((a, b) => a[1].since - b[1].since).map(([id]) => Number(id));
    if (over.length) await this.rooms.outOfTime(room, over);
  }

  /** After a restart nobody is connected yet. Everybody gets the full time from now on. */
  reset(room) {
    room.missing = {};
  }

  forget(room, userId) {
    this.idle.delete(userId);
    if (room.missing) delete room.missing[userId];
  }
}

export const AWAY_TOO_LONG = 'You were away for too long, so this match goes on without you. You can join again when it ends.';

/**
 * Tells people who were taken out why, also if they only come back later.
 */
export class Farewell {
  constructor(send, keepMs = 3600_000) {
    this.send = send;
    this.keepMs = keepMs;
    this.waiting = new Map(); // userId -> { from, at }
  }

  /** `from`: { code, playing }, the room and whether a match was running. */
  say(userId, from, reachable) {
    if (reachable) this.send(userId, 'removed', from); // the app is only minimised, so this may still arrive
    else this.waiting.set(userId, { from, at: Date.now() });
  }

  /** They are back: tell them once. */
  back(userId) {
    const w = this.waiting.get(userId);
    if (!w) return;
    this.waiting.delete(userId);
    if (Date.now() - w.at < this.keepMs) this.send(userId, 'removed', w.from);
  }

  /** They have joined a room again, so it is over. */
  forget(userId) {
    this.waiting.delete(userId);
  }
}
