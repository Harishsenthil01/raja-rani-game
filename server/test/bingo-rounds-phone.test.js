// Paper Bingo without a server, number by number: whole matches on one phone that is passed around, and against the
// computer, played by the app's own code (mobile/src/games/bingo/local and computer). The same independent referee as in
// bingo-rounds.test.js crosses the numbers out on its own sheets. ROUND_LOG_BINGO_PHONE=<file> writes everything down.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';
import { BingoReferee, told } from './referee-bingo.js';

const opts = { skip: missing };
const ME = 1; // the person, in a match against computers
const owner = { id: 7, name: 'Anbu' };
const MODE = { 5: 'standard', 6: 'six', 7: 'seven', 8: 'eight' };
const log = [];
let dir, repo, local, solo, standard;

before(async () => {
  if (missing) return;
  dir = fs.mkdtempSync(join(tmpdir(), 'phone-bingo-rounds-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  repo = await import(app('db/repo.js'));
  local = await import(app('games/bingo/local/match.js'));
  ({ solo } = await import(app('games/bingo/computer/match.js')));
  Object.assign(solo.times, { factor: 0.0002, wait: () => 0 });
  standard = { ...local.localGame.defaultConfig, turnSeconds: 0 };
  // Time runs four thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 4000, ...rest);
});
after(() => {
  if (process.env.ROUND_LOG_BINGO_PHONE) fs.writeFileSync(process.env.ROUND_LOG_BINGO_PHONE, JSON.stringify(log));
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});
const breath = () => new Promise((r) => { setImmediate(r); });
const any = (list) => list[Math.floor(Math.random() * list.length)];
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
const mixed = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

function judge({ seats, size, sheets, rules, seen, me, hidden, where, level, started, more }) {
  const referee = new BingoReferee({ seats, size, sheets, rules, starter: seen[0].starterId });
  referee.follow(seen);
  for (const m of seen) referee.saw(me(m), [m], { hidden });
  const at = (id) => seats.indexOf(id) + 1;
  log.push({
    game: 'bingo', where, level, players: seats.length, size, rules: Object.fromEntries(Object.entries(rules).filter(([k, v]) => !['mode', 'maxPlayers'].includes(k) && standard[k] !== v)), ms: Date.now() - started, calls: referee.calls.length, rounds: referee.result.rounds,
    lines: Object.values(referee.lines).flat().length, clock: referee.calls.filter((c) => c.cause !== 'player').length, moments: seen.length, reason: referee.result.reason, winners: referee.result.winnerIds.map(at), numbers: referee.called, by: referee.calls.map((c) => at(c.callerId)), ...more,
  });
  return referee;
}

/* ---------- one phone, passed around */

async function pass(n, size, { misses = 0, breaks = 0, each = false, ...change } = {}) {
  const rules = { ...standard, mode: MODE[size], maxPlayers: 8, ...change };
  const people = await Promise.all(Array.from({ length: n }, (_, i) => repo.addPlayer(`Bingo ${n} ${i}`)));
  const seats = people.map((p) => p.id);
  const started = Date.now();
  await local.startMatch({ players: people, rules: { ...rules, ...(each && { fill: 'each' }) } });
  let own = null;
  if (each) {
    own = {};
    for (const p of people) {
      const t = local.currentTable();
      assert.deepEqual([t.status, t.me, t.waiting?.kind], ['filling', p.id, 'fill'], 'the phone goes to one after the other');
      assert.ok(!Object.values(own).some((g) => JSON.stringify(t).includes(g.join())), 'nobody’s numbers are on screen');
      await assert.rejects(() => local.fillIn({ grid: upTo(size * size) }), /Take the phone/);
      local.takePhone();
      const grid = mixed(upTo(size * size));
      await assert.rejects(() => local.fillIn({ grid: [...grid.slice(1), grid[1]] }), /not complete/);
      own[p.id] = grid;
      await local.fillIn({ grid });
    }
  }
  await local.openTable();
  await local.settled();
  const sheets = structuredClone((await repo.activeMatch('bingo')).state.match.grids);
  if (own) assert.deepEqual(sheets, Object.fromEntries(Object.entries(own).map(([id, g]) => [id, g])), 'everybody plays with the sheet they filled in');
  const seen = [];
  let table = null;
  const look = () => {
    if (local.currentTable() === table || !local.currentTable()) return;
    table = local.currentTable();
    seen.push({ ...told(table), closed: Boolean(table.waiting) || table.match.phase === 'start', me: table.me });
  };
  look();
  let missed = null;
  let pauses = 0;
  let refused = 0;
  for (let i = 0; table.status !== 'finished'; i++) {
    assert.ok(i < 400_000, 'the match goes on');
    if (table.match.phase === 'choose' && breaks && Math.random() < breaks) {
      // The app is closed in the middle of the match and opened again.
      pauses++;
      const before = seen.at(-1);
      await local.settled();
      local.closeTable();
      await local.openTable();
      look();
      const now = seen.at(-1);
      assert.deepEqual([now.turn, now.called, now.progress, now.closed, now.mine], [before.turn, before.called, before.progress, true, null], 'everything is as it was, and no sheet is open');
    }
    if (table.waiting) {
      assert.equal(table.me, table.match.callerId, 'the phone goes to whoever’s turn it is');
      refused++;
      assert.throws(() => local.callOut({ number: 1, turn: table.match.turn }), /Take the phone/);
      local.takePhone();
      look();
    }
    if (table.match.phase === 'choose' && !table.waiting) {
      const { called, turn } = table.match;
      if (misses && missed !== turn && Math.random() < misses) { missed = turn; await breath(); look(); continue; }
      if (missed === turn) { await breath(); look(); continue; }
      const open = upTo(size * size).filter((x) => !called.includes(x));
      if (called.length) { refused++; assert.throws(() => local.callOut({ number: any(called), turn }), /already been called/); }
      refused++;
      assert.throws(() => local.callOut({ number: size * size + 1, turn }), /Pick a number/);
      const number = any(open);
      local.callOut({ number, turn });
      look();
      refused++;
      assert.throws(() => local.callOut({ number: any(open), turn }), /Take the phone|already been called/, 'a second tap does nothing');
    } else {
      await breath();
      look();
    }
  }
  const referee = judge({ seats, size, sheets, rules, seen, me: (m) => m.me, hidden: (m) => m.closed, where: 'one phone', started, more: { refused, pauses, ...(each && { filled: 'by everybody' }) } });
  assert.equal(referee.result.reason, 'bingo');
  await local.settled();
  assert.equal(await repo.activeMatch('bingo'), null, 'a finished match isn’t kept');
  local.closeTable();
  return { referee, pauses };
}

for (const size of [5, 6, 7, 8]) {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) test(`one phone: ${size} × ${size}, ${n} players`, opts, () => pass(n, size));
  test(`one phone: ${size} × ${size}, everybody fills in their own sheet`, opts, () => pass(4, size, { each: true }));
}
for (const tieRule of ['shared', 'lines', 'caller']) test(`one phone: ${tieRule} when several get the last letter together`, opts, async () => { for (let i = 0; i < 5; i++) await pass(8, 5, { tieRule }); });
test('one phone: with a clock that runs out now and then', opts, async () => { assert.ok((await pass(4, 6, { turnSeconds: 10, misses: 0.4 })).referee.calls.some((c) => c.cause === 'timeout')); });
test('one phone: the app is closed and opened again in the middle, many times', opts, async () => { assert.ok((await pass(3, 7, { breaks: 0.3 })).pauses > 0); });

/* ---------- against the computer */

async function against(count, level, size, { breaks = 0, own = false, ...change } = {}) {
  const rules = { ...standard, mode: MODE[size], maxPlayers: 8, ...change };
  const started = Date.now();
  const seen = [];
  const { table, adapter } = solo.game;
  const wrong = [];
  let truth = null;
  solo.game.table = (x) => { truth = x.match; const t = table(x); seen.push(told(t)); return t; };
  const { choose } = adapter;
  const decided = [];
  adapter.choose = (x) => {
    const { view, me, legal } = x;
    // A computer knows its own sheet and how many lines the others have, like a person.
    if (view.mine.grid.join() !== truth.grids[me].join()) wrong.push(`computer ${me} sees another sheet than its own`);
    const text = JSON.stringify(view);
    for (const [id, grid] of Object.entries(truth.grids)) if (Number(id) !== me && text.includes(grid.join())) wrong.push(`computer ${me} sees the sheet of ${id}`);
    const open = upTo(size * size).filter((n) => !view.called.includes(n));
    if (legal.join() !== open.join()) wrong.push(`computer ${me} thinks other numbers are free`);
    const number = choose.call(adapter, x);
    if (!open.includes(number)) wrong.push(`computer ${me} calls ${number}, which isn’t free`);
    decided.push([view.turn, me, number]);
    return number;
  };
  let pauses = 0;
  const sheet = own ? { way: 'own', grid: mixed(upTo(size * size)) } : undefined;
  try {
    await solo.start({ owner, count, level, rules, sheet });
    await solo.open({ owner: owner.id });
    for (let i = 0, turn = 0; solo.currentTable().status !== 'finished'; i++) {
      assert.ok(i < 400_000, 'the match goes on');
      const { match } = solo.currentTable();
      if (breaks && match.phase === 'choose' && Math.random() < breaks) {
        pauses++;
        await solo.settled();
        solo.close();
        await solo.open({ owner: owner.id });
        const now = solo.currentTable();
        assert.deepEqual([now.match.turn, now.match.called, now.match.mine], [match.turn, match.called, match.mine], 'everything is as it was');
        if (now.paused) solo.resume?.();
      }
      if (match.phase === 'choose' && match.callerId === ME && match.turn !== turn) {
        ({ turn } = match);
        if (match.called.length) assert.throws(() => solo.play({ number: any(match.called), turn }), /already been called/);
        solo.play({ number: any(upTo(size * size).filter((n) => !match.called.includes(n))), turn });
      }
      await breath();
    }
  } finally {
    solo.game.table = table;
    adapter.choose = choose;
  }
  assert.deepEqual([...new Set(wrong)], []);
  if (own) assert.deepEqual(truth.grids[ME], sheet.grid, 'the sheet they filled in');
  const referee = judge({ seats: truth.seats, size, sheets: truth.grids, rules, seen, me: () => ME, hidden: () => false, where: 'against the computer', level, started, more: { decided: decided.length, pauses } });
  assert.equal(referee.alike, 0, 'no two sheets are the same');
  for (const [turn, who, number] of decided) assert.deepEqual([referee.calls[turn - 1].callerId, referee.calls[turn - 1].number], [who, number], 'what a computer decides is what is called');
  await solo.settled();
  assert.equal(await repo.activeSolo(owner.id, 'bingo'), null);
  solo.close();
  return { referee, pauses };
}

for (const [i, size] of [5, 6, 7, 8].entries()) {
  for (const count of [1, 2, 3, 4, 5, 6, 7]) test(`against ${count} computer${count > 1 ? 's' : ''}, ${size} × ${size}`, opts, () => against(count, ['easy', 'medium', 'hard'][(count + i) % 3], size, { own: count % 2 === 0 }));
  for (const level of ['easy', 'medium', 'hard']) test(`against 3 computers, ${level}, ${size} × ${size}: closed and opened again in the middle`, opts, async () => { assert.ok((await against(3, level, size, { breaks: 0.5 })).pauses > 0); });
}
