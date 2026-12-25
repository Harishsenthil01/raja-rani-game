// A referee for WWE Cards and Cricket Cards, for the tests. It knows the rules as they are written for the players,
// keeps piles of its own and works out every comparison by itself. Nothing in here comes from the game's code, so a
// mistake there can't agree with itself. It gets the cards as they were dealt, follows everything the phones were
// told, and throws at the first thing that isn't what the rules say.

import assert from 'node:assert/strict';

const MOST = 'most';
const LEAST = 'least';
const CAREER = {
  matches: MOST, runs: MOST, top: 'score', average: MOST, strike: MOST, hundreds: MOST, fifties: MOST,
  wickets: MOST, bowling: LEAST, economy: LEAST, best: 'bowling', catches: MOST,
};
/** Which value wins, in the order the stats are printed. Written out by hand on purpose, not read from the game. */
export const WINS = {
  wwe: { rank: LEAST, fights: MOST, chest: MOST, biceps: MOST, height: MOST, weight: MOST },
  ipl: { ...CAREER, sixes: MOST },
  odi: Object.fromEntries(Object.entries(CAREER).filter(([stat]) => stat !== 'strike')), // most ODI cards say N/A for the strike rate, so it isn't played
};

/** A figure as it is printed ("200*", "5/32", 45.3) → numbers in which the better one is larger. Null for N/A. */
export function strength(printed, how) {
  if (printed === null || printed === undefined) return null;
  const text = String(printed);
  if (how === 'bowling') {
    const [wickets, runs] = text.split('/').map(Number);
    return [wickets, -runs]; // more wickets, then fewer runs
  }
  if (how === 'score') return [Number.parseInt(text, 10), text.endsWith('*') ? 1 : 0]; // not out is worth more
  return [how === LEAST ? -Number(text) : Number(text)];
}
/** More than 0: a is the better one. Any figure beats none. */
export const compare = (a, b) => (a && b ? a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0) : Number(Boolean(a)) - Number(Boolean(b)));

/** What the referee needs of a table a phone was shown. Matches are long, so the rest isn't kept. */
export function told({ match: m, status }) {
  if (!m) return null;
  const { phase, turn, round, tieBreak, callerId, contenders, counts, pot, total, callable, event, showdown: s, deadline, opened, result } = m;
  return {
    status, phase, turn, round, tieBreak, callerId, contenders: [...contenders], counts: { ...counts }, pot, total, callable: [...callable], deadline, opened,
    event: event && { ...event },
    out: m.out.map((o) => [o.userId, o.round]),
    cards: Object.fromEntries(Object.entries(m.cards).map(([id, card]) => [id, card.id])),
    shown: s && { callerId: s.callerId, stat: s.stat, cause: s.cause, plays: s.plays.map((p) => [p.userId, p.cardId]), winnerId: s.winnerId, collected: s.collected, tied: [...s.tied], by: s.by },
    result: result && structuredClone(result),
  };
}

export class Referee {
  /**
   * seats   the players' ids in the order they sit
   * piles   { id: [card ids, the top card first] } as they were dealt;  pot: the cards that were left over
   * first   who was picked to start
   * card    (card id) => { name, figures: { stat: as printed, or null } }
   * wins    one of WINS
   * rules   { tieRule, timeoutRule, nextTurn, maxRounds, openCards }
   */
  constructor({ seats, piles, pot = [], first, card, wins, rules }) {
    Object.assign(this, { seats: [...seats], card, wins, rules, caller: first, opener: first, playing: [...seats], pot: [...pot] });
    this.piles = Object.fromEntries(seats.map((id) => [id, [...piles[id]]]));
    Object.assign(this, { phase: 'deal', turn: 0, round: 1, extra: 0, skipped: 0, out: [], tie: null, shown: null, lastWinner: null, result: null, event: 0 });
    this.lines = []; // the whole match, one line for each comparison
    this.moments = new Map(); // what every phone has to be told, and when
    this.deck = [...Object.values(this.piles).flat(), ...this.pot].sort();
    assert.equal(new Set(this.deck).size, this.deck.length, 'every card is dealt once');
  }

  /* ---------- the table */

