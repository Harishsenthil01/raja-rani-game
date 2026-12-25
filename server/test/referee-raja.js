// A referee for Raja Rani, for the tests. It knows the rules as they are written for the players, holds every card
// itself and works out every move. Nothing in here comes from the game's code, so a mistake there can't agree with
// itself. All it gets is what the phones were told; it throws at the first thing that isn't what the rules say.

import assert from 'node:assert/strict';

const sorted = (list) => [...list].sort((a, b) => a - b);
const sameList = (a, b, about) => assert.deepEqual(sorted(a), sorted(b), about);

/** Which roles are dealt to so many players: the first ones by rank, and always the last one, so the hunt ends with the Thief. */
export function rolesFor(roles, n) {
  const on = roles.filter((r) => r.enabled !== false);
  return [...on.slice(0, n - 1), on.at(-1)].map((r) => ({ name: r.name, amount: r.amount }));
}

/** What the referee needs of a table a phone was shown. */
export function told(state) {
  const { status, round: r, game: g, players } = state;
  if (!g) return null;
  return structuredClone({
    status, players: players.map((p) => p.userId),
    game: { totals: g.totals, history: g.history, standings: g.standings, totalRounds: g.totalRounds, endReason: g.endReason },
    round: r && { ...r, moves: (r.logFrom ?? 0) + r.log.length },
  });
}
const key = (m) => `${m.game.history.length} ${m.round?.number ?? '-'} ${m.round?.phase ?? '-'} ${m.round?.moves ?? '-'} ${m.status} ${m.round?.secret ?? '-'}`;

export class RajaReferee {
  /**
   * `seats`: the players' ids in the order they came. `config`: the host's rules. `cards(round, moves)`: { id: place of the role in the deck } as every phone was told its
   * own at that moment. The referee needs it for the deal and after cards were mixed; everything else it works out.
   * `onePhone`: everybody looks at their card in turn, and whoever has a secret turn says so to get the phone.
   */
  constructor({ seats, config, cards, onePhone = false }) {
    Object.assign(this, { seats, config, cards, onePhone, total: {}, rounds: [], round: null, moments: new Map(), lines: [] });
  }

  deal({ number, seats, deck }) {
    const roles = rolesFor(this.config.roles, seats.length);
    assert.deepEqual(deck.map((r) => ({ name: r.name, amount: r.amount })), roles, `round ${number}: the roles that are dealt`);
    const has = this.cards(number, 1);
    sameList(seats.map((id) => has[id]), roles.map((_, i) => i), `round ${number}: every role is dealt once`);
    const raja = seats.find((id) => has[id] === 0);
    this.round = { number, roles, seats: [...seats], has: Object.fromEntries(seats.map((id) => [id, has[id]])), open: { [raja]: 0 }, hunter: raja, rank: 0, wrong: [], misses: 0, fine: {}, zero: {}, right: {}, bad: {}, away: [], phase: 'reveal', moves: 1 };
    for (const id of seats) this.total[id] ??= 0;
  }

  /** The role that is looked for: the next one that is still in the game. */
  wanted() { const { roles, rank, away } = this.round; return roles.findIndex((_, i) => i > rank && !away.includes(i)); }
  owner(role) { return this.round.seats.find((id) => this.round.has[id] === role); }
  /** Whom the hunter may point at: everybody whose card isn't open, except whoever has been cleared. */
  choices() { const r = this.round; return r.phase === 'seeking' ? r.seats.filter((id) => id !== r.hunter && !(id in r.open) && !r.wrong.includes(id)) : []; }
  secret() { const r = this.round; return r.phase === 'seeking' && !(r.hunter in r.open); }

  /** The next role hunts. Nobody else to look for: the round is over. */
  handOn() {
    const r = this.round;
    r.rank = this.wanted();
    Object.assign(r, { hunter: this.owner(r.rank), wrong: [], misses: 0 });
    if (this.wanted() < 0) Object.assign(r, { phase: 'done', hunter: null });
  }

