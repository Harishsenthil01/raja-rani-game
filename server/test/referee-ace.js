// A referee for Ace in Cards, for the tests. It knows the rules as they are written for the players, holds every hand
// itself and works out every turn. Nothing in here comes from the game's code, so a mistake there can't agree with
// itself. All it gets is what the phones were told; it throws at the first thing that isn't what the rules say.

import assert from 'node:assert/strict';

const LOW_TO_HIGH = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suit = (card) => card.at(-1);
const rank = (card) => card.slice(0, -1);
const height = (card) => LOW_TO_HIGH.indexOf(rank(card));
const ALL = ['S', 'C', 'D', 'H'].flatMap((s) => LOW_TO_HIGH.map((r) => r + s)).sort();
const sorted = (cards) => [...cards].sort();
const without = (cards, gone) => cards.filter((x) => !gone.includes(x));

/** The penalty card of a round: the four Aces, the four Kings and so on, each in the order spades, clubs, diamonds, hearts. */
export const costs = (round) => LOW_TO_HIGH.at(-Math.ceil(round / 4)) + 'SCDH'[(round - 1) % 4];

/** Which cards of a hand may be played. `pile`: what its owner has just had to take, in the order it was played. */
export function mayPlay(hand, table, pile = []) {
  if (table.length) {
    const follow = hand.filter((x) => suit(x) === suit(table[0].card));
    return follow.length ? follow : hand; // without the suit any card cuts
  }
  const rested = without(hand, pile);
  if (rested.length) return rested;
  return pile.length ? [pile.at(-1)] : hand;
}

const TOGETHER = {
  pair: (cards) => cards.some((a) => cards.filter((b) => rank(a) === rank(b)).length >= 2),
  three: (cards) => cards.some((a) => cards.filter((b) => rank(a) === rank(b)).length >= 3),
  four: (cards) => cards.some((a) => cards.filter((b) => rank(a) === rank(b)).length === 4),
  suit: (cards) => cards.some((a) => cards.filter((b) => suit(a) === suit(b)).length >= 2),
  every: (cards) => ['S', 'C', 'D', 'H'].every((s) => cards.some((x) => suit(x) === s)),
};
const tooMany = (cards, { limit, limitCards, limitSet }) => (limit === 'cards' ? cards.length >= limitCards : limit === 'set' ? TOGETHER[limitSet](cards) : false);

/** What the referee needs of a table a phone was shown. */
export function told({ match: m, status }) {
  if (!m) return null;
  const { phase, round, turn, lap, leaderId, turnId, table, counts, hand, pile, waste, safe, last, penalties, won, log, out, event, result, opened, deadline, idle } = m;
  return structuredClone({ status, phase, round, turn, lap, leaderId, turnId, table, counts, hand, pile, waste, safe, last, penalties, won, log, out, event, result, opened, deadline, idle });
}
const key = (m) => `${m.round} ${m.turn} ${m.phase} ${m.event?.id ?? 0}`;

export class AceReferee {
  /** `hands(round)`: { id: cards }, what every phone was shown when that round was dealt. */
  constructor({ seats, rules, hands }) {
    const each = (value) => Object.fromEntries(seats.map((id) => [id, structuredClone(value)]));
    Object.assign(this, { seats: [...seats], rules, dealt: hands, gone: [], round: 0, first: null, event: 0, result: null, log: [] });
    Object.assign(this, { penalties: each([]), won: each(0), count: each({ rounds: 0, lost: 0, cuts: 0, piles: 0, taken: 0, most: 0 }) });
    this.moments = new Map(); // what every phone has to be told, and when
    this.lines = []; // one line for every turn round the table, for the reports
    this.deal();
  }

  here() { return this.seats.filter((id) => !this.gone.some((g) => g.id === id)); }
  holding() { return this.here().filter((id) => this.hands[id].length); }
  after(id, among) {
    const at = this.seats.indexOf(id) + 1;
    return [...this.seats.slice(at), ...this.seats.slice(0, at)].find((x) => among.includes(x));
  }

