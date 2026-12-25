import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultConfig, sanitizeConfig, buildDeck } from '../src/game/config.js';
import { dealRound, applyGuess, applyTimeout, candidates, isSecret, removePlayer, roundResults, targetOf, viewRound, GameError } from '../src/game/engine.js';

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
  // Every card dealt exactly once; whoever is revealed holds that card, and nothing beyond the seeker's is shown.
  assert.deepEqual(Object.values(round.hands).sort(), [0, 1, 2, 3, 4]);
  if (round.phase !== 'done') {
    const rev = Object.entries(round.revealed).map(([u, i]) => { assert.equal(round.hands[u], i); return i; }).sort();
    assert.ok(rev.every((i) => i <= round.step), 'a card nobody has found yet is shown');
    assert.ok(rev.includes(round.step) || isSecret(round));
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
  // Burn the remaining wrong options. The last one left still has to be picked: nobody does that for the Raja.
  while (candidates(round).length > 1) applyGuess(round, { seekerId: raja, accusedId: candidates(round).find((id) => round.hands[id] !== 1), config });
  assert.equal(round.hands[candidates(round)[0]], 1);
  assert.equal(round.step, 0);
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

test('out of time: ₹0, nobody is picked or revealed, and the next in line gets the turn in secret', () => {
  const { round, config } = setup('swap');
  const [raja, rani, mandri, police, thief] = [0, 1, 2, 3, 4].map((i) => holder(round, i));
  applyGuess(round, { seekerId: raja, accusedId: rani, config });

  // The Rani lets the clock run out instead of finding the Mandri.
  const [ev] = applyTimeout(round);
  assert.equal(ev.kind, 'late');
  assert.equal(ev.seekerId, rani);
  assert.ok(!('accusedId' in ev), 'nobody was accused');
  assert.ok(!JSON.stringify([ev, round.revealed]).includes(`"${mandri}"`), 'the Mandri isn’t named anywhere');
  assert.deepEqual(round.revealed, { [raja]: 0, [rani]: 1 });
  assert.equal(round.seekerId, mandri);
  assert.ok(isSecret(round));

  // The others learn that the Mandri has the turn, not who it is. The Mandri does.
  for (const id of [raja, rani, police, thief, 'watching']) {
    const view = viewRound(round, id);
    assert.equal(view.seekerId, null);
    assert.equal(view.secret, true);
    assert.deepEqual(view.candidates, []);
    assert.deepEqual([view.step, view.targetRole], [2, 3]);
    assert.ok(!Object.keys(view.revealed).includes(String(mandri)));
    assert.equal(view.forfeits[rani], true);
  }
  const own = viewRound(round, mandri);
  assert.equal(own.seekerId, mandri);
  assert.deepEqual(new Set(own.candidates), new Set([police, thief]));

  // The Mandri runs out of time as well: nobody but them is told whose zero that was.
  applyTimeout(round);
  assert.equal(viewRound(round, rani).log.at(-1).seekerId, null);
  assert.equal(viewRound(round, mandri).log.at(-1).seekerId, mandri);
  assert.deepEqual(Object.keys(viewRound(round, rani).forfeits), [String(rani)]);
  assert.deepEqual(Object.keys(viewRound(round, mandri).forfeits).sort(), [rani, mandri].map(String).sort());
  assert.equal(round.seekerId, police);
  assert.deepEqual(new Set(viewRound(round, police).candidates), new Set([mandri, thief]), 'the Mandri could still be anybody');

  // The Police gives themselves away with their own move, and catches the Thief.
  applyGuess(round, { seekerId: police, accusedId: thief, config });
  assert.equal(round.phase, 'done');
  const earned = Object.fromEntries(roundResults(round).map((r) => [r.userId, r.earned]));
  assert.deepEqual(earned, { [raja]: 1000, [rani]: 0, [mandri]: 0, [police]: 100, [thief]: 0 });
  assert.equal(viewRound(round, rani).log.find((e) => e.secret).seekerId, mandri, 'after the round nothing is secret any more');
});

test('out of time as the Raja, the Rani, the Mandri and the Police: always ₹0 and never a benefit', () => {
  for (const rule of ['swap', 'reshuffle', 'penalty']) {
    for (let late = 0; late < 4; late++) {
      const { round, config } = setup(rule);
      while (round.step < late) applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
      const who = round.seekerId;
      const before = { ...round.revealed };
      applyTimeout(round);
      assert.deepEqual(round.revealed, before, `${rule}: a timeout of role ${late} reveals nobody`);
      assert.equal(round.phase, late === 3 ? 'done' : 'seeking');
      while (round.phase === 'seeking') applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, targetOf(round)), config });
      assert.equal(roundResults(round).find((r) => r.userId === who).earned, 0);
      assert.equal(roundResults(round).filter((r) => r.earned > 0).length, late === 0 ? 3 : 3);
    }
  }
});

test('a wrong guess after a timeout: the swap works with the card that was passed over', () => {
  const { round, config } = setup('swap', { maxMissesPerTurn: 0 });
  const [raja, rani, mandri] = [0, 1, 2].map((i) => holder(round, i));
  applyTimeout(round); // the Raja: now the Rani has the turn in secret
  applyGuess(round, { seekerId: rani, accusedId: holder(round, 3), config }); // wrong: the Police becomes the Rani
  assert.equal(round.hands[rani], 3);
  assert.ok(!(rani in round.revealed));
  assert.equal(round.step, 1);
  applyGuess(round, { seekerId: round.seekerId, accusedId: mandri, config });
  assert.equal(round.seekerId, mandri);
  assert.equal(roundResults(round).find((r) => r.userId === raja).earned, 0);
});

test('a player who is out takes their card along, and the round goes on for the others', () => {
  // Each of the five in turn, before the first move and in the middle of the round.
  for (const steps of [0, 1, 2, 3]) {
    for (let role = 0; role < 5; role++) {
      const { round, config } = setup('swap');
      while (round.step < steps) applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, round.step + 1), config });
      const gone = holder(round, role);
      const { seekerId, turn } = round;
      const wanted = targetOf(round);
      const changed = removePlayer(round, gone, 'away');
      assert.equal(changed, seekerId === gone || wanted === role, `role ${role} at step ${steps}`);
      assert.equal(round.turn, turn + (changed ? 1 : 0), 'a tap for the old turn doesn’t count for the new one');
      assert.ok(!round.seats.includes(gone) && !(gone in round.hands) && !(gone in round.revealed));
      if (seekerId === gone && round.phase === 'seeking') assert.ok(isSecret(round), 'the next one isn’t given away');
      let guard = 0;
      while (round.phase === 'seeking') {
        assert.notEqual(targetOf(round), role);
        assert.ok(!candidates(round).includes(gone));
        applyGuess(round, { seekerId: round.seekerId, accusedId: holder(round, targetOf(round)), config });
        assert.ok(++guard < 9);
      }
      assert.equal(roundResults(round).length, 4);
      assert.equal(removePlayer(round, gone), false, 'only once');
    }
  }
});

test('the first card leaves while the cards are being looked at: the next role announces itself', () => {
  const { round } = setup('swap');
  round.phase = 'reveal';
  const rani = holder(round, 1);
  removePlayer(round, round.seekerId);
  assert.deepEqual([round.phase, round.seekerId, round.revealed], ['reveal', rani, { [rani]: 1 }]);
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
        if (rng() < 0.12) applyTimeout(round); // sometimes nobody picks anybody
        else applyGuess(round, { seekerId: round.seekerId, accusedId: c[Math.floor(rng() * c.length)], config, rng });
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