  /** The hunter points at a player. Returns what has to be told about it. */
  accuse(hunter, accused) {
    const r = this.round;
    const about = `round ${r.number}: ${hunter} points at ${accused}`;
    assert.equal(r.phase, 'seeking', about);
    assert.equal(hunter, r.hunter, `${about} out of turn`);
    assert.ok(this.choices().includes(accused), `${about}, who can’t be chosen`);
    const role = this.wanted();
    r.open[hunter] = r.rank;
    const right = r.has[accused] === role;
    this.lines.push({ round: r.number, hunter, role: r.rank, wanted: role, accused, right });
    if (right) {
      r.right[hunter] = (r.right[hunter] ?? 0) + 1;
      r.open[accused] = role;
      this.handOn();
      return ['correct'];
    }
    r.bad[hunter] = (r.bad[hunter] ?? 0) + 1;
    r.misses += 1;
    const { wrongGuessRule: rule, penaltyAmount, maxMissesPerTurn: most } = this.config;
    let mixed = false;
    if (rule === 'swap') {
      // The accused gets the hunter's card and hunts with it. The hunter keeps the other card to themselves.
      [r.has[hunter], r.has[accused]] = [r.has[accused], r.has[hunter]];
      delete r.open[hunter];
      r.open[accused] = r.rank;
      r.hunter = accused;
    } else if (rule === 'reshuffle') mixed = true;
    else {
      r.fine[hunter] = (r.fine[hunter] ?? 0) + penaltyAmount;
      r.wrong.push(accused);
    }
    const enough = most > 0 && r.misses >= most;
    if (mixed) this.mix(enough);
    if (!enough) return ['wrong'];
    // Too many: whoever pointed wrongly last gets nothing this round, and the role that was looked for shows itself.
    r.zero[hunter] = 'misses';
    r.open[this.owner(role)] = role;
    this.handOn();
    return ['wrong', 'giveup'];
  }

  /** All cards that nobody has seen are mixed among the players who hold them. */
  mix(more) {
    const r = this.round;
    const hidden = r.seats.filter((id) => !(id in r.open));
    const now = this.cards(r.number, r.moves + (more ? 2 : 1));
    sameList(hidden.map((id) => now[id]), hidden.map((id) => r.has[id]), `round ${r.number}: the hidden cards are mixed, and no others`);
    for (const id of hidden) r.has[id] = now[id];
  }

  /** Time is up: nothing for the hunter, and nobody learns who they were looking for. */
  late() {
    const r = this.round;
    r.zero[r.hunter] ??= 'time'; // too many wrong guesses earlier in the round stay the reason
    r.bad[r.hunter] = (r.bad[r.hunter] ?? 0) + 1;
    this.lines.push({ round: r.number, hunter: r.hunter, role: r.rank, wanted: this.wanted(), late: true });
    this.handOn();
  }

  /** Somebody has left for good, and their card with them. */
  leave(id) {
    const r = this.round;
    const before = this.wanted();
    const hunting = r.hunter === id;
    r.away.push(r.has[id]);
    r.seats = r.seats.filter((x) => x !== id);
    r.wrong = r.wrong.filter((x) => x !== id);
    for (const part of [r.has, r.open, r.fine, r.zero, r.right, r.bad]) delete part[id];
    if (hunting) {
      if (this.wanted() < 0) Object.assign(r, { phase: 'done', hunter: null });
      else {
        this.handOn();
        if (r.phase === 'reveal') r.open[r.hunter] = r.rank;
      }
    } else if (this.wanted() < 0) Object.assign(r, { phase: 'done', hunter: null });
    else if (this.wanted() !== before) Object.assign(r, { wrong: [], misses: 0 }); // another card is looked for from now on
  }

  results() {
    const r = this.round;
    return r.seats.map((id) => {
      const { name, amount } = r.roles[r.has[id]];
      const fine = r.fine[id] ?? 0;
      return { userId: id, roleIndex: r.has[id], roleName: name, roleAmount: amount, penalty: fine, forfeit: id in r.zero, missedOut: r.zero[id] === 'misses', earned: id in r.zero ? 0 : amount - fine, correct: r.right[id] ?? 0, wrong: r.bad[id] ?? 0 };
    }).sort((a, b) => a.roleIndex - b.roleIndex);
  }

  /** The round is over: everybody earns what their card is worth. */
  close() {
    const results = this.results();
    for (const x of results) this.total[x.userId] += x.earned;
    this.rounds.push({ number: this.round.number, results });
  }

