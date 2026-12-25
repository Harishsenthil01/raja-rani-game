// Ace in Cards' rules on their own: the deck, following suit, cutting, who loses a round, the penalty
// cards in their fixed order, limits, the winner, leaving, and thousands of random rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, defaultConfig, sanitizeConfig } from '../src/games/ace/config.js';
import { DECK, cardName, deal, highest, playable, sortHand, suitOf } from '../src/games/ace/deck.js';
import { advance, begin, createMatch, endMatch, nextRound, playCard, playing, removePlayer, stepMs, timeUp, viewMatch } from '../src/games/ace/engine.js';
import { SEQUENCE, SETS, penaltyCards, penaltyFor, reachedLimit } from '../src/games/ace/penalty.js';
import { tally } from '../src/games/ace/record.js';
import { standings } from '../src/games/ace/winner.js';

/** The same "random" numbers every time. */
function seeded(seed) {
  let x = seed * 2654435761 % 4294967296 || 1;
  return (n) => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return x % n;
  };
}
const ids = (n) => Array.from({ length: n }, (_, i) => i + 1);
const config = (extra) => ({ ...defaultConfig(), ...extra });
const play = (m, userId, card) => playCard(m, { userId, card, turn: m.turn });
const table = (m) => m.table.map((x) => x.card);

/** A round in the middle of play, with the hands given and `leader` about to lead. All other cards are out. */
function midway(hands, { leader = 1, ...extra } = {}) {
  const m = createMatch({ playerIds: Object.keys(hands).map(Number), config: config(extra), rng: seeded(1) });
  begin(m);
  const held = Object.values(hands).flat();
  Object.assign(m, { hands: structuredClone(hands), table: [], waste: DECK.filter((c) => !held.includes(c)), lap: 2, leaderId: leader, turnId: leader, phase: 'play', last: null, left: null, safe: [] });
  return m;
}
/** Every one of the 52 cards is in exactly one place. */
function whole(m) {
  const all = [...Object.values(m.hands).flat(), ...table(m), ...m.waste];
  assert.equal(all.length, 52, `${all.length} cards`);
  assert.equal(new Set(all).size, 52, 'a card is there twice');
}
const next = (m, rng) => { advance(m, { rng }); return m; };
/** Let `loser` lose this round, whatever cards were dealt. */
function lose(m, loser) {
  if (m.phase === 'deal') begin(m);
  const others = playing(m).filter((id) => id !== loser);
  const waste = DECK.filter((c) => !['3H', '2H', '9C'].includes(c));
  Object.assign(m, { hands: { ...Object.fromEntries(m.seats.map((id) => [id, []])), [loser]: ['3H', '9C'], [others[0]]: ['2H'] }, table: [], waste, lap: 2, leaderId: loser, turnId: loser, phase: 'play', last: null, safe: others.slice(1) });
  play(m, loser, '3H');
  play(m, others[0], '2H');
  advance(m);
  assert.equal(m.phase, 'result');
  assert.equal(m.log.at(-1).loserId, loser);
}

// ---------- the deck

test('the deck: 52 different cards, 13 in each of the four suits, and nobody can change it', () => {
  assert.equal(new Set(DECK).size, 52);
  for (const s of ['S', 'C', 'D', 'H']) assert.equal(DECK.filter((c) => suitOf(c) === s).length, 13);
  assert.throws(() => { DECK[0] = 'XX'; });
  assert.equal(cardName('AS'), 'Ace of Spades');
  assert.equal(cardName('10H'), '10 of Hearts');
  assert.equal(cardName('KC'), 'King of Clubs');
});

test('dealing: all cards go out, as evenly as can be, in a different order every time', () => {
  for (let n = 2; n <= 8; n++) {
    const hands = deal(ids(n), seeded(n));
    const sizes = Object.values(hands).map((h) => h.length);
    assert.equal(sizes.reduce((a, b) => a + b), 52);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.equal(new Set(Object.values(hands).flat()).size, 52);
  }
  const a = deal([1, 2, 3], seeded(5));
  const b = deal([1, 2, 3], seeded(6));
  assert.notDeepEqual(a, b);
  assert.deepEqual(sortHand(['2D', 'AS', '10H', 'KH', '3C', '2S']), ['AS', '2S', 'KH', '10H', '3C', '2D']);
});