  has(id) { return this.piles[id].length; }
  holding() { return this.seats.filter((id) => this.has(id)); }
  /** The first of `among` who sits after `id`. */
  after(id, among) {
    const at = this.seats.indexOf(id) + 1;
    return [...this.seats.slice(at), ...this.seats.slice(0, at)].find((x) => among.includes(x));
  }
  open(caller) { Object.assign(this, { phase: 'choose', turn: this.turn + 1, caller, shown: null }); }
  emptyHanded() { for (const id of this.seats) if (!this.has(id) && !this.out.some((o) => o.id === id)) this.out.push({ id, round: this.round }); }

  /* ---------- what happens */

  /** Everybody's top card is compared on one stat. The best takes them all, and what waits in the pot. */
  call(stat, cause) {
    const how = this.wins[stat];
    assert.ok(how, `"${stat}" is not a stat that is played here`);
    const own = this.card(this.piles[this.caller][0]);
    if (cause !== 'tie') assert.notEqual(own.figures[stat], null, `${own.name} has no ${stat}, so it can’t be called`);
    if (cause === 'timeout') assert.ok(this.rules.timeoutRule === 'random' || this.skipped === this.playing.length - 1, 'the clock calls a stat only when the rule says so');
    const inPot = this.pot.length;
    const plays = this.playing.map((id) => { const card = this.piles[id].shift(); return { id, card, figure: this.card(card).figures[stat] }; });
    const best = (list, key) => list.filter((a) => list.every((b) => compare(strength(this.card(a.card).figures[key], this.wins[key]), strength(this.card(b.card).figures[key], this.wins[key])) >= 0));
    const top = best(plays, stat);
    let winner = top.length === 1 ? top[0].id : null;
    let by = 'stat';
    let again = [];
    if (winner === null) {
      // A tie. Whoever still has a card plays on for the pot; if that is nobody, the cards on the table decide it.
      again = (this.rules.tieRule === 'tied' ? top.map((p) => p.id) : this.playing).filter((id) => this.has(id));
      if (again.length === 1) [winner, by] = [again[0], 'last'];
      if (again.length === 0) {
        let level = top;
        for (const key of Object.keys(this.wins)) if (key !== stat && level.length > 1) level = best(level, key);
        const ids = level.map((p) => p.id);
        [winner, by] = [ids.includes(this.caller) ? this.caller : this.after(this.caller, ids), 'countback'];
      }
    }
    if (winner === null) {
      this.pot.push(...plays.map((p) => p.card));
      this.tie = { ids: again, stat };
    } else {
      // The winner's own card goes under their pile first, then the others round the table, then the pot.
      const at = this.seats.indexOf(winner);
      const round = [...this.seats.slice(at), ...this.seats.slice(0, at)];
      this.piles[winner].push(...round.flatMap((id) => plays.filter((p) => p.id === id).map((p) => p.card)), ...this.pot.splice(0));
      this.lastWinner = winner;
      this.tie = null;
    }
    this.emptyHanded();
    this.skipped = 0;
    this.phase = 'reveal';
    this.shown = { callerId: this.caller, stat, cause, plays: plays.map((p) => [p.id, p.card]), winnerId: winner, collected: winner === null ? 0 : plays.length + inPot, tied: top.length > 1 ? top.map((p) => p.id) : [], by };
    this.lines.push({
      round: this.round, tieBreak: this.extra, turn: this.turn, caller: this.caller, stat, cause, winner, by, collected: this.shown.collected, pot: this.pot.length,
      plays: plays.map((p) => ({ id: p.id, card: this.card(p.card).name, figure: p.figure ?? 'N/A' })),
      counts: Object.fromEntries(this.seats.map((id) => [id, this.has(id)])),
    });
  }

  /** Everybody has seen the result: the next cards for the pot, the next round, or the end. */
  goOn() {
    if (this.over()) return;
    if (this.tie) {
      const { stat } = this.tie;
      const ids = this.tie.ids.filter((id) => this.has(id));
      this.tie = null;
      if (ids.length > 1) {
        this.extra += 1;
        this.playing = ids;
        this.open(ids.includes(this.caller) ? this.caller : this.after(this.caller, ids));
        if (this.rules.tieRule === 'same') this.call(stat, 'tie');
        return;
      }
      if (ids.length) this.unopposed(ids[0]);
      if (this.over()) return;
    }
    this.newRound();
  }

