// A referee for Paper Bingo, for the tests. It knows the rules as they are written for the players, crosses out every
// number on every sheet itself and counts the lines. Nothing in here comes from the game's code, so a mistake there
// can't agree with itself. All it gets is the sheets as their owners saw them and what the phones were told; it throws
// at the first thing that isn't what the rules say.

import assert from 'node:assert/strict';

const byId = (rows) => [...rows].sort((a, b) => a.userId - b.userId);
/** The sizes a host can choose: boxes in a row → the word, one letter for every line that is needed. */
export const WORDS = { 5: 'BINGO', 6: 'BINGOO', 7: 'BINGOOO', 8: 'BINGOOOO' };

/** A paper sheet: rows of numbers, and a cross on each one that was called. */
class Sheet {
  constructor(numbers, size) {
    assert.equal(numbers.length, size * size, 'a sheet has a number in every box');
    assert.deepEqual([...numbers].sort((a, b) => a - b), Array.from({ length: size * size }, (_, i) => i + 1), 'every number is on a sheet once');
    this.size = size;
    this.rows = Array.from({ length: size }, (_, r) => numbers.slice(r * size, (r + 1) * size));
    this.crossed = new Set();
  }

  cross(n) { this.crossed.add(n); }

  /** The complete lines: rows from the top, columns from the left, then the diagonal from the top left and the one from the top right. */
  lines() {
    const { size, rows, crossed } = this;
    const line = (at) => Array.from({ length: size }, (_, i) => at(i)).every((n) => crossed.has(n));
    const full = [];
    for (let r = 0; r < size; r++) if (line((i) => rows[r][i])) full.push(r);
    for (let c = 0; c < size; c++) if (line((i) => rows[i][c])) full.push(size + c);
    if (line((i) => rows[i][i])) full.push(2 * size);
    if (line((i) => rows[i][size - 1 - i])) full.push(2 * size + 1);
    return full;
  }
}

/** What the referee needs of a table a phone was shown. */
export function told({ match: m, status }) {
  if (!m) return null;
  const { phase, mode, seats, out, round, turn, starterId, callerId, called, calls, progress, mine, last, event, result, sheets, opened, deadline } = m;
  return structuredClone({ status, phase, mode, seats, out, round, turn, starterId, callerId, called, calls, progress, mine, last, event, result, sheets, opened, deadline });
}
const key = (m) => `${m.turn} ${m.phase} ${m.event?.id ?? 0}`;

export class BingoReferee {
  /** `sheets`: { id: numbers, row by row } as each owner had them when the match began. `rules`: the host's. */
  constructor({ seats, size, sheets, rules, starter }) {
    this.sheets = Object.fromEntries(seats.map((id) => [id, new Sheet(sheets[id], size)]));
    const all = seats.map((id) => sheets[id].join());
    Object.assign(this, { seats: [...seats], size, need: WORDS[size].length, rules, starter, caller: starter, phase: 'start', turn: 0, called: [], calls: [], round: 1, spoken: [], gone: [], event: 0, last: null, result: null, alike: all.length - new Set(all).size });
    this.count = Object.fromEntries(seats.map((id) => [id, 0]));
    this.lines = Object.fromEntries(seats.map((id) => [id, []]));
    this.by = Object.fromEntries(seats.map((id) => [id, { own: 0, auto: 0 }]));
    this.moments = new Map();
    if (rules.starter === 'first') assert.equal(starter, seats[0], 'the first in the list starts');
  }

  here() { return this.seats.filter((id) => !this.gone.includes(id)); }
  after(id, among) {
    const at = this.seats.indexOf(id) + 1;
    return [...this.seats.slice(at), ...this.seats.slice(0, at)].find((x) => among.includes(x));
  }

  open(id) {
    if (this.spoken.includes(id)) { this.round += 1; this.spoken = []; } // everybody has called once
    Object.assign(this, { phase: 'choose', turn: this.turn + 1, caller: id, last: null });
  }