  /** The most money wins. Whoever left comes after everybody who stayed. */
  places(stayed) {
    const rows = Object.entries(this.total).map(([id, total]) => ({ userId: Number(id), total, left: !stayed.includes(Number(id)) }));
    return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => (o.left !== r.left ? !o.left : o.total > r.total)).length })).sort((a, b) => a.userId - b.userId);
  }

  /* ---------- following a game */

  /** Goes through what one phone was told, works out each step and compares. */
  follow(states) {
    for (const m of states) {
      const r = m.round;
      const about = `round ${r?.number}, ${r?.phase}, move ${r?.moves}`;
      if (r && this.round?.number !== r.number) {
        if (this.round) assert.equal(this.round.phase, 'done', `round ${this.round.number} was over before the next began`);
        // Who sits there when it is dealt: also somebody whose leaving is the first thing this phone hears of.
        const dealt = this.cards(r.number, 1);
        this.deal({ number: r.number, seats: this.seats.filter((id) => id in dealt), deck: r.deck });
      }
      if (this.onePhone && r?.phase === 'seeking') {
        if (this.round.phase === 'reveal') this.round.phase = 'seeking';
        if (this.secret() && !r.secret && r.moves === this.round.moves) this.round.open[this.round.hunter] = this.round.rank;
      }
      if (r) for (const e of r.log.slice(Math.max(0, this.round.moves - (r.logFrom ?? 0)))) this.event(e, about);
      if (r) assert.equal(this.round.moves, r.moves, `${about}: every move was told`);
      if (this.round?.phase === 'done' && this.rounds.at(-1)?.number !== this.round.number && m.game.history.length === this.round.number) this.close();
      assert.deepEqual(open(m), this.moment(m), about);
      this.moments.set(key(m), { open: this.moment(m), round: structuredClone(this.round) });
      if (this.round && this.round.phase !== 'done') sameList([...Object.values(this.round.has), ...this.round.away], this.round.roles.map((_, i) => i), `${about}: no role is lost, and none is there twice`);
    }
    return this;
  }

  event(e, about) {
    const r = this.round;
    if (e.kind === 'start') { r.phase = 'seeking'; r.moves += 1; return; }
    if (e.kind === 'giveup') { assert.ok(this.due === 'giveup', `${about}: a role shows itself only after too many wrong guesses`); this.due = null; r.moves += 1; return; }
    assert.ok(!this.due, `${about}: after so many wrong guesses the role has to show itself`);
    if (e.kind === 'late') this.late();
    else if (e.kind === 'out') this.leave(e.userId);
    else {
      const kinds = this.accuse(e.seekerId, e.accusedId);
      assert.equal(e.kind, kinds[0], `${about}: ${e.seekerId} pointed at ${e.accusedId}`);
      this.due = kinds[1] ?? null;
    }
    r.moves += 1;
  }

  /** What everybody may know at this moment. */
  moment(m) {
    const r = this.round;
    const finished = m.status === 'finished';
    const done = r?.phase === 'done';
    return {
      totals: { ...this.total },
      history: this.rounds.map(({ number, results }) => ({ number, results })),
      standings: finished ? this.places(m.players) : null,
      round: m.round && {
        number: r.number, phase: r.phase, seats: r.seats, step: r.rank, targetRole: done ? null : this.wanted(), revealed: done ? { ...r.has } : { ...r.open }, secret: this.secret(),
        cleared: sorted(r.wrong), misses: r.misses, penalties: { ...r.fine }, gone: sorted(r.away), hunter: this.secret() ? 'secret' : r.hunter,
      },
    };
  }

  /** The same game on another phone: was it told the same, and no card that is hidden from it? */
  saw(me, states) {
    for (const m of states) {
      const at = this.moments.get(key(m));
      const about = `phone of ${me}, round ${m.round?.number}, ${m.round?.phase}, move ${m.round?.moves}`;
      assert.ok(at, `${about}: nobody else was told of this`);
      assert.deepEqual(open(m), at.open, about);
      const { round: r } = m;
      if (!r) continue;
      const t = at.round;
      const hunting = t.hunter === me && t.phase !== 'done';
      const secret = t.phase === 'seeking' && !(t.hunter in t.open);
      assert.equal(r.myRole, t.has[me] ?? null, `${about}: its own card`);
      assert.equal(r.seekerId, t.phase === 'done' || (secret && !hunting) ? null : t.hunter, `${about}: whose turn it is`);
      const choices = hunting && t.phase === 'seeking' ? t.seats.filter((id) => id !== me && !(id in t.open) && !t.wrong.includes(id)) : [];
      sameList(r.candidates, choices, `${about}: whom it can choose`);
      // Whoever was too slow in secret stays unnamed until their card is open.
      for (const e of r.log) if (e.kind === 'late' && e.secret && e.seekerId === null) assert.ok(t.phase !== 'done', about);
      for (const [id] of Object.entries(r.forfeits)) assert.ok(t.phase === 'done' || Number(id) === me || id in t.open, `${about}: it can see that ${id} was too slow`);
    }
    return states.length;
  }
}

/** The part of a table that is the same for everybody. */
const open = (m) => {
  const { round: r, game: g, status } = m;
  return {
    totals: g.totals,
    history: g.history.map((h) => ({ number: h.number, results: h.results.map(({ username, ...x }) => x) })), // eslint-disable-line no-unused-vars
    standings: status === 'finished' ? g.standings.map(({ userId, total, rank, left = false }) => ({ userId: Number(userId), total, left, rank })).sort((a, b) => a.userId - b.userId) : null,
    round: r && {
      number: r.number, phase: r.phase, seats: r.seats, step: r.step, targetRole: r.targetRole, revealed: r.revealed, secret: r.secret,
      cleared: sorted(r.cleared), misses: r.misses, penalties: r.penalties, gone: sorted(r.gone), hunter: r.secret ? 'secret' : r.seekerId,
    },
  };
};
