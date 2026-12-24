// WWE Cards rules, without a server: dealing, comparing, ties, timeouts, leaving and the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, begin, callStat, advance, timeUp, removePlayer, endMatch, viewMatch, shuffle, holders, callable } from '../src/games/wwe/engine.js';
import { defaultConfig, sanitizeConfig, RULES, LIMITS } from '../src/games/wwe/config.js';

const ATTRS = [
  { key: 'rank', name: 'Rank', unit: '', better: 'low', format: 'number' },
  { key: 'chest', name: 'Chest', unit: '"', better: 'high', format: 'number' },
  { key: 'weight', name: 'Weight', unit: 'lbs', better: 'high', format: 'number' },
];
const card = (id, rank, chest, weight) => ({ id, no: id, name: `Card ${id}`, stats: { rank, chest, weight } });
const deckOf = (n) => Array.from({ length: n }, (_, i) => card(i + 1, i + 1, 40 + ((i * 7) % 15), 180 + ((i * 53) % 170)));
const config = (over = {}) => ({ ...defaultConfig(), ...over });

/** A match with hand-picked decks (top card first), so a rule can be checked exactly. */
function table(decks, over = {}, cards = null) {
  const all = cards ?? Object.values(decks).flat();
  const m = createMatch({ playerIds: Object.keys(decks).map(Number), cards: all, attributes: ATTRS, config: config(over), rng: () => 0 });
  for (const [id, list] of Object.entries(decks)) m.decks[id] = list.map((c) => c.id);
  m.pot = [];
  begin(m);
  return m;
}
const everyCard = (m) => [...Object.values(m.decks).flat(), ...m.pot].sort((a, b) => a - b);
const call = (m, stat, userId = m.callerId) => callStat(m, { userId, stat, turn: m.turn });

test('dealing: every card is used once, shared equally, extras by a fixed rule', () => {
  for (const players of [2, 3, 4, 5]) {
    for (const size of [10, 11, 13, 30, 47]) {
      const ids = Array.from({ length: players }, (_, i) => i + 1);
      const m = createMatch({ playerIds: ids, cards: deckOf(size), attributes: ATTRS, config: config() });
      assert.equal(m.total, size);
      assert.deepEqual(everyCard(m), deckOf(size).map((c) => c.id));
      const counts = ids.map((id) => m.decks[id].length);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
      // Extras start with the player after the first caller, so the caller is the last to get one.
      if (size % players) assert.equal(m.decks[m.callerId].length, Math.floor(size / players));

      const p = createMatch({ playerIds: ids, cards: deckOf(size), attributes: ATTRS, config: config({ leftover: 'pot' }) });
      assert.ok(ids.every((id) => p.decks[id].length === Math.floor(size / players)));
      assert.equal(p.pot.length, size % players);
    }
  }
});

test('the shuffle reaches every position and the first caller is random', () => {
  const firsts = new Set();
  const tops = new Set();
  for (let i = 0; i < 400; i++) {
    const m = createMatch({ playerIds: [1, 2, 3], cards: deckOf(12), attributes: ATTRS, config: config() });
    firsts.add(m.callerId);
    tops.add(m.decks[1][0]);
  }
  assert.equal(firsts.size, 3);
  assert.equal(tops.size, 12);
  assert.deepEqual(shuffle([1, 2, 3, 4], () => 0).sort(), [1, 2, 3, 4]);
});

test('too few players or cards is explained, and switched-off or blank cards are not dealt', () => {
  assert.throws(() => createMatch({ playerIds: [1], cards: deckOf(10), attributes: ATTRS, config: config() }), /at least 2 players/);
  assert.throws(() => createMatch({ playerIds: [1, 2, 3, 4, 5], cards: deckOf(9), attributes: ATTRS, config: config() }), /9 cards switched on. 5 players need at least 10/);
  const m = createMatch({ playerIds: [1, 2], cards: [...deckOf(4), { id: 99, no: 99, name: 'Blank', stats: {} }], attributes: ATTRS, config: config() });
  assert.equal(m.total, 4);
  const few = createMatch({ playerIds: [1, 2], cards: deckOf(40), attributes: ATTRS, config: config({ cardLimit: 12 }) });
  assert.equal(few.total, 12);
});