test('the one extra card goes to a different player each round', () => {
  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 6 }), rng: seeded(3) });
  const more = [];
  for (let r = 0; r < 3; r++) {
    more.push(m.seats.find((id) => m.hands[id].length === 18));
    lose(m, 1);
    nextRound(m);
  }
  assert.deepEqual([...more].sort(), [1, 2, 3]);
});

test('which cards may be played, and which one is the highest', () => {
  assert.deepEqual(playable(['AS', '3H', '2H'], 'H'), ['3H', '2H']);
  assert.deepEqual(playable(['AS', '3C'], 'H'), ['AS', '3C'], 'without the suit any card goes');
  assert.deepEqual(playable(['AS', '3C'], null), ['AS', '3C'], 'the leader is free');
  assert.deepEqual(playable(['AS', '2H', '9S', '3C'], null, ['2H', '9S']), ['AS', '3C'], 'what they have just taken waits');
  assert.deepEqual(playable(['2H', '9S'], null, ['2H', '9S']), ['9S'], 'nothing else in the hand: the card that cut');
  assert.deepEqual(playable(['2H', '9S'], 'H', ['2H', '9S']), ['2H'], 'following suit comes before everything');
  assert.equal(highest([{ userId: 1, card: '5H' }, { userId: 2, card: '9H' }, { userId: 3, card: 'AS' }]).userId, 2, 'another suit never counts');
  assert.equal(highest([{ userId: 1, card: '10H' }, { userId: 2, card: '9H' }]).userId, 1);
});

// ---------- a turn round the table

test('the Ace of Spades goes first by itself, and the next player follows', () => {
  for (let seed = 1; seed < 30; seed++) {
    const m = createMatch({ playerIds: ids(4), config: config(), rng: seeded(seed) });
    assert.equal(m.phase, 'deal');
    const owner = m.seats.find((id) => m.hands[id].includes('AS'));
    begin(m);
    assert.deepEqual(m.table, [{ userId: owner, card: 'AS' }]);
    assert.equal(m.turnId, m.seats[(m.seats.indexOf(owner) + 1) % 4]);
    assert.equal(m.phase, 'play');
    whole(m);
  }
});

test('the first turn of a round can’t be cut: the cards go out and the Ace of Spades leads again', () => {
  const m = createMatch({ playerIds: ids(3), config: config(), rng: seeded(2) });
  m.hands = { 1: ['AS', '4H'], 2: ['KH', '5D'], 3: ['3S', '9C'] };
  begin(m);
  assert.deepEqual(m.table, [{ userId: 1, card: 'AS' }]);
  play(m, 2, 'KH'); // no spade
  assert.equal(m.phase, 'play', 'it goes on after a card of another suit');
  assert.equal(m.turnId, 3);
  play(m, 3, '3S');
  assert.equal(m.last.kind, 'first');
  next(m);
  assert.equal(m.turnId, 1);
  assert.deepEqual(m.waste, ['AS', 'KH', '3S']);
  assert.equal(m.tally[2].cuts, 0);
});

test('everyone follows suit: the cards go out of the round and the highest card leads next', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['9H', '4C'] });
  play(m, 1, '5H');
  play(m, 2, 'QH');
  play(m, 3, '9H');
  assert.equal(m.phase, 'sweep');
  assert.deepEqual(m.last, { kind: 'out', cutId: null, highId: 2, cards: 3 });
  whole(m);
  next(m);
  assert.equal(m.phase, 'play');
  assert.equal(m.turnId, 2);
  assert.deepEqual(m.table, []);
  whole(m);
});

