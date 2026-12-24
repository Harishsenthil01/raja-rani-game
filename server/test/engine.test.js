import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultConfig, sanitizeConfig, buildDeck } from '../src/game/config.js';
import { dealRound, applyGuess, applyTimeout, candidates, forcedCandidate, roundResults, viewRound, GameError } from '../src/game/engine.js';

const players = [1, 2, 3, 4, 5];

function seeded(seed = 42) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function setup(rule = 'swap', extra = {}) {
  const config = { ...defaultConfig(), wrongGuessRule: rule, ...extra };
  const round = dealRound({ number: 1, playerIds: players, config, rng: seeded() });
  round.phase = 'seeking';
  return { config, round };
}

const holder = (round, idx) => round.seats.find((u) => round.hands[u] === idx);
const notHolder = (round, idx) => candidates(round).find((u) => round.hands[u] !== idx);

function checkInvariant(round) {
  // Every card dealt exactly once; revealed players hold exactly deck[0..step].
  assert.deepEqual(Object.values(round.hands).sort(), [0, 1, 2, 3, 4]);
  if (round.phase !== 'done') {
    const rev = Object.entries(round.revealed).map(([u, i]) => { assert.equal(round.hands[u], i); return i; }).sort();
    assert.deepEqual(rev, [...Array(round.step + 1).keys()]);
    assert.equal(round.hands[round.seekerId], round.step);
  }
}

test('deal gives every player one card and reveals Raja', () => {
  const { round } = setup();
  checkInvariant(round);
  assert.equal(round.hands[round.seekerId], 0);
  assert.deepEqual(Object.keys(round.revealed).map(Number), [round.seekerId]);
});

test('correct chain plays through to the Thief', () => {
  const { round, config } = setup();
  while (round.phase === 'seeking') {
    applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
    checkInvariant(round);
  }
  assert.equal(round.phase, 'done');
  const totals = roundResults(round).map((r) => r.earned);
  assert.deepEqual(totals, [1000, 500, 300, 100, 0]);
});

test('swap rule: accused takes the seeker card and becomes seeker', () => {
  const { round, config } = setup('swap', { maxMissesPerTurn: 0 });
  const raja = round.seekerId;
  const wrong = notHolder(round, 1);
  const wrongCard = round.hands[wrong];
  const [ev] = applyGuess(round, { seekerId: raja, accusedId: wrong, config });
  assert.equal(ev.kind, 'wrong');
  assert.equal(round.hands[wrong], 0);
  assert.equal(round.hands[raja], wrongCard);
  assert.equal(round.seekerId, wrong);
  assert.ok(!(raja in round.revealed));
  checkInvariant(round);
});

test('reshuffle rule keeps the seeker and the invariant', () => {
  const { round, config } = setup('reshuffle', { maxMissesPerTurn: 0 });
  const raja = round.seekerId;
  applyGuess(round, { seekerId: raja, accusedId: notHolder(round, 1), config, rng: seeded(7) });
  assert.equal(round.seekerId, raja);
  checkInvariant(round);
});

test('penalty rule charges the seeker and clears the accused', () => {
  const { round, config } = setup('penalty', { penaltyAmount: 150, maxMissesPerTurn: 0 });
  const raja = round.seekerId;
  const wrong = notHolder(round, 1);
  applyGuess(round, { seekerId: raja, accusedId: wrong, config });
  assert.equal(round.penalties[raja], 150);
  assert.ok(!candidates(round).includes(wrong));
  // Burn the remaining wrong options; the last one left is forced.
  while (!forcedCandidate(round)) applyGuess(round, { seekerId: raja, accusedId: notHolder(round, 1), config });
  assert.equal(round.hands[forcedCandidate(round)], 1);
  const before = round.penalties[raja];
  while (round.phase === 'seeking') {
    applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
  }
  const raj = roundResults(round).find((r) => r.userId === raja);
  assert.equal(raj.earned, 1000 - before);
});

test('max misses reveals the target and moves on', () => {
  const { round, config } = setup('swap', { maxMissesPerTurn: 2 });
  applyGuess(round, { seekerId: round.seekerId, accusedId: notHolder(round, 1), config });
  const evs = applyGuess(round, { seekerId: round.seekerId, accusedId: notHolder(round, 1), config });
  assert.equal(evs.at(-1).kind, 'giveup');
  assert.equal(round.step, 1);
  checkInvariant(round);
});

test('max misses: the seeker scores 0 this round', () => {
  const { round, config } = setup('penalty', { maxMissesPerTurn: 1 });
  const raja = round.seekerId;
  applyGuess(round, { seekerId: raja, accusedId: notHolder(round, 1), config });
  while (round.phase === 'seeking') applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
  const r = roundResults(round).find((x) => x.userId === raja);
  assert.equal(r.forfeit, true);
  assert.equal(r.earned, 0);
});

