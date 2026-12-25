// Ace in Cards without a server, card by card: whole matches on one phone that is passed around, and against the
// computer, played by the app's own code (mobile/src/games/ace/local and computer). The same independent referee as in
// ace-rounds.test.js works out every turn by itself. ROUND_LOG_ACE_PHONE=<file> writes everything down for the report.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';
import { AceReferee, costs, mayPlay, told } from './referee-ace.js';

const opts = { skip: missing };
const ME = 1; // the person, in a match against computers
const owner = { id: 7, name: 'Anbu' };
const log = [];
let dir, repo, local, solo, standard;

before(async () => {
  if (missing) return;
  dir = fs.mkdtempSync(join(tmpdir(), 'phone-ace-rounds-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  repo = await import(app('db/repo.js'));
  local = await import(app('games/ace/local/match.js'));
  ({ solo } = await import(app('games/ace/computer/match.js')));
  Object.assign(solo.times, { factor: 0.0002, wait: () => 0 });
  standard = { ...local.localGame.defaultConfig, turnSeconds: 0 };
  const { penaltyFor } = await import(app('games/ace/local/penalty.js'));
  for (let round = 1; round <= 52; round++) assert.equal(penaltyFor(round), costs(round), `the penalty card of round ${round}`);
  // Time runs four thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 4000, ...rest);
});
after(() => {
  if (process.env.ROUND_LOG_ACE_PHONE) fs.writeFileSync(process.env.ROUND_LOG_ACE_PHONE, JSON.stringify(log));
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});
const breath = () => new Promise((r) => { setImmediate(r); });
const any = (list) => list[Math.floor(Math.random() * list.length)];

/** Goes through the whole match with the referee, and writes down what the reports need. */
function judge({ seats, rules, hands, seen, me, where, level, started, more }) {
  const referee = new AceReferee({ seats, rules, hands: (round) => hands.get(round) });
  referee.follow(seen);
  for (const m of seen) referee.saw(me(m), [m]);
  const at = (id) => (id === null ? null : seats.indexOf(id) + 1);
  log.push({
    game: 'ace', where, level, players: seats.length, rules: Object.fromEntries(Object.entries(rules).filter(([k, v]) => k !== 'maxPlayers' && standard[k] !== v)), ms: Date.now() - started, rounds: referee.log.length, laps: referee.lines.length,
    cards: referee.lines.reduce((x, l) => x + l.cards.length, 0), cuts: referee.lines.filter((l) => l.kind === 'cut').length, moments: seen.length, reason: referee.result.reason, winners: referee.result.winnerIds.map(at), ...more,
    log: referee.log.map((x) => ({ round: x.round, penalty: costs(x.round), winner: at(x.winnerId), loser: at(x.loserId), laps: x.laps, out: x.out, ends: x.ends })),
    lines: referee.lines.filter((l) => l.round === 1).map((l) => ({ lap: l.lap, cards: l.cards.map(([id, card]) => [at(id), card]), kind: l.kind, cut: at(l.cutId), high: at(l.highId) })),
  });
  return referee;
}

/* ---------- one phone, passed around */

async function pass(n, { misses = 0, breaks = 0, ...change } = {}) {
  const rules = { ...standard, ...change };
  const people = await Promise.all(Array.from({ length: n }, (_, i) => repo.addPlayer(`Ace ${n} ${i}`)));
  const started = Date.now();
  await local.startMatch({ players: people, rules });
  const seats = people.map((p) => p.id);
  const hands = new Map();
  await local.openTable();
  const seen = [];
  let table = null;
  const look = () => {
    if (local.currentTable() === table || !local.currentTable()) return;
    table = local.currentTable();
    const t = told(table);
    t.waiting = Boolean(table.waiting);
    t.me = table.me;
    seen.push(t);
  };
  const keepHands = async () => { await local.settled(); const { match } = (await repo.activeMatch('ace')).state; if (match.phase === 'deal') hands.set(match.round, structuredClone(match.hands)); };
  look();
  await keepHands();
  let missed = null;
  let clock = 0;
  let pauses = 0;
  let tries = 0;
  for (let i = 0; table.status !== 'finished'; i++) {
    assert.ok(i < 400_000, 'the match goes on');
    const { match } = table;
    if (match.phase === 'deal' && !hands.has(match.round)) await keepHands();
    if (match.phase === 'play' && breaks && Math.random() < breaks) {
      // The app is closed in the middle of the match and opened again.
      pauses++;
      const before = seen.at(-1);
      await local.settled();
      local.closeTable();
      assert.equal(local.currentTable(), null);
      await local.openTable();
      look();
      const now = seen.at(-1);
      assert.deepEqual([now.turn, now.lap, now.table, now.counts, now.waiting, now.hand], [before.turn, before.lap, before.table, before.counts, true, null], 'everything is as it was, and the cards are hidden');
    }
    if (table.waiting) {
      // No card is open until its owner has the phone, and nothing can be played before.
      assert.deepEqual([table.match.hand, table.match.pile], [null, []]);
      assert.equal(table.me, table.match.turnId, 'the phone goes to whoever’s turn it is');
      assert.throws(() => local.playOut({ card: 'AS', turn: table.match.turn }), /Take the phone/);
      local.takePhone();
      look();
    }
    if (table.match.phase === 'play' && !table.waiting) {
      const { hand, pile, table: played, turn } = table.match;
      if (misses && missed !== turn && Math.random() < misses) {
        missed = turn;
        clock++;
        while (local.currentTable().match.turn === turn && local.currentTable().match.phase === 'play') await breath();
        look();
        continue;
      }
      if (missed === turn) { await breath(); look(); continue; }
      const can = mayPlay(hand, played, pile);
      const cannot = hand.filter((x) => !can.includes(x));
      if (cannot.length) { tries++; assert.throws(() => local.playOut({ card: any(cannot), turn }), /still have a|just taken that card/); }
      if (played.length) { tries++; assert.throws(() => local.playOut({ card: played[0].card, turn }), /don’t have that card/); }
      const card = any(can);
      local.playOut({ card, turn });
      look();
      tries++;
      assert.throws(() => local.playOut({ card, turn }), /Take the phone|Wait for the next turn|don’t have that card|already over/, 'a second tap does nothing');
    } else {
      await breath();
      look();
    }
  }
  const referee = judge({ seats, rules: { ...rules, maxPlayers: undefined }, hands, seen, me: (m) => m.me, where: 'one phone', started, more: { clock, pauses, refused: tries } });
  await local.settled();
  assert.equal(await repo.activeMatch('ace'), null, 'a finished match isn’t kept');
  local.closeTable();
  return { referee, clock, pauses };
}

for (const n of [2, 3, 4, 5, 6, 7, 8]) test(`one phone: ${n} players, four rounds`, opts, async () => { assert.equal((await pass(n)).referee.result.reason, 'rounds'); });
test('one phone: 52 rounds', opts, async () => { assert.equal((await pass(2, { rounds: 52 })).referee.log.length, 52); });
test('one phone: with a clock that runs out now and then', opts, async () => { assert.ok((await pass(4, { turnSeconds: 10, rounds: 2, misses: 0.15 })).clock > 0); });
test('one phone: the app is closed and opened again in the middle, many times', opts, async () => { assert.ok((await pass(3, { rounds: 3, breaks: 0.15 })).pauses > 0); });
for (const [what, rules] of [
  ['two penalty cards put a player out', { rounds: 40, limit: 'cards', limitCards: 2 }],
  ['two of the same suit put a player out', { rounds: 40, limit: 'set', limitSet: 'suit' }],
  ['three penalty cards end the match', { rounds: 40, limit: 'cards', limitCards: 3, atLimit: 'end' }],
]) test(`one phone: ${what}`, opts, async () => { assert.equal((await pass(4, rules)).referee.result.reason, rules.atLimit ? 'limit' : 'last_player'); });

/* ---------- against the computer */

async function against(count, level, { breaks = 0, skips = false, ...change } = {}) {
  const rules = { ...standard, ...change };
  const started = Date.now();
  const seen = [];
  const hands = new Map();
  const { table, adapter, go, play } = solo.game;
  const wrong = [];
  let truth = null;
  solo.game.table = (x) => {
    const t = table(x);
    truth = x.match;
    if (x.match.phase === 'deal' && !hands.has(x.match.round)) hands.set(x.match.round, structuredClone(x.match.hands));
    seen.push(told(t));
    return t;
  };
  // "Skip to the result" plays the rest at once. The screen only shows the end of it, the referee wants every step.
  const step = (what) => (m, ...x) => { what(m, ...x); if (skips) seen.push(told({ match: solo.game.view(m, ME), status: 'playing' })); };
  Object.assign(solo.game, { go: step(go), play: step(play) });
  // What a computer gets to see when it decides: its own hand and what lies open, like a person. And what it may do with it.
  const { choose } = adapter;
  const decided = [];
  adapter.choose = (x) => {
    const { view, me, legal } = x;
    const hand = truth.hands[me];
    if ([...view.hand].sort().join() !== [...hand].sort().join()) wrong.push(`computer ${me} sees another hand than its own`);
    const secret = Object.entries(truth.hands).filter(([id]) => Number(id) !== me).flatMap(([, cards]) => cards);
    const text = JSON.stringify(view);
    const shown = new Set(view.log.flatMap((l) => l.left));
    for (const card of secret) if (text.includes(`"${card}"`) && !shown.has(card)) wrong.push(`computer ${me} is told that somebody has ${card}`);
    const may = mayPlay(hand, view.table, view.pile);
    if ([...legal].sort().join() !== [...may].sort().join()) wrong.push(`computer ${me} thinks it may play ${legal}, not ${may}`);
    const card = choose.call(adapter, x);
    if (!hand.includes(card)) wrong.push(`computer ${me} plays ${card} without having it`);
    decided.push({ round: view.round, lap: view.lap, me, card });
    return card;
  };
  let pauses = 0;
  let skipped = 0;
  let mine = 0;
  try {
    await solo.start({ owner, count, level, rules });
    await solo.open({ owner: owner.id });
    for (let i = 0, turn = 0; solo.currentTable().status !== 'finished'; i++) {
      assert.ok(i < 400_000, 'the match goes on');
      const { match } = solo.currentTable();
      if (breaks && match.phase === 'play' && Math.random() < breaks) {
        pauses++;
        await solo.settled();
        solo.close();
        await solo.open({ owner: owner.id });
        const now = solo.currentTable();
        assert.deepEqual([now.match.turn, now.match.counts, now.match.hand, now.match.table], [match.turn, match.counts, match.hand, match.table], 'everything is as it was');
        if (now.paused) solo.resume?.();
      }
      if (skips && solo.currentTable().watching && match.phase === 'play') {
        skipped++;
        solo.skip();
        assert.ok(['result', 'done'].includes(solo.currentTable().match.phase) || solo.currentTable().match.turnId === ME, 'on to the result, or until it is my turn again');
      } else if (match.phase === 'play' && match.turnId === ME && match.turn !== turn) {
        ({ turn } = match);
        mine++;
        const can = mayPlay(match.hand, match.table, match.pile);
        const cannot = match.hand.filter((x) => !can.includes(x));
        if (cannot.length) assert.throws(() => solo.play({ card: any(cannot), turn }), /still have a|just taken that card/);
        solo.play({ card: any(can), turn });
      }
      await breath();
    }
  } finally {
    Object.assign(solo.game, { table, go, play });
    adapter.choose = choose;
  }
  assert.deepEqual([...new Set(wrong)], []);
  const seats = Object.keys(truth.hands).map(Number);
  const referee = judge({ seats: truth.seats, rules, hands, seen, me: () => ME, where: 'against the computer', level, started, more: { decided: decided.length, mine, pauses } });
  // What a computer decided is what was played, and no card came straight back after a cut.
  const played = new Set(referee.lines.flatMap((l) => l.cards.map(([id, card]) => `${l.round} ${l.lap} ${id} ${card}`)));
  for (const d of decided) assert.ok(played.has(`${d.round} ${d.lap} ${d.me} ${d.card}`), `computer ${d.me} decided ${d.card} in round ${d.round}, lap ${d.lap}`);
  for (const [i, l] of referee.lines.entries()) {
    const next = referee.lines[i + 1];
    if (l.kind !== 'cut' || next?.round !== l.round) continue;
    const [id, card] = next.cards[0];
    const before = l.cards.map(([, x]) => x);
    if (before.includes(card)) assert.equal(card, before.at(-1), `${id} leads ${card} straight after it was cut`);
  }
  assert.equal(seats.length, count + 1);
  await solo.settled();
  assert.equal(await repo.activeSolo(owner.id, 'ace'), null);
  solo.close();
  return { referee, pauses, skipped };
}

for (const level of ['easy', 'medium', 'hard']) {
  for (const count of [1, 2, 3, 4, 5, 6, 7]) test(`against ${count} computer${count > 1 ? 's' : ''}, ${level}`, opts, () => against(count, level, { rounds: level === 'hard' ? 2 : 4 }));
  test(`against 3 computers, ${level}: closed and opened again in the middle`, opts, async () => { assert.ok((await against(3, level, { rounds: 2, breaks: 0.08 })).pauses > 0); });
}
for (const level of ['easy', 'medium', 'hard']) test(`against 3 computers, ${level}: safe, and on to the result at once`, opts, async () => { let n = 0; for (let i = 0; i < 40 && n < 3; i++) n += (await against(3, level, { rounds: 4, skips: true })).skipped; assert.ok(n >= 3); });
test('against 4 computers: two penalty cards put a player out', opts, async () => { assert.equal((await against(4, 'medium', { rounds: 40, limit: 'cards', limitCards: 2 })).referee.result.reason, 'last_player'); });