test('without the suit you cut: play stops at once and the highest card of the suit takes everything', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['AS', '4C'], 4: ['KH', '6C'] });
  play(m, 1, '5H');
  play(m, 2, 'QH');
  play(m, 3, 'AS'); // player 4 doesn't get to play, and the Ace doesn't count
  assert.equal(m.phase, 'sweep');
  assert.deepEqual(m.last, { kind: 'cut', cutId: 3, highId: 2, cards: 3 });
  next(m);
  assert.deepEqual(m.hands[2], sortHand(['3C', '5H', 'QH', 'AS']));
  assert.equal(m.turnId, 2, 'and leads next');
  assert.equal(m.tally[3].cuts, 1);
  assert.equal(m.tally[2].piles, 1);
  assert.equal(m.tally[2].taken, 3);
  whole(m);
});

test('a card never comes straight back: whoever takes a cut pile leads with a card they already had', () => {
  // As it was reported: a player leads the Two of Hearts, the next one has no heart and cuts, and the Two came again.
  const m = midway({ 1: ['2H', '5D', 'KC'], 2: ['9S', '4C'], 3: ['8H', '7D'] });
  play(m, 1, '2H');
  assert.deepEqual(m.hands[1], ['5D', 'KC'], 'a card that is played is out of the hand at once');
  play(m, 2, '9S');
  assert.deepEqual(m.hands[2], ['4C']);
  whole(m);
  next(m);
  assert.deepEqual(m.hands[1], sortHand(['2H', '9S', '5D', 'KC']), 'the pile is in their hand');
  assert.equal(m.turnId, 1);
  assert.deepEqual([viewMatch(m, 1).pile, viewMatch(m, 2).pile, viewMatch(m, 3).pile], [['2H', '9S'], [], []], 'only they are told that it waits');
  for (const card of ['2H', '9S']) assert.throws(() => play(m, 1, card), /just taken that card/);
  for (let i = 0; i < 4; i++) {
    const late = structuredClone(m);
    timeUp(late, { rng: (n) => i % n });
    assert.ok(['5D', 'KC'].includes(late.table[0].card), 'the clock follows the rule too');
  }
  const old = structuredClone(m);
  delete old.pile; // a match that was saved before there was this rule
  playCard(old, { userId: 1, card: '2H', turn: old.turn });
  play(m, 1, '5D');
  assert.deepEqual(m.pile, []);
  play(m, 2, '4C');
  next(m); // cut again: now the first two are like any other card
  assert.throws(() => play(m, 1, '5D'), /just taken that card/);
  play(m, 1, '2H');
  play(m, 3, '8H');
  whole(m);
});

test('with nothing but the pile in the hand, the card that cut goes next', () => {
  const m = midway({ 1: ['2H'], 2: ['9S', '4C'], 3: ['8H', '7D'] });
  play(m, 1, '2H');
  play(m, 2, '9S');
  next(m);
  assert.throws(() => play(m, 1, '2H'), /just taken that card/);
  timeUp(m);
  assert.deepEqual(table(m), ['9S']);
});

test('the pile waits for its new owner only: if they leave, the next player leads with any card', () => {
  const m = midway({ 1: ['2H', '5D'], 2: ['9S', '4C'], 3: ['8H', '7D'] });
  play(m, 1, '2H');
  play(m, 2, '9S');
  next(m);
  removePlayer(m, 1);
  assert.equal(m.turnId, 2);
  assert.deepEqual(m.pile, []);
  play(m, 2, '4C');
  whole(m);
});

test('you must follow suit if you can, play in turn, once, and only cards you have', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['9H', '4C'] });
  assert.throws(() => play(m, 2, 'QH'), /not your turn/);
  assert.throws(() => play(m, 9, 'QH'), /not playing/);
  assert.throws(() => play(m, 1, 'KS'), /don’t have that card/);
  assert.throws(() => play(m, 1, undefined), /don’t have that card/);
  assert.throws(() => play(m, 1, ['5H']), /don’t have that card/);
  const { turn } = m;
  play(m, 1, '5H');
  assert.throws(() => playCard(m, { userId: 1, card: '2C', turn }), /not your turn/, 'a second tap');
  assert.throws(() => playCard(m, { userId: 2, card: 'QH', turn }), /already over/, 'a tap for an older turn');
  assert.throws(() => play(m, 2, '3C'), /still have a heart/);
  play(m, 2, 'QH');
  play(m, 3, '9H');
  assert.throws(() => play(m, 2, '3C'), /Wait for the next turn/);
  whole(m);
});