test('max misses with swapping: whoever guessed wrong last scores 0, not the player they wrongly accused', () => {
  const { round, config } = setup('swap', { maxMissesPerTurn: 3 });
  let guesser, accused;
  for (let i = 0; i < 3; i++) {
    guesser = round.seekerId;
    accused = notHolder(round, 1);
    applyGuess(round, { seekerId: guesser, accusedId: accused, config });
  }
  assert.equal(round.log.at(-1).kind, 'giveup');
  assert.equal(round.log.at(-1).seekerId, guesser);
  assert.deepEqual(Object.keys(round.forfeits).map(Number), [guesser]);
  checkInvariant(round);
  while (round.phase === 'seeking') applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
  const results = roundResults(round);
  const of = (id) => results.find((r) => r.userId === id);
  assert.equal(of(guesser).earned, 0);
  assert.equal(of(guesser).missedOut, true, 'the result says it was the misses, not the time');
  assert.equal(of(accused).forfeit, false);
  assert.equal(of(accused).earned, 1000, 'the wrongly accused holds the Raja now and is paid for it');
});

test('a second tap for the same turn is refused, in every rule', () => {
  for (const rule of ['swap', 'reshuffle', 'penalty']) {
    const { round, config } = setup(rule, { maxMissesPerTurn: 0 });
    const { turn } = viewRound(round, round.seekerId);
    applyGuess(round, { seekerId: round.seekerId, accusedId: notHolder(round, 1), config, turn });
    const before = JSON.stringify(round);
    assert.throws(() => applyGuess(round, { seekerId: round.seekerId, accusedId: candidates(round)[0], config, turn }), GameError, rule);
    assert.equal(JSON.stringify(round), before, 'and changes nothing');
    assert.equal(viewRound(round, round.seekerId).turn, turn + 1);
    applyGuess(round, { seekerId: round.seekerId, accusedId: candidates(round)[0], config }); // an older app sends no turn
  }
});

test('timeout: seeker scores 0, the hunted card is revealed and takes the turn', () => {
  const { round, config } = setup('swap');
  const raja = round.seekerId;
  const rani = holder(round, 1);
  const evs = applyTimeout(round);
  assert.equal(evs[0].kind, 'timeout');
  assert.equal(evs[0].accusedId, rani);
  assert.equal(round.revealed[rani], 1);
  assert.equal(round.seekerId, rani);
  assert.equal(round.step, 1);
  checkInvariant(round);
  assert.equal(viewRound(round, rani).forfeits[raja], true);
  while (round.phase === 'seeking') applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
  const results = roundResults(round);
  assert.equal(results.find((x) => x.userId === raja).earned, 0, 'the Raja who timed out gets nothing');
  assert.equal(results.find((x) => x.userId === rani).earned, 500, 'everyone else is paid as usual');
  assert.equal(results.find((x) => x.userId === raja).missedOut, false);
});

test('random games always terminate with a valid result (all rules)', () => {
  for (const rule of ['swap', 'reshuffle', 'penalty']) {
    for (let g = 0; g < 300; g++) {
      const rng = seeded(g + 1);
      const config = { ...defaultConfig(), wrongGuessRule: rule, maxMissesPerTurn: g % 4 };
      const round = dealRound({ number: 1, playerIds: players, config, rng });
      round.phase = 'seeking';
      let guard = 0;
      while (round.phase === 'seeking') {
        const c = candidates(round);
        applyGuess(round, { seekerId: round.seekerId, accusedId: c[Math.floor(rng() * c.length)], config, rng });
        checkInvariant(round);
        assert.ok(++guard < 500, `${rule} game ${g} did not end`);
      }
      assert.equal(roundResults(round).length, 5);
    }
  }
});

test('guards: wrong turn, bad target, wrong phase', () => {
  const { round, config } = setup();
  const other = candidates(round)[0];
  assert.throws(() => applyGuess(round, { seekerId: other, accusedId: round.seekerId, config }), GameError);
  assert.throws(() => applyGuess(round, { seekerId: round.seekerId, accusedId: round.seekerId, config }), GameError);
  round.phase = 'reveal';
  assert.throws(() => applyGuess(round, { seekerId: round.seekerId, accusedId: other, config }), GameError);
});

test('views never leak hidden cards', () => {
  const { round } = setup();
  const viewer = candidates(round)[0];
  const v = viewRound(round, viewer);
  assert.equal(v.myRole, round.hands[viewer]);
  assert.deepEqual(Object.keys(v.revealed).map(Number), [round.seekerId]);
  assert.equal(JSON.stringify(v).includes('"hands"'), false);
  assert.deepEqual(v.candidates, []);
  assert.equal(viewRound(round, round.seekerId).candidates.length, 4);
  assert.equal(viewRound(round, 999).myRole, null);
});

test('deck fits player count and always ends with the lowest role', () => {
  const config = defaultConfig();
  assert.deepEqual(buildDeck(config, 4).map((r) => r.name), ['Raja', 'Rani', 'Mandri', 'Thief']);
  assert.deepEqual(buildDeck(config, 3).map((r) => r.name), ['Raja', 'Rani', 'Thief']);
  assert.throws(() => buildDeck(config, 6));
  assert.throws(() => buildDeck(config, 2));
});

test('sanitizeConfig clamps values and reports bad roles', () => {
  const { config, errors } = sanitizeConfig({ rounds: 99, turnSeconds: 3, wrongGuessRule: 'nope', roles: [{ name: 'A' }, { name: 'a' }] });
  assert.equal(config.rounds, 20);
  assert.equal(config.turnSeconds, 10);
  assert.equal(config.wrongGuessRule, 'swap');
  assert.ok(errors.some((e) => e.includes('unique')));
  assert.ok(errors.some((e) => e.includes('at least')));
  assert.deepEqual(sanitizeConfig(defaultConfig()).errors, []);
});