  /* ---------- a round */

  deal() {
    this.round += 1;
    const here = this.here();
    const given = this.dealt(this.round);
    this.hands = Object.fromEntries(this.seats.map((id) => [id, here.includes(id) ? [...given[id]] : []]));
    assert.deepEqual(sorted(Object.values(this.hands).flat()), ALL, `round ${this.round}: all 52 cards are dealt, each one once`);
    // One at a time round the table: the first few get one more. Who is first moves on by one seat every round.
    const more = 52 % here.length;
    const each = Math.floor(52 / here.length);
    if (more || this.first !== null) {
      const first = this.first === null ? here.find((id) => this.hands[id].length > each && this.hands[here.at(here.indexOf(id) - 1)].length === each) : this.after(this.first, here);
      const order = [...here.slice(here.indexOf(first)), ...here.slice(0, here.indexOf(first))];
      assert.deepEqual(order.map((id) => this.hands[id].length), order.map((_, i) => each + (i < more ? 1 : 0)), `round ${this.round}: a fair deal`);
      this.first = first;
    }
    Object.assign(this, { phase: 'deal', lap: 0, table: [], pile: [], outside: [], safe: [], leader: null, turn: null, last: null, leftWith: null });
    for (const id of here) { this.count[id].rounds += 1; this.count[id].most = Math.max(this.count[id].most, this.hands[id].length); }
  }

  /** The Ace of Spades goes first by itself. If its owner has just left, the highest spade that is still there does. */
  begin() {
    const all = this.holding().flatMap((id) => this.hands[id].map((card) => ({ id, card })));
    const spades = all.filter((x) => suit(x.card) === 'S').sort((a, b) => height(b.card) - height(a.card));
    const { id, card } = spades[0] ?? all[0];
    this.lead(id);
    this.put(id, card);
  }

  lead(id, pile = []) { Object.assign(this, { phase: 'play', lap: this.lap + 1, leader: id, turn: id, table: [], last: null, pile, leftWith: null }); }

  /** The player whose turn it is plays this card. */
  play(id, card) {
    const about = `round ${this.round}, lap ${this.lap}: ${id} plays ${card}`;
    assert.equal(this.phase, 'play', about);
    assert.equal(id, this.turn, `${about} out of turn`);
    assert.ok(this.hands[id].includes(card), `${about} without having it`);
    assert.ok(mayPlay(this.hands[id], this.table, this.pile).includes(card), `${about}, which isn’t allowed: ${this.hands[id]} after ${this.table.map((x) => x.card)}, just taken ${this.pile}`);
    this.put(id, card);
  }

  put(id, card) {
    assert.ok(!this.table.some((x) => x.card === card || x.id === id), `${card} by ${id}: one card each, and no card twice in the same turn`);
    this.hands[id] = without(this.hands[id], [card]);
    this.table.push({ id, card });
    this.pile = [];
    this.goOn();
  }

  goOn() {
    const { id, card } = this.table.at(-1);
    const led = suit(this.table[0].card);
    const cut = this.lap > 1 && suit(card) !== led;
    const waiting = this.holding().filter((x) => !this.table.some((t) => t.id === x));
    if (!cut && waiting.length) { this.turn = this.after(this.turn, waiting); return; }
    const high = this.table.filter((x) => suit(x.card) === led).sort((a, b) => height(b.card) - height(a.card))[0].id;
    this.phase = 'sweep';
    this.last = { kind: cut ? 'cut' : this.lap === 1 ? 'first' : 'out', cutId: cut ? id : null, highId: high, cards: this.table.length };
    if (cut) this.count[id].cuts += 1;
  }