// ---------- the end of a round

test('no cards left is safe. The first one safe wins the round, the last one with cards loses it', () => {
  const m = midway({ 1: ['5H'], 2: ['QH', '3C'], 3: ['9H', '4C'] });
  play(m, 1, '5H');
  play(m, 2, 'QH');
  play(m, 3, '9H');
  next(m);
  assert.deepEqual(m.safe, [1]);
  assert.equal(m.turnId, 2);
  play(m, 2, '3C');
  assert.equal(m.turnId, 3, 'whoever is safe is not asked any more');
  play(m, 3, '4C');
  next(m);
  // Both ran out together: the higher card would have to go on, so player 3 loses.
  assert.equal(m.phase, 'result');
  assert.deepEqual(m.log[0], { round: 1, winnerId: 1, loserId: 3, order: [1, 2], left: [], laps: 3, out: false, ends: null });
  assert.deepEqual(m.penalties, { 1: [], 2: [], 3: [1] });
  assert.equal(m.won[1], 1);
});

test('your last card can come back to you: if somebody cuts, the highest card takes the pile', () => {
  const m = midway({ 1: ['5H'], 2: ['3C', '2D'], 3: ['9H', '4C'] });
  play(m, 1, '5H');
  play(m, 2, '3C'); // cuts
  next(m);
  assert.deepEqual(m.safe, []);
  assert.deepEqual(m.hands[1], ['5H', '3C']);
  assert.equal(m.turnId, 1);
});

test('whoever would lead but has no cards left is safe, and the next player leads', () => {
  const m = midway({ 1: ['KH'], 2: ['QH', '3C'], 3: ['9H', '4C'] });
  play(m, 1, 'KH');
  play(m, 2, 'QH');
  play(m, 3, '9H');
  assert.equal(m.last.highId, 1);
  next(m);
  assert.deepEqual(m.safe, [1]);
  assert.equal(m.turnId, 2);
});

test('several safe at once: whoever played first in that turn was first', () => {
  const m = midway({ 1: ['2H', '3C'], 2: ['QH'], 3: ['9H'], 4: ['4H', '5C'] });
  play(m, 1, '2H');
  play(m, 2, 'QH');
  play(m, 3, '9H');
  play(m, 4, '4H');
  next(m);
  assert.deepEqual(m.safe, [2, 3]);
  assert.equal(m.turnId, 4, 'player 2 had the highest card but is safe: the next one with cards leads');
});

test('the cutter’s last card: they are safe, and the round is over when one player is left', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['AS'] });
  play(m, 1, '5H');
  play(m, 2, 'AS');
  next(m);
  assert.equal(m.phase, 'result');
  assert.deepEqual(m.log[0].left, ['AS', '5H', '2C'], 'the loser shows what they were left with');
  assert.equal(m.log[0].winnerId, 2);
  assert.equal(m.log[0].loserId, 1);
});

// ---------- penalty cards

test('the penalty cards come in the fixed order, by the number of the round', () => {
  const table = ['AS', 'AC', 'AD', 'AH', 'KS', 'KC', 'KD', 'KH', 'QS', 'QC', 'QD', 'QH'];
  table.forEach((card, i) => assert.equal(penaltyFor(i + 1), card, `round ${i + 1}`));
  assert.deepEqual([13, 14, 15, 16, 17].map(penaltyFor), ['JS', 'JC', 'JD', 'JH', '10S']);
  assert.equal(penaltyFor(52), '2H');
  assert.equal(new Set(SEQUENCE).size, 52);
  assert.equal(LIMITS.rounds.max, SEQUENCE.length);
});