test('up to 8 players share at most 48 cards, a new mix from the whole set every match', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const m = createMatch({ playerIds: [1, 2, 3, 4, 5, 6, 7, 8], cards: deckOf(200), attributes: ATTRS, config: config() });
    assert.equal(m.total, 48);
    const dealt = Object.values(m.decks).flat();
    assert.equal(new Set(dealt).size, 48, 'no card is dealt twice');
    assert.ok(Object.values(m.decks).every((d) => d.length === 6));
    dealt.forEach((id) => seen.add(id));
  }
  assert.equal(seen.size, 200, 'every card of the set gets its turn');
  // Whatever the number of players, nobody has more than one card more than anybody else.
  for (let n = 2; n <= 8; n++) {
    const m = createMatch({ playerIds: Array.from({ length: n }, (_, i) => i + 1), cards: deckOf(200), attributes: ATTRS, config: config() });
    const sizes = Object.values(m.decks).map((d) => d.length);
    assert.equal(sizes.reduce((a, b) => a + b, 0), 48);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${n} players: ${sizes}`);
  }
});

test('lower rank wins, higher measurements win, and the winner gets the cards at the bottom', () => {
  const m = table({ 1: [card(1, 2, 50, 200), card(2, 9, 41, 210)], 2: [card(3, 1, 44, 300), card(4, 8, 42, 220)], 3: [card(5, 7, 60, 250), card(6, 6, 43, 230)] });
  assert.equal(m.callerId, 1);
  call(m, 'rank'); // 2, 1, 7: player 2 has the best rank
  assert.equal(m.showdown.winnerId, 2);
  assert.deepEqual(m.decks[2], [4, 3, 5, 1]); // own card first, then round the table
  assert.deepEqual(m.decks[1], [2]);
  assert.equal(m.showdown.collected, 3);
  advance(m);
  assert.equal(m.round, 2);
  assert.equal(m.callerId, 2, 'the round winner calls next');
  call(m, 'chest'); // 41, 42, 43
  assert.equal(m.showdown.winnerId, 3);
  assert.deepEqual(m.out, [{ userId: 1, round: 2, reason: 'cards' }]);
});

test('comparison rules come from the set, not from the code', () => {
  const lowWeight = ATTRS.map((a) => (a.key === 'weight' ? { ...a, better: 'low' } : a));
  const cards = [card(1, 1, 40, 300), card(2, 2, 40, 200), card(3, 3, 40, 250), card(4, 4, 40, 260)];
  const m = createMatch({ playerIds: [1, 2], cards, attributes: lowWeight, config: config(), rng: () => 0 });
  m.decks = { 1: [1, 3], 2: [2, 4] };
  begin(m);
  call(m, 'weight');
  assert.equal(m.showdown.winnerId, 2);
});

test('only the caller can call, once, for this exact turn, with a stat on their card', () => {
  const m = table({ 1: [card(1, 1, 50, 200), card(2, 5, 41, 210)], 2: [card(3, 2, 44, 300), card(4, 8, 42, 220)] });
  assert.throws(() => call(m, 'rank', 2), /not your turn/);
  assert.throws(() => call(m, 'rank', 77), /not playing/);
  assert.throws(() => call(m, 'charisma'), /one of the stats/);
  assert.throws(() => call(m, '__proto__'), /one of the stats/);
  assert.throws(() => callStat(m, { userId: 1, stat: 'rank', turn: m.turn - 1 }), /already over/);
  assert.throws(() => callStat(m, { userId: 1, stat: 'rank' }), /already over/);
  const turn = m.turn;
  callStat(m, { userId: 1, stat: 'rank', turn });
  const after = JSON.stringify(m.decks);
  assert.throws(() => callStat(m, { userId: 1, stat: 'chest', turn }), /already been called/);
  advance(m);
  assert.throws(() => callStat(m, { userId: 1, stat: 'chest', turn }), /already over/, 'a late double tap cannot play the next card');
  assert.equal(JSON.stringify(m.decks), after);
});

test('a stat the card does not have cannot be called and cannot win', () => {
  const blank = { id: 3, no: 3, name: 'No rank', stats: { chest: 44, weight: 220 } };
  const m = table({ 1: [blank, card(1, 1, 50, 200)], 2: [card(2, 90, 40, 210), card(4, 8, 42, 220)] });
  assert.deepEqual(callable(m, 1), ['chest', 'weight']);
  assert.throws(() => call(m, 'rank'), /no value/);
  const n = table({ 2: [card(2, 90, 40, 210), card(4, 8, 42, 220)], 1: [blank, card(1, 1, 50, 200)] });
  n.callerId = 2;
  call(n, 'rank');
  assert.equal(n.showdown.winnerId, 2, 'rank 90 still beats no rank');
});

test('a tie fills the pot; the same players play on and the winner takes everything', () => {
  const m = table({
    1: [card(1, 1, 50, 200), card(2, 5, 48, 210), card(3, 6, 40, 210)],
    2: [card(4, 2, 50, 300), card(5, 8, 42, 220), card(6, 9, 40, 210)],
    3: [card(7, 3, 44, 250), card(8, 7, 43, 230), card(9, 10, 40, 210)],
  });
  call(m, 'chest'); // 50, 50, 44
  assert.equal(m.showdown.winnerId, null);
  assert.deepEqual(m.showdown.tied, [1, 2]);
  assert.equal(m.pot.length, 3);
  advance(m);
  assert.equal(m.round, 1, 'a tie-break belongs to the same round');
  assert.equal(m.tieBreak, 1);
  assert.equal(m.callerId, 1);
  assert.deepEqual(m.contenders, [1, 2, 3]);
  call(m, 'rank'); // 5, 8, 7
  assert.equal(m.showdown.winnerId, 1);
  assert.equal(m.showdown.collected, 6);
  assert.deepEqual(m.decks[1], [3, 2, 5, 8, 1, 4, 7]);
  assert.equal(m.pot.length, 0);
});

test('tie rules: same stat straight away, or only the tied players', () => {
  const decks = {
    1: [card(1, 1, 50, 200), card(2, 5, 48, 210), card(3, 6, 40, 210)],
    2: [card(4, 2, 50, 300), card(5, 8, 49, 220), card(6, 9, 40, 210)],
    3: [card(7, 3, 44, 250), card(8, 7, 60, 230), card(9, 10, 40, 210)],
  };
  const same = table(decks, { tieRule: 'same' });
  call(same, 'chest');
  const turn = same.turn;
  advance(same);
  assert.equal(same.phase, 'reveal');
  assert.equal(same.turn, turn + 1);
  assert.equal(same.showdown.stat, 'chest');
  assert.equal(same.showdown.winnerId, 3);
  assert.equal(same.showdown.collected, 6);

  const tied = table(decks, { tieRule: 'tied' });
  call(tied, 'chest');
  advance(tied);
  assert.deepEqual(tied.contenders, [1, 2]);
  assert.equal(viewMatch(tied, 3).cards[3], undefined, 'someone sitting out does not see their next card');
  call(tied, 'chest'); // 48 v 49
  assert.equal(tied.showdown.winnerId, 2);
  assert.equal(tied.showdown.collected, 5);
  assert.deepEqual(tied.decks[3], [8, 9]);
});

test('running out of cards in a tie', () => {
  // One player still has cards: they take the pot.
  const m = table({ 1: [card(1, 1, 50, 200)], 2: [card(2, 2, 50, 300), card(3, 8, 42, 220)] }, {}, [...deckOf(4)]);
  m.cards = Object.fromEntries([card(1, 1, 50, 200), card(2, 2, 50, 300), card(3, 8, 42, 220)].map((c) => [c.id, c]));
  call(m, 'chest');
  assert.equal(m.showdown.winnerId, 2);
  assert.equal(m.showdown.by, 'last');
  advance(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.winnerId, 2);
  assert.equal(m.result.reason, 'all_cards');

  // Nobody can play on: the other stats on the same cards decide, in printed order.
  const n = table({ 1: [card(1, 1, 50, 200)], 2: [card(2, 1, 50, 300)] }, {}, [...deckOf(4)]);
  n.cards = Object.fromEntries([card(1, 1, 50, 200), card(2, 1, 50, 300)].map((c) => [c.id, c]));
  call(n, 'chest');
  assert.equal(n.showdown.by, 'countback');
  assert.equal(n.showdown.decider, 'weight');
  assert.equal(n.showdown.winnerId, 2);
  assert.equal(n.decks[2].length, 2);

  // Identical cards: the caller takes it, so a match can always finish.
  const k = table({ 1: [card(1, 1, 50, 200)], 2: [card(2, 1, 50, 200)] }, {}, [...deckOf(4)]);
  k.cards = Object.fromEntries([card(1, 1, 50, 200), card(2, 1, 50, 200)].map((c) => [c.id, c]));
  call(k, 'chest');
  assert.equal(k.showdown.winnerId, 1);
  assert.equal(k.showdown.decider, null);
});

test('timeout rules', () => {
  const decks = () => ({ 1: [card(1, 1, 50, 200), card(2, 5, 48, 210)], 2: [card(4, 2, 40, 300), card(5, 8, 49, 220)], 3: [card(7, 3, 44, 250), card(8, 7, 60, 230)] });
  const r = table(decks());
  timeUp(r, { rng: () => 1 });
  assert.equal(r.phase, 'reveal');
  assert.equal(r.showdown.stat, 'chest');
  assert.equal(r.showdown.cause, 'timeout');
  assert.deepEqual(r.scores[1].stats, {}, 'a random call is not the player’s own choice');

  const p = table(decks(), { timeoutRule: 'pass' });
  const turns = [p.turn];
  timeUp(p); turns.push(p.turn);
  assert.equal(p.callerId, 2);
  assert.equal(p.event.kind, 'pass');
  timeUp(p); turns.push(p.turn);
  assert.equal(p.callerId, 3);
  assert.equal(new Set(turns).size, 3);
  timeUp(p);
  assert.equal(p.phase, 'reveal', 'when everyone has run out of time a stat is called');

  const f = table(decks(), { timeoutRule: 'forfeit' });
  timeUp(f);
  assert.equal(f.callerId, 2);
  assert.deepEqual(f.pot, [1]);
  assert.deepEqual(f.decks[1], [2]);
  assert.equal(f.event.kind, 'forfeit');
  call(f, 'weight'); // 210, 300, 250
  assert.equal(f.showdown.collected, 4);
  assert.equal(f.showdown.winnerId, 2);
});

test('forfeiting the last card can end the match', () => {
  const m = table({ 1: [card(1, 1, 50, 200)], 2: [card(4, 2, 40, 300), card(5, 8, 49, 220), card(6, 9, 49, 220)] }, { timeoutRule: 'forfeit' });
  timeUp(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.winnerId, 2);
  assert.equal(m.decks[2].length, 4);
});

test('leaving: cards go to the pot, the turn moves on, and the last player wins', () => {
  const m = table({ 1: [card(1, 1, 50, 200), card(2, 5, 48, 210)], 2: [card(4, 2, 40, 300), card(5, 8, 49, 220)], 3: [card(7, 3, 44, 250), card(8, 7, 60, 230)] });
  const turn = m.turn;
  removePlayer(m, 1);
  assert.equal(m.callerId, 2);
  assert.ok(m.turn > turn);
  assert.equal(m.pot.length, 2);
  assert.deepEqual(m.contenders, [2, 3]);
  removePlayer(m, 1); // twice is harmless
  assert.equal(m.out.length, 1);
  call(m, 'weight');
  assert.equal(m.showdown.collected, 4);
  removePlayer(m, 3);
  assert.equal(m.phase, 'reveal', 'the result on screen is not cut short');
  advance(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.winnerId, 2);
  assert.equal(m.result.reason, 'last_player');
  assert.equal(m.decks[2].length, 6);
});

test('a winner who leaves before the final screen still wins', () => {
  const m = table({ 1: [card(1, 1, 50, 200), card(2, 2, 50, 200)], 2: [card(4, 9, 40, 300), card(5, 9, 41, 220)] });
  call(m, 'rank');
  advance(m);
  call(m, 'rank');
  assert.equal(m.decks[1].length, 4);
  removePlayer(m, 1);
  advance(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.winnerId, 1);
  assert.equal(m.result.reason, 'all_cards');
});

test('leaving in the middle of a tie-break between tied players', () => {
  const m = table(
    { 1: [card(1, 1, 50, 200), card(2, 5, 48, 210)], 2: [card(4, 2, 50, 300), card(5, 8, 49, 220)], 3: [card(7, 3, 44, 250), card(8, 7, 60, 230)] },
    { tieRule: 'tied' },
  );
  call(m, 'chest');
  advance(m);
  assert.deepEqual(m.contenders, [1, 2]);
  removePlayer(m, 1);
  assert.equal(m.round, 2);
  assert.equal(m.pot.length, 0, 'the other tied player takes the pot');
  assert.equal(m.decks[2].length, 5);
  assert.equal(m.callerId, 2);
  assert.deepEqual(m.contenders, [2, 3]);
});

test('turns can go round the table instead of to the winner', () => {
  const m = createMatch({ playerIds: [1, 2, 3, 4], cards: deckOf(40), attributes: ATTRS, config: config({ nextTurn: 'rotate' }), rng: () => 0 });
  begin(m);
  const callers = [];
  for (let i = 0; i < 6; i++) {
    callers.push(m.callerId);
    call(m, 'rank');
    while (m.phase === 'reveal') advance(m);
  }
  assert.deepEqual(callers, [1, 2, 3, 4, 1, 2]);
});

test('a round limit or the host can end it: most cards wins, equal cards share the place', () => {
  const m = createMatch({ playerIds: [1, 2, 3], cards: deckOf(30), attributes: ATTRS, config: config({ maxRounds: 5 }) });
  begin(m);
  for (let i = 0; i < 100 && m.phase !== 'done'; i++) (m.phase === 'choose' ? timeUp : advance)(m);
  assert.equal(m.result.reason, 'round_limit');
  assert.equal(m.result.rounds, 5);
  const counts = m.result.standings.map((s) => s.cards);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));

  const h = table({ 1: [card(1, 1, 50, 200), card(2, 5, 48, 210)], 2: [card(4, 2, 50, 300), card(5, 8, 49, 220)], 3: [card(7, 3, 44, 250), card(8, 9, 41, 251)] });
  h.pot.push(h.decks[3].pop());
  endMatch(h);
  assert.equal(h.result.winnerId, null);
  assert.deepEqual(h.result.winnerIds, [1, 2]);
  assert.deepEqual(h.result.standings.map((s) => s.rank), [1, 1, 3]);
});

test('what each player can see: never a coming card, never a hidden one', () => {
  for (const openCards of [false, true]) {
    const m = createMatch({ playerIds: [1, 2, 3], cards: deckOf(30), attributes: ATTRS, config: config({ openCards }) });
    assert.deepEqual(viewMatch(m, 1).cards, {}, 'nothing is shown while dealing');
    begin(m);
    for (let i = 0; i < 40 && m.phase !== 'done'; i++) {
      const tops = Object.fromEntries(m.seats.map((id) => [id, m.decks[id][0]]));
      for (const viewer of [...m.seats, 999]) {
        const v = viewMatch(m, viewer);
        const text = JSON.stringify(v);
        assert.ok(!('decks' in v) && !text.includes('"decks"'));
        const seen = new Set(Object.values(v.cards).map((c) => c.id));
        if (m.phase === 'choose') {
          const allowed = openCards ? m.contenders.map((id) => tops[id]) : m.contenders.includes(viewer) ? [tops[viewer]] : [];
          assert.deepEqual([...seen].sort(), [...allowed].sort());
          assert.equal(v.showdown, null);
          assert.equal(v.callable.length > 0, viewer === m.callerId);
        } else {
          assert.deepEqual([...seen].sort(), m.showdown.plays.map((p) => p.cardId).sort());
          for (const id of m.seats) {
            const next = m.decks[id][0];
            if (next && !m.showdown.plays.some((p) => p.cardId === next)) assert.ok(!seen.has(next), 'the next card stays hidden during the result');
          }
        }
      }
      (m.phase === 'choose' ? timeUp : advance)(m);
    }
  }
});

test('deck order never changes except by playing the top card and collecting at the bottom', () => {
  const m = createMatch({ playerIds: [1, 2, 3, 4], cards: deckOf(33), attributes: ATTRS, config: config() });
  begin(m);
  let before = structuredClone(m.decks);
  for (let i = 0; i < 300 && m.phase !== 'done'; i++) {
    if (m.phase === 'choose') {
      timeUp(m);
      for (const id of m.seats) {
        const rest = before[id].slice(m.showdown.plays.some((p) => p.userId === id) ? 1 : 0);
        assert.deepEqual(m.decks[id].slice(0, rest.length), rest);
      }
    } else advance(m);
    before = structuredClone(m.decks);
  }
});

test('2,000 random matches with every rule: no card is lost and every match can finish', () => {
  const lengths = [];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  for (let g = 0; g < 2000; g++) {
    const players = 2 + (g % 7);
    const size = players * 2 + Math.floor(Math.random() * 30);
    const cards = deckOf(size).map((c) => (Math.random() < 0.1 ? { ...c, stats: { ...c.stats, [pick(['rank', 'chest', 'weight'])]: null } } : c));
    // Few different values, so ties are common.
    if (g % 3 === 0) for (const c of cards) c.stats = { rank: 1 + Math.floor(Math.random() * 3), chest: 44 + Math.floor(Math.random() * 2), weight: 200 };
    const rules = Object.fromEntries(Object.entries(RULES).map(([k, o]) => [k, pick(o).id]));
    const m = createMatch({ playerIds: Array.from({ length: players }, (_, i) => 100 + i), cards, attributes: ATTRS, config: config({ ...rules, openCards: g % 2 === 0 }) });
    const ids = JSON.stringify(everyCard(m));
    begin(m);
    let steps = 0;
    while (m.phase !== 'done') {
      if (++steps > 20_000) assert.fail(`match did not end: ${JSON.stringify(m.config)}`);
      if (m.phase === 'choose') {
        assert.ok(m.contenders.length > 1);
        assert.ok(m.contenders.includes(m.callerId));
        assert.ok(m.contenders.every((id) => m.decks[id].length > 0));
        const roll = Math.random();
        if (roll < 0.1) timeUp(m);
        else if (roll < 0.105 && players > 2) removePlayer(m, pick(m.seats));
        else callStat(m, { userId: m.callerId, stat: pick(callable(m, m.callerId)), turn: m.turn });
      } else {
        if (Math.random() < 0.003) removePlayer(m, pick(m.seats));
        advance(m);
      }
      assert.equal(JSON.stringify(everyCard(m)), ids);
    }
    lengths.push(m.result.rounds);
    assert.equal(holders(m).length, 1);
    assert.equal(m.decks[m.result.winnerId].length, m.total);
    assert.equal(m.result.standings[0].userId, m.result.winnerId);
    assert.equal(m.result.standings.filter((s) => s.rank === 1).length, 1);
  }
  lengths.sort((a, b) => a - b);
  console.log(`rounds per match: median ${lengths[1000]}, 90% under ${lengths[1800]}, longest ${lengths.at(-1)}`);
});

test('settings are cleaned: unknown rules and silly numbers are refused', () => {
  assert.deepEqual(sanitizeConfig(null), { config: defaultConfig(), errors: [] });
  const ok = sanitizeConfig({ maxPlayers: '4', turnSeconds: 40, tieRule: 'tied', openCards: 1, cardLimit: 20, maxRounds: 50, evil: true });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.config.maxPlayers, 4);
  assert.equal(ok.config.openCards, true);
  assert.equal('evil' in ok.config, false);
  for (const bad of [{ maxPlayers: 9 }, { maxPlayers: 1 }, { turnSeconds: 5 }, { turnSeconds: 0 }, { tieRule: 'x' }, { timeoutRule: 'constructor' }, { cardLimit: 3 }, { cardLimit: 49 }, { maxRounds: 2 }, { setId: 'abc' }]) {
    assert.ok(sanitizeConfig(bad).errors.length, JSON.stringify(bad));
  }
  assert.equal(defaultConfig().turnSeconds, 45);
  assert.equal(LIMITS.maxPlayers, 8);
  assert.equal(LIMITS.maxDeck, 48);
});