  /** The table is cleared: out of the round, or after a cut into the hand of whoever played the highest card of the suit. */
  sweep() {
    const { kind, highId, cutId } = this.last;
    const cards = this.table.map((x) => x.card);
    const takes = kind === 'cut' && this.here().includes(highId);
    this.lines.push({ round: this.round, lap: this.lap, cards: this.table.map((x) => [x.id, x.card]), kind, cutId, highId });
    if (takes) {
      this.hands[highId].push(...cards);
      const c = this.count[highId];
      Object.assign(c, { piles: c.piles + 1, taken: c.taken + cards.length, most: Math.max(c.most, this.hands[highId].length) });
    } else this.outside.push(...cards);
    const played = this.table.map((x) => x.id);
    this.table = [];
    for (const id of played) if (this.here().includes(id) && !this.hands[id].length && !this.safe.includes(id)) this.safe.push(id);
    this.next(highId, takes ? cards : []);
  }

  /** `from` leads the next turn, or the player after them if they have no cards left. With one player left the round is over. */
  next(from, pile) {
    const left = this.holding();
    if (left.length > 1) return left.includes(from) ? this.lead(from, pile) : this.lead(this.after(from, left));
    if (left.length === 1) return this.close(this.leftWith ?? left[0]);
    // The last ones ran out together. Whoever had the highest card would have to go on, and loses.
    this.safe = this.safe.filter((id) => id !== from);
    return this.close(this.here().includes(from) ? from : this.leftWith ?? this.safe.pop());
  }

  close(loser) {
    const winner = this.safe[0] ?? null;
    this.penalties[loser].push(this.round);
    this.count[loser].lost += 1;
    if (winner !== null) this.won[winner] += 1;
    const { rules } = this;
    const reached = this.here().includes(loser) && tooMany(this.penalties[loser].map(costs), rules);
    const out = reached && rules.atLimit === 'out';
    const others = this.here().length - (out ? 1 : 0);
    const ends = reached && !out ? 'limit' : others < 2 ? 'last_player' : this.round >= rules.rounds ? 'rounds' : null;
    this.log.push({ round: this.round, winnerId: winner, loserId: loser, order: this.safe.filter((id) => id !== loser), left: sorted(this.hands[loser]), laps: this.lap, out, ends });
    if (out) this.gone.push({ id: loser, round: this.round, why: 'limit' });
    Object.assign(this, { phase: 'result', turn: null, last: null });
  }

  goToNext() {
    const { ends } = this.log.at(-1);
    if (ends) return this.end(ends);
    if (this.here().length < 2) return this.end('last_player');
    return this.deal();
  }

  /** Somebody has left for good. Their hand goes out of the round; what they have played stays on the table. */
  leave(id) {
    const had = this.hands[id].length > 0 || this.table.some((x) => x.id === id);
    this.gone.push({ id, round: this.round, why: 'left' });
    this.outside.push(...this.hands[id]);
    this.hands[id] = [];
    if (this.phase === 'result') return undefined;
    if (had) this.leftWith = id;
    if (this.here().length < 2) return this.end('last_player');
    if (this.phase !== 'play') return undefined;
    if (!this.table.length) return this.turn === id || this.holding().length < 2 ? this.next(id, []) : undefined;
    if (this.turn !== id) return undefined;
    const waiting = this.holding().filter((x) => !this.table.some((t) => t.id === x));
    if (waiting.length) this.turn = this.after(id, waiting);
    else this.goOn();
    return undefined;
  }

  end(reason) {
    const place = (id) => {
      const g = this.gone.findIndex((x) => x.id === id);
      const why = g < 0 ? null : this.gone[g].why;
      // Still in: fewest penalty cards, then most rounds won. Then whoever was put out, the last one first, and then whoever left.
      return why === null ? [0, this.penalties[id].length, -this.won[id]] : [why === 'limit' ? 1 : 2, -g, 0];
    };
    const better = (a, b) => { const [x, y] = [place(a), place(b)]; const i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? 0 : x[i] - y[i]; };
    const rows = this.seats.map((id) => ({
      userId: id, rank: 1 + this.seats.filter((o) => better(o, id) < 0).length, penalties: this.penalties[id].length, won: this.won[id],
      out: this.gone.find((x) => x.id === id)?.why ?? null, ...this.count[id],
    }));
    rows.sort((a, b) => a.userId - b.userId);
    this.result = { reason, rounds: this.log.length, winnerIds: rows.filter((r) => r.rank === 1 && r.out !== 'left').map((r) => r.userId).sort(), rows };
    Object.assign(this, { phase: 'done', turn: null, table: [], last: null });
  }