test('the example from the plan: A loses rounds 1 and 2, B round 3, C round 4', () => {
  const [A, B, C, D] = [1, 2, 3, 4];
  const m = createMatch({ playerIds: [A, B, C, D], config: config({ rounds: 4 }), rng: seeded(8) });
  for (const [i, loser] of [A, A, B, C].entries()) {
    lose(m, loser);
    assert.equal(m.log.length, i + 1);
    assert.equal(m.log[i].ends, i === 3 ? 'rounds' : null);
    advance(m);
  }
  assert.deepEqual(penaltyCards(m.penalties[A]), ['AS', 'AC']);
  assert.deepEqual(penaltyCards(m.penalties[B]), ['AD']);
  assert.deepEqual(penaltyCards(m.penalties[C]), ['AH']);
  assert.deepEqual(penaltyCards(m.penalties[D]), []);
  assert.equal(m.phase, 'done');
  assert.deepEqual(m.result.winnerIds, [D]);
  // B and C have one card each; C has won more rounds.
  assert.deepEqual([m.won[B], m.won[C]], [1, 3]);
  assert.deepEqual(m.result.standings.map((r) => [r.userId, r.rank, r.penalties]), [[D, 1, 0], [C, 2, 1], [B, 3, 1], [A, 4, 2]]);
});

test('a penalty card is given once, and the next round starts once', () => {
  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 5 }), rng: seeded(4) });
  lose(m, 2);
  const { turn } = m;
  assert.deepEqual(m.penalties[2], [1]);
  assert.throws(() => nextRound(m, { turn: turn - 1 }), /already started/);
  nextRound(m, { turn });
  assert.equal(m.round, 2);
  assert.throws(() => nextRound(m, { turn }), /already started/, 'a second tap on Next round');
  assert.equal(m.round, 2);
  assert.deepEqual(m.penalties[2], [1]);
  whole(m);
});

test('losing puts nobody out unless the host set a limit', () => {
  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 6 }), rng: seeded(4) });
  for (let r = 1; r <= 5; r++) {
    lose(m, 1);
    assert.equal(m.log.at(-1).out, false);
    nextRound(m);
  }
  assert.deepEqual(m.out, []);
  assert.equal(m.penalties[1].length, 5);
  assert.deepEqual(playing(m), [1, 2, 3]);
});

test('a limit by number: out at two cards, and the last one left wins', () => {
  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 52, limit: 'cards', limitCards: 2, atLimit: 'out' }), rng: seeded(4) });
  lose(m, 1);
  nextRound(m);
  lose(m, 1);
  assert.deepEqual(m.log.at(-1).out, true);
  assert.deepEqual(m.out, [{ userId: 1, round: 2, why: 'limit' }]);
  nextRound(m);
  assert.equal(m.hands[1].length, 0, 'gets no more cards');
  assert.equal(m.hands[2].length + m.hands[3].length, 52);
  whole(m);
  lose(m, 3);
  nextRound(m);
  lose(m, 3);
  assert.equal(m.log.at(-1).ends, 'last_player');
  nextRound(m);
  assert.deepEqual(m.result.winnerIds, [2]);
  assert.equal(m.result.reason, 'last_player');
  assert.deepEqual(m.result.standings.map((r) => r.userId), [2, 3, 1], 'whoever went out later is placed higher');
});

test('a limit can end the match instead', () => {
  const m = createMatch({ playerIds: ids(4), config: config({ rounds: 52, limit: 'cards', limitCards: 1, atLimit: 'end' }), rng: seeded(4) });
  lose(m, 4);
  assert.deepEqual([m.log[0].out, m.log[0].ends], [false, 'limit']);
  advance(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.standings.at(-1).userId, 4);
});