  newRound() {
    if (this.rules.maxRounds && this.round === this.rules.maxRounds) return this.end('round_limit');
    const left = this.holding();
    const stays = this.rules.nextTurn === 'winner';
    const from = stays ? this.lastWinner ?? this.caller : this.opener;
    const caller = stays && left.includes(from) ? from : this.after(from, left);
    Object.assign(this, { round: this.round + 1, extra: 0, skipped: 0, playing: left, opener: caller });
    return this.open(caller);
  }

  /** Nobody is left to play against this player for the pot. */
  unopposed(id) {
    this.piles[id].push(...this.pot.splice(0));
    this.lastWinner = id;
  }

  /** The time is up, and the rule takes the turn or the card away. */
  timeIsUp() {
    const id = this.caller;
    if (this.rules.timeoutRule === 'forfeit') {
      this.pot.push(this.piles[id].shift());
      this.emptyHanded();
      if (!this.has(id)) this.playing = this.playing.filter((x) => x !== id);
      if (this.over()) return undefined;
      if (this.playing.length === 1) { this.unopposed(this.playing[0]); return this.newRound(); }
      return this.open(this.after(id, this.playing));
    }
    assert.equal(this.rules.timeoutRule, 'pass', 'with this rule a stat is called when the time is up');
    this.skipped += 1;
    assert.ok(this.skipped < this.playing.length, 'after everybody has run out of time a stat is called');
    return this.open(this.after(id, this.playing));
  }

  /** Somebody has left for good. Their cards go to the pot, and the others play on for them. */
  leave(id) {
    this.pot.push(...this.piles[id].splice(0));
    this.out.push({ id, round: this.round, left: true });
    this.playing = this.playing.filter((x) => x !== id);
    if (this.tie) this.tie.ids = this.tie.ids.filter((x) => x !== id);
    if (this.phase === 'reveal' || this.over()) return undefined;
    if (this.playing.length === 1) { this.unopposed(this.playing[0]); return this.newRound(); }
    if (this.opener === id) this.opener = this.after(id, this.playing);
    if (this.caller !== id) return undefined;
    const next = this.after(id, this.playing);
    if (this.phase !== 'deal') return this.open(next);
    this.caller = next;
    return undefined;
  }

  over() {
    const left = this.holding();
    if (left.length > 1) return false;
    if (left.length) this.piles[left[0]].push(...this.pot.splice(0));
    this.end(this.out.at(-1)?.left ? 'last_player' : 'all_cards');
    return true;
  }

  end(reason) {
    const most = Math.max(...this.seats.map((id) => this.has(id)));
    this.phase = 'done';
    this.result = { reason, winners: this.seats.filter((id) => this.has(id) === most) };
  }

  /* ---------- following a match */

  /** Goes through what one phone was told from the deal to the end, works out each step and compares. */
  follow(states) {
    for (const m of states) {
      if (!m) continue;
      const about = `round ${m.round}, turn ${m.turn}, ${m.phase}`;
      const left = m.event?.kind === 'left' && m.event.id !== this.event;
      const there = () => this.phase === m.phase && this.turn === m.turn;
      if (left && !(this.phase === 'reveal' && m.phase !== 'reveal')) this.leave(m.event.userId);
      for (let i = 0; i < 3 && !there(); i++) this.step(m);
      assert.ok(there(), `${about}: by the rules the match is at turn ${this.turn}, ${this.phase}`);
      this.event = m.event?.id ?? 0;
      const moment = this.moment();
      assert.deepEqual(open(m), moment, about);
      this.moments.set(key(m), { moment, tops: this.tops(), piles: structuredClone(this.piles) });
      const all = [...Object.values(this.piles).flat(), ...this.pot];
      assert.deepEqual(all.sort(), this.deck, `${about}: no card is lost, and none is there twice`);
    }
    return this;
  }

  step(m) {
    if (this.phase === 'deal') this.open(this.caller);
    else if (this.phase === 'reveal') this.goOn();
    else if (this.phase === 'done') assert.fail('the match goes on after its end');
    else if (m.phase === 'reveal' && m.turn === this.turn) this.call(m.shown.stat, m.shown.cause);
    else if (m.phase === 'done' && m.result.reason === 'host') this.end('host');
    else this.timeIsUp();
  }