  /** A number is called and crossed out on every sheet at once. */
  call(n, cause) {
    const about = `call ${this.called.length + 1}: ${n} by ${this.caller}`;
    assert.equal(this.phase, 'choose', about);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= this.size ** 2, `${about} isn’t a number of this size`);
    assert.ok(!this.called.includes(n), `${about}, which had been called before`);
    this.called.push(n);
    this.spoken.push(this.caller);
    this.by[this.caller][cause === 'player' ? 'own' : 'auto'] += 1;
    const gained = {};
    for (const id of this.seats) {
      this.sheets[id].cross(n);
      if (this.gone.includes(id)) continue; // their sheet doesn't count any more
      const now = this.sheets[id].lines();
      const fresh = now.filter((l) => !this.lines[id].includes(l));
      if (fresh.length) gained[id] = fresh;
      this.lines[id].push(...fresh);
    }
    const done = this.here().filter((id) => this.lines[id].length >= this.need);
    let winners = done;
    if (done.length > 1 && this.rules.tieRule === 'caller') winners = [done.includes(this.caller) ? this.caller : this.after(this.caller, done)];
    if (done.length > 1 && this.rules.tieRule === 'lines') winners = this.longest(done);
    this.calls.push({ n: this.called.length, round: this.round, callerId: this.caller, number: n, cause });
    this.last = { n: this.called.length, number: n, callerId: this.caller, cause, gained, winners };
    this.phase = 'called';
  }
  longest(ids) { const most = Math.max(...ids.map((id) => this.lines[id].length)); return ids.filter((id) => this.lines[id].length === most); }

  goOn() {
    if (this.last.winners.length) return this.end('bingo', this.last.winners);
    if (this.here().length < 2) return this.end('last_player', this.here());
    if (this.called.length === this.size ** 2) return this.end('numbers', this.longest(this.here()).filter((id) => this.lines[id].length));
    return this.open(this.after(this.caller, this.here()));
  }

  leave(id) {
    if (this.phase === 'called' && this.last.winners.includes(id)) return undefined; // just won: that stands
    this.gone.push(id);
    if (this.phase === 'called') return undefined;
    if (this.here().length < 2) return this.end('last_player', this.here());
    if (this.caller !== id) return undefined;
    const next = this.after(id, this.here());
    if (this.phase !== 'start') return this.open(next);
    Object.assign(this, { caller: next, starter: next });
    return undefined;
  }

  end(reason, winners) {
    const group = (id) => (winners.includes(id) ? 0 : this.gone.includes(id) ? 2 : 1);
    const before = (a, b) => group(a) < group(b) || (group(a) === group(b) && group(a) > 0 && this.lines[a].length > this.lines[b].length);
    const rows = this.seats.map((id) => ({
      userId: id, left: this.gone.includes(id), lines: this.lines[id].length, letters: Math.min(this.need, this.lines[id].length),
      rank: winners.length ? 1 + this.seats.filter((o) => before(o, id)).length : null, ...this.by[id],
    }));
    this.result = { reason, winnerIds: [...winners].sort((a, b) => a - b), calls: this.called.length, rounds: this.calls.at(-1)?.round ?? 0, rows: byId(rows) };
    Object.assign(this, { phase: 'done', last: null });
  }

  /* ---------- following a match */

  follow(states) {
    for (const m of states) {
      const about = `turn ${m.turn}, ${m.phase}, ${m.called.length} numbers called`;
      const there = () => this.phase === m.phase && this.turn === m.turn;
      const left = m.event && m.event.id !== this.event;
      if (left) { this.event = m.event.id; this.leave(m.event.userId); }
      for (let i = 0; i < 3 && !there(); i++) this.step(m, about);
      assert.ok(there(), `${about}: by the rules it is turn ${this.turn}, ${this.phase}`);
      assert.deepEqual(open(m), this.moment(), about);
      this.moments.set(key(m), { open: this.moment(), lines: structuredClone(this.lines), gained: structuredClone(this.last?.gained ?? {}) });
    }
    return this;
  }

  step(m, about) {
    if (this.phase === 'start') this.open(this.caller);
    else if (this.phase === 'called') this.goOn();
    else if (this.phase === 'done') assert.fail(`${about}: the match goes on after its end`);
    else if (m.phase === 'done' && m.result.reason === 'host') this.end('host', this.longest(this.here()).filter((id) => this.lines[id].length));
    else {
      const now = m.calls[this.calls.length];
      assert.ok(now, `${about}: nobody has called a number`);
      this.call(now.number, now.cause);
    }
  }

  moment() {
    const { phase, turn, round, last } = this;
    return {
      phase, turn, round, seats: this.seats, callerId: this.caller, starterId: this.starter, called: [...this.called], calls: this.calls.map((c) => ({ ...c })), out: [...this.gone],
      progress: Object.fromEntries(this.seats.map((id) => [id, this.lines[id].length])),
      last: last && { n: last.n, number: last.number, callerId: last.callerId, cause: last.cause, winners: [...last.winners].sort((a, b) => a - b), gained: Object.fromEntries(Object.entries(last.gained).map(([id, l]) => [id, l.length])) },
      result: this.result, word: WORDS[this.size],
    };
  }

  /** The same match on another phone: was it told the same, and shown no sheet but its own? */
  saw(me, states, { hidden = () => false } = {}) {
    for (const m of states) {
      const at = this.moments.get(key(m));
      const about = `phone of ${me}, turn ${m.turn}, ${m.phase}`;
      assert.ok(at, `${about}: nobody else was told of this`);
      assert.deepEqual(open(m), at.open, about);
      if (hidden(m)) assert.equal(m.mine, null, `${about}: no sheet is open`);
      else {
        assert.deepEqual(m.mine.grid, this.sheets[me].rows.flat(), `${about}: its own sheet, always the same`);
        assert.deepEqual(m.mine.lines, at.lines[me], `${about}: its own lines`);
        if (m.last) assert.deepEqual(m.last.mine, at.gained[me] ?? [], `${about}: its own new lines`);
      }
      // Of the others it says how many lines they have, never which. At the end the winners show their sheets.
      if (m.phase !== 'done') assert.equal(m.sheets, null, `${about}: a sheet of somebody else`);
      else assert.deepEqual(m.sheets, Object.fromEntries(this.result.winnerIds.map((id) => [id, { grid: this.sheets[id].rows.flat(), lines: this.lines[id] }])), `${about}: the winners’ sheets`);
    }
    return states.length;
  }
}

/** The part of a table that is the same for everybody. */
const open = ({ phase, turn, round, seats, callerId, starterId, called, calls, out, progress, last, result, mode }) => ({
  phase, turn, round, seats, callerId, starterId, called, calls, out: out.map((o) => o.userId), progress,
  last: last && { n: last.n, number: last.number, callerId: last.callerId, cause: last.cause, winners: [...last.winners].sort((a, b) => a - b), gained: last.gained },
  result: result && { reason: result.reason, winnerIds: [...result.winnerIds].sort((a, b) => a - b), calls: result.calls, rounds: result.rounds, rows: byId(result.standings) },
  word: mode.letters,
});