test('sets of penalty cards as a limit', () => {
  const held = (id, ...cards) => SETS.find((x) => x.id === id).held(cards);
  assert.equal(held('pair', 'AS', 'KC'), false);
  assert.equal(held('pair', 'AS', 'KC', 'AH'), true);
  assert.equal(held('three', 'AS', 'AC', 'KH'), false);
  assert.equal(held('three', 'AS', 'AC', 'AH'), true);
  assert.equal(held('four', 'AS', 'AC', 'AH'), false);
  assert.equal(held('four', 'AS', 'AC', 'AH', 'AD', '2C'), true);
  assert.equal(held('suit', 'AS', 'KC'), false);
  assert.equal(held('suit', 'AS', 'KS'), true);
  assert.equal(held('every', 'AS', 'KC', 'QD'), false);
  assert.equal(held('every', 'AS', 'KC', 'QD', '2H'), true);
  for (const { id } of SETS) assert.equal(held(id), false, 'nobody starts at the limit');
  assert.equal(reachedLimit(['AS', 'AC'], config({ limit: 'none' })), false);

  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 52, limit: 'set', limitSet: 'pair', atLimit: 'out' }), rng: seeded(4) });
  lose(m, 1); nextRound(m); // Ace of Spades
  lose(m, 2); nextRound(m); // Ace of Clubs
  assert.deepEqual(m.out, []);
  lose(m, 1); // Ace of Diamonds: two Aces
  assert.deepEqual(m.out.map((o) => o.userId), [1]);
});

test('who wins: the fewest penalty cards, then the most rounds won, or a shared win', () => {
  const base = { seats: [1, 2, 3], out: [] };
  const order = (x) => standings({ ...base, ...x }).map((r) => [r.userId, r.rank]);
  assert.deepEqual(order({ penalties: { 1: [1], 2: [], 3: [2, 3] }, won: { 1: 3, 2: 0, 3: 0 } }), [[2, 1], [1, 2], [3, 3]]);
  assert.deepEqual(order({ penalties: { 1: [1], 2: [2], 3: [3] }, won: { 1: 0, 2: 2, 3: 1 } }), [[2, 1], [3, 2], [1, 3]]);
  assert.deepEqual(order({ penalties: { 1: [1], 2: [2], 3: [3, 4] }, won: { 1: 1, 2: 1, 3: 2 } }), [[1, 1], [2, 1], [3, 3]]);
  assert.deepEqual(order({ penalties: { 1: [], 2: [2], 3: [3, 4] }, won: { 1: 1, 2: 1, 3: 2 }, out: [{ userId: 1, why: 'left', round: 2 }] }), [[2, 1], [3, 2], [1, 3]], 'whoever left can’t win');
});

// ---------- the clock

test('out of time: a card that may be played is played', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', 'JH', '3C'], 3: ['9H', '8H', '4C'] });
  play(m, 1, '5H');
  timeUp(m, { rng: () => 1 });
  assert.deepEqual(m.table.at(-1), { userId: 2, card: 'JH' }, 'a random one of the hearts');
  assert.ok(!m.hands[2].includes('JH'));
  timeUp(m, { rng: () => 0 });
  assert.deepEqual(m.table.at(-1), { userId: 3, card: '9H' });
  whole(m);
});

test('how long each step is shown', () => {
  const pace = { dealMs: 1, outMs: 2, cutMs: 3, resultMs: 4 };
  const m = createMatch({ playerIds: ids(3), config: config(), rng: seeded(1) });
  assert.equal(stepMs(m, pace), 1);
  begin(m);
  assert.equal(stepMs(m, pace), null);
  const cut = midway({ 1: ['5H', '2C'], 2: ['3C'], 3: ['4C'] });
  play(cut, 1, '5H');
  play(cut, 2, '3C');
  assert.equal(stepMs(cut, pace), 3);
  lose(m, 1);
  assert.equal(stepMs(m, pace), 4);
});

// ---------- leaving

test('someone leaves in the middle of a round: their cards go out and the others play on', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['9H', '4C'], 4: ['8H', '5C'] });
  play(m, 1, '5H');
  removePlayer(m, 2); // it was their turn
  assert.equal(m.turnId, 3);
  whole(m);
  play(m, 3, '9H');
  play(m, 4, '8H');
  next(m);
  assert.equal(m.turnId, 3);
  assert.equal(m.event.userId, 2);
  play(m, 3, '4C');
  play(m, 4, '5C');
  play(m, 1, '2C');
  next(m);
  assert.equal(m.phase, 'result');
  assert.equal(m.log[0].loserId, 4, 'the highest of the last three, not the one who left long before');
  whole(m);
});