  tops() { return Object.fromEntries(this.playing.map((id) => [id, this.piles[id][0]])); }

  /** What everybody may know at this moment. */
  moment() {
    const done = this.phase === 'done';
    return {
      phase: this.phase, turn: this.turn, round: this.round, tieBreak: this.extra, callerId: this.caller, contenders: done ? [] : this.playing,
      counts: Object.fromEntries(this.seats.map((id) => [id, this.has(id)])), pot: this.pot.length, total: this.deck.length,
      out: this.out.map((o) => [o.id, o.round]), shown: this.phase === 'reveal' ? this.shown : null,
      result: this.result && { reason: this.result.reason, winners: [...this.result.winners].sort() },
    };
  }

  /** The same match on another phone: was it told the same, and only its own card? Returns how many moments it was told of. */
  saw(me, states, { hidden = () => false } = {}) {
    let n = 0;
    for (const m of states) {
      if (!m) continue;
      const at = this.moments.get(key(m));
      const about = `phone of ${me}, round ${m.round}, turn ${m.turn}, ${m.phase}`;
      assert.ok(at, `${about}: nobody else was told of this`);
      assert.deepEqual(open(m), at.moment, about);
      const mine = me in at.tops ? { [me]: at.tops[me] } : {};
      const cards = hidden(m) ? {} : m.phase === 'choose' ? (this.rules.openCards ? at.tops : mine) : m.phase === 'reveal' ? Object.fromEntries(at.moment.shown.plays) : {};
      assert.deepEqual(m.cards, Object.fromEntries(Object.entries(cards).map(([id, card]) => [String(id), card])), `${about}: the cards it can see`);
      const own = m.phase === 'choose' && m.callerId === me && !hidden(m);
      const has = own ? Object.keys(this.wins).filter((stat) => this.card(at.tops[me]).figures[stat] !== null) : [];
      assert.deepEqual(m.callable, has, `${about}: what can be called`);
      n++;
    }
    return n;
  }
}

const key = (m) => `${m.turn} ${m.phase} ${m.event?.id ?? 0}`;
/** The part of a table that is the same for everybody. */
const open = ({ phase, turn, round, tieBreak, callerId, contenders, counts, pot, total, out, shown, result }) => ({
  phase, turn, round, tieBreak, callerId, contenders, counts, pot, total, out, shown,
  result: result && { reason: result.reason, winners: [...result.winnerIds].sort() },
});

/** Were the cards dealt by the rules? Everybody the same number; the extra ones go one each to those after the first caller, or to the pot. */
export function fairDeal({ seats, piles, pot, first, leftover, size }) {
  const each = Math.floor(size / seats.length);
  const extra = leftover === 'pot' ? 0 : size % seats.length;
  const at = seats.indexOf(first) + 1;
  const order = [...seats.slice(at), ...seats.slice(0, at)];
  assert.deepEqual(order.map((id) => piles[id].length), order.map((_, i) => each + (i < extra ? 1 : 0)), 'everybody gets the same number of cards');
  assert.equal(pot.length, leftover === 'pot' ? size % seats.length : 0, 'the cards left over');
}

/** The final table: most cards first, then whoever lasted longest. */
export function fairPlaces(result, referee) {
  const rows = result.standings;
  assert.deepEqual(rows.map((r) => r.userId).sort(), [...referee.seats].sort(), 'everybody is in the final table');
  for (const r of rows) assert.equal(r.cards, referee.has(r.userId), 'with their cards');
  const lasted = (r) => r.outRound ?? Infinity;
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    assert.ok(a.cards > b.cards || (a.cards === b.cards && lasted(a) >= lasted(b)), 'the final table is in order');
    assert.ok(b.rank === a.rank || b.rank === i + 1, 'places are counted right');
  }
  // What the final table says about each of them, added up again from the comparisons.
  for (const r of rows) {
    const won = referee.lines.filter((l) => l.winner === r.userId);
    assert.equal(r.calls, referee.lines.filter((l) => l.caller === r.userId && l.cause !== 'tie').length, 'stats called');
    assert.ok(r.won >= won.length, 'comparisons won');
    assert.ok(r.biggest >= Math.max(0, ...won.map((l) => l.collected)), 'the biggest win');
  }
}