  /* ---------- following a match */

  /** Goes through what one phone was told, works out each step and compares. */
  follow(states) {
    let turn = -1;
    for (const m of states) {
      const about = `round ${m.round}, lap ${m.lap}, turn ${m.turn}, ${m.phase}`;
      const there = () => this.phase === m.phase && this.round === m.round && this.lap === m.lap && this.table.length === m.table.length;
      const news = m.event && m.event.id !== this.event;
      if (news) { this.event = m.event.id; this.leave(m.event.userId); }
      for (let i = 0; i < 3 && !there(); i++) this.step(m, about);
      assert.ok(there(), `${about}: by the rules it is round ${this.round}, lap ${this.lap}, ${this.phase}, ${this.table.length} cards on the table`);
      assert.ok(m.turn >= turn, `${about}: the number of the turn never goes back`);
      ({ turn } = m);
      assert.deepEqual(open(m), this.moment(), about);
      const all = [...Object.values(this.hands).flat(), ...this.table.map((x) => x.card), ...this.outside];
      if (m.phase !== 'done') assert.deepEqual(sorted(all), ALL, `${about}: no card is lost, and none is there twice`);
      this.moments.set(key(m), { open: this.moment(), hands: structuredClone(this.hands), pile: [...this.pile], turnId: this.turn });
    }
    return this;
  }

  step(m, about) {
    if (this.phase === 'deal') this.begin();
    else if (this.phase === 'sweep') this.sweep();
    else if (this.phase === 'result') this.goToNext();
    else if (this.phase === 'done') assert.fail(`${about}: the match goes on after its end`);
    else if (m.phase === 'done' && m.result.reason === 'host') this.end('host');
    else {
      const now = m.table[this.table.length];
      assert.ok(now, `${about}: nobody has played a card`);
      this.play(now.userId, now.card);
    }
  }

  /** What everybody may know at this moment. */
  moment() {
    const { phase, round, lap, table, last, safe, penalties, won, log, result } = this;
    const done = phase === 'done';
    return {
      phase, round, lap, turnId: this.turn, leaderId: this.leader, table: table.map(({ id, card }) => ({ userId: id, card })), last,
      counts: Object.fromEntries(this.seats.map((id) => [id, this.hands[id].length])), waste: this.outside.length, safe: [...safe],
      penalties: structuredClone(penalties), won: { ...won }, log: structuredClone(log), out: this.gone.map((g) => [g.id, g.round, g.why]),
      result: done ? result : null,
    };
  }

  /** The same match on another phone: was it told the same, and no hand but its own? Returns how many moments it was told of. */
  saw(me, states) {
    for (const m of states) {
      const at = this.moments.get(key(m));
      const about = `phone of ${me}, round ${m.round}, turn ${m.turn}, ${m.phase}`;
      assert.ok(at, `${about}: nobody else was told of this`);
      assert.deepEqual(open(m), at.open, about);
      if (m.hand !== null) assert.deepEqual(sorted(m.hand), sorted(at.hands[me]), `${about}: the cards in the hand`);
      assert.deepEqual(m.pile, m.phase === 'play' && at.turnId === me && m.hand !== null ? at.pile : [], `${about}: the cards that wait a turn`);
    }
    return states.length;
  }
}

/** The part of a table that is the same for everybody. */
const open = ({ phase, round, lap, turnId, leaderId, table, last, counts, waste, safe, penalties, won, log, out, result }) => ({
  phase, round, lap, turnId, leaderId, table, last, counts, waste, safe, penalties, won, log: log.map((x) => ({ ...x, left: sorted(x.left) })), out: out.map((o) => [o.userId, o.round, o.why]),
  result: result && {
    reason: result.reason, rounds: result.rounds, winnerIds: [...result.winnerIds].sort(),
    rows: [...result.standings].sort((a, b) => a.userId - b.userId),
  },
});