test('the last but one leaves: they lose the round, not the player who stayed', () => {
  const m = midway({ 1: [], 2: ['QH', '3C'], 3: ['9H', '4C'] }, { leader: 2 });
  m.safe = [1];
  removePlayer(m, 2);
  assert.equal(m.phase, 'result');
  assert.equal(m.log[0].loserId, 2);
  assert.equal(m.log[0].winnerId, 1);
  assert.deepEqual(m.penalties[3], []);
  assert.equal(m.log[0].ends, null, 'two are left, so it goes on');
});

test('leaving while the cards are being cleared, and with the pile on its way to them', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['AS', '4C'] });
  play(m, 1, '5H');
  play(m, 2, 'QH');
  play(m, 3, 'AS');
  removePlayer(m, 2); // had to take the pile
  whole(m);
  next(m);
  assert.equal(m.phase, 'play');
  assert.deepEqual(m.hands[2], []);
  assert.equal(m.turnId, 3, 'the next one leads');
  whole(m);
});

test('the leader leaves before leading, and the owner of the Ace of Spades leaves during the deal', () => {
  const m = midway({ 1: ['5H', '2C'], 2: ['QH', '3C'], 3: ['9H', '4C'] });
  removePlayer(m, 1);
  assert.equal(m.turnId, 2);
  assert.equal(m.phase, 'play');

  const d = createMatch({ playerIds: ids(4), config: config(), rng: seeded(9) });
  const owner = d.seats.find((id) => d.hands[id].includes('AS'));
  removePlayer(d, owner);
  begin(d);
  assert.equal(suitOf(d.table[0].card), 'S');
  assert.notEqual(d.table[0].userId, owner);
  whole(d);
});

test('only one player left: they win at once', () => {
  const m = createMatch({ playerIds: ids(3), config: config(), rng: seeded(9) });
  begin(m);
  removePlayer(m, 1);
  removePlayer(m, 3);
  assert.equal(m.phase, 'done');
  assert.deepEqual(m.result.winnerIds, [2]);
  assert.equal(m.result.reason, 'last_player');
});

test('the host stops the match: only finished rounds count', () => {
  const m = createMatch({ playerIds: ids(3), config: config({ rounds: 10 }), rng: seeded(9) });
  lose(m, 2);
  nextRound(m);
  begin(m);
  endMatch(m);
  assert.equal(m.phase, 'done');
  assert.equal(m.result.reason, 'host');
  assert.equal(m.result.rounds, 1);
  assert.deepEqual(m.penalties[2], [1]);
  assert.equal(m.result.standings.at(-1).userId, 2);
});

// ---------- what a player may see

test('a player sees their own cards, and of the others only how many they have', () => {
  const m = createMatch({ playerIds: ids(5), config: config(), rng: seeded(11) });
  const secret = (view, me) => {
    const text = JSON.stringify(view);
    const known = new Set([...m.hands[me] ?? [], ...table(m)]);
    return DECK.filter((c) => !known.has(c) && text.includes(`"${c}"`));
  };
  for (const id of m.seats) assert.deepEqual(secret(viewMatch(m, id), id), [], 'while the cards are dealt');
  begin(m);
  for (let i = 0; i < 40 && m.phase !== 'result'; i++) {
    for (const id of m.seats) {
      const view = viewMatch(m, id);
      assert.deepEqual(secret(view, id), []);
      assert.deepEqual(view.hand, m.hands[id]);
      assert.equal(view.counts[id], m.hands[id].length);
    }
    assert.equal(viewMatch(m, 99).hand, null, 'a stranger has no hand');
    if (m.phase === 'sweep') advance(m); else timeUp(m, { rng: seeded(i + 1) });
  }
});

// ---------- the host's rules

test('the rules a host sends are checked', () => {
  assert.deepEqual(sanitizeConfig({}).config, defaultConfig());
  assert.deepEqual(sanitizeConfig(null).errors, []);
  const good = sanitizeConfig({ maxPlayers: '8', rounds: 12, turnSeconds: 30, limit: 'set', limitSet: 'every', atLimit: 'end', limitCards: 5, hands: { 1: ['AS'] }, deck: ['AS'] });
  assert.deepEqual(good, { config: { maxPlayers: 8, rounds: 12, turnSeconds: 30, limit: 'set', limitSet: 'every', atLimit: 'end', limitCards: 5 }, errors: [] });
  for (const bad of [{ maxPlayers: 9 }, { maxPlayers: 1 }, { rounds: 0 }, { rounds: 53 }, { turnSeconds: 5 }, { limit: 'maybe' }, { limitSet: 'five' }, { atLimit: 'kick' }, { limitCards: 0 }, { rounds: 'x' }]) {
    assert.equal(sanitizeConfig(bad).errors.length, 1, JSON.stringify(bad));
  }
});

// ---------- whole matches

test('thousands of random rounds with 2 to 8 players: no card is lost or doubled, and every round ends', () => {
  const rounds = 8;
  for (let n = 2; n <= 8; n++) {
    for (let game = 0; game < 45; game++) {
      const rng = seeded(n * 1000 + game);
      const extra = [{}, { limit: 'cards', limitCards: 2 }, { limit: 'set', limitSet: 'pair' }, { limit: 'cards', limitCards: 3, atLimit: 'end' }][game % 4];
      const m = createMatch({ playerIds: ids(n), config: config({ rounds, ...extra }), rng });
      let steps = 0;
      let turn = -1;
      let cut = null; // the pile of the turn that has just been cut
      while (m.phase !== 'done') {
        assert.ok(steps++ < 20000, 'it never ends');
        whole(m);
        if (m.phase === 'sweep') cut = m.last.kind === 'cut' ? table(m) : null;
        else if (m.phase !== 'play') cut = null;
        else if (m.table.length === 1 && cut) {
          const [{ userId, card }] = m.table;
          if (cut.includes(card)) assert.deepEqual([card, m.hands[userId].filter((x) => !cut.includes(x))], [cut.at(-1), []], 'a card came straight back');
          cut = null;
        }
        if (m.phase === 'deal') begin(m);
        else if (m.phase === 'play') {
          assert.ok(m.turn > turn, 'every turn has a number of its own');
          assert.ok(m.hands[m.turnId].length, 'whoever has the turn has cards');
          assert.ok(!m.safe.includes(m.turnId) && playing(m).includes(m.turnId));
          assert.ok(!m.table.some((x) => x.userId === m.turnId), 'one card each');
          if (rng(400) === 0 && playing(m).length > 2) removePlayer(m, m.seats[rng(n)]);
          else {
            turn = m.turn;
            timeUp(m, { rng });
          }
        } else {
          if (m.phase === 'result') {
            const { loserId, winnerId, order, round } = m.log.at(-1);
            assert.equal(m.penalties[loserId].at(-1), round);
            assert.equal(Object.values(m.penalties).flat().length, m.log.length, 'one penalty card a round');
            assert.ok(!order.includes(loserId) && (winnerId === null || winnerId === order[0]));
          }
          advance(m, { rng });
        }
      }
      const { standings: rows, winnerIds } = m.result;
      assert.ok(winnerIds.length >= 1);
      assert.equal(rows.length, n);
      assert.equal(rows.reduce((s, r) => s + r.penalties, 0), m.log.length);
      const counted = tally(m);
      assert.equal(counted.filter((p) => p.rank === 1).length, winnerIds.length);
      assert.equal(counted.reduce((s, p) => s + p.stats.lost, 0), m.log.length);
      for (const p of counted) assert.equal(p.stats.clean, p.score ? 0 : 1);
      JSON.parse(JSON.stringify(m));
    }
  }
});
