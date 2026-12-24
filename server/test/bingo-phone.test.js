// Paper Bingo on one phone (mobile/src/games/bingo/local): the same rules as online, with the phone
// going from hand to hand, and every step saved so a match survives the app being closed.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
const ALL = Array.from({ length: 25 }, (_, i) => i + 1);
let dir;
let repo;
let local;
let rules;
let view; // the table on screen

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-bingo-'));
  await phoneCode({ sqlite: () => openSqlite(join(dir, 'rajarani.db')) });
  repo = await import(app('db/repo.js'));
  local = await import(app('games/bingo/local/match.js'));
  rules = { ...local.localGame.defaultConfig, turnSeconds: 0 };
  // Time runs a thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 1000, ...rest);
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const tick = (ms = 2) => new Promise((r) => { setTimeout(r, ms * 1000); });
async function until(check, what) {
  for (let i = 0; i < 3000; i++) {
    view = local.currentTable();
    if (view && check(view)) return view;
    await tick();
  }
  throw new Error(`waited too long for ${what}: ${JSON.stringify(view && { status: view.status, phase: view.match.phase, waiting: view.waiting, me: view.me })}`);
}
const people = (...names) => Promise.all(names.map((n) => repo.addPlayer(n)));
const free = () => ALL.filter((n) => !view.match.called.includes(n));
/** Every sheet in what the screen is given. */
const sheetsOn = (t) => JSON.stringify(t).match(/\[(\d+,){24}\d+\]/g) ?? [];

for (const n of [2, 3, 4, 5]) {
  test(`${n} players on one phone, from the first sheet to BINGO`, opts, async () => {
    const players = await people(...['Hari', 'Ravi', 'Priya', 'Meena', 'Kumar'].slice(0, n));
    await local.startMatch({ players, rules });
    await local.openTable();
    view = local.currentTable();
    assert.equal(view.match.phase, 'start');
    assert.equal(view.me, players[0].id, 'the first player sits at the bottom until the starter is picked');
    assert.equal(view.match.mine, null, 'no sheet is open yet');

    const sheets = {};
    const seen = {};
    let last = null; // who had the phone
    for (let turns = 0; turns < 30; turns++) {
      await until((t) => t.waiting || t.status === 'finished', 'a turn');
      if (view.status === 'finished') break;
      const { me } = view;
      // Between two turns no sheet is on screen, no clock runs, and it says who passes the phone to whom.
      assert.equal(view.match.mine, null);
      assert.deepEqual(sheetsOn(view), []);
      assert.equal(view.match.deadline, null);
      assert.deepEqual([view.waiting.kind, view.waiting.from], last === null ? ['start', null] : ['next', last]);
      assert.throws(() => local.callOut({ number: free()[0], turn: view.match.turn }), /Take the phone/);

      local.takePhone();
      view = local.currentTable();
      assert.equal(view.waiting, null);
      assert.equal(view.me, me);
      sheets[me] ??= view.match.mine.grid;
      assert.deepEqual(view.match.mine.grid, sheets[me], 'always the same sheet');
      assert.equal(sheetsOn(view).length, 1, 'only their own sheet opens');
      assert.deepEqual(view.missed, seen[me] ?? { called: 0, lines: 0 }, 'it knows what they have not seen yet');

      const number = free()[Math.floor(Math.random() * free().length)];
      const { turn } = view.match;
      local.callOut({ number, turn });
      assert.throws(() => local.callOut({ number: free()[0], turn }), /Take the phone/, 'a second tap does nothing');
      view = local.currentTable();
      assert.equal(view.match.phase, 'called');
      assert.equal(view.me, me, 'they see it crossed out on their own sheet');
      seen[me] = { called: view.match.called.length, lines: view.match.mine.lines.length };
      last = me;
    }
    const { result, called, sheets: open } = view.match;
    assert.equal(result.reason, 'bingo');
    assert.equal(new Set(called).size, called.length);
    assert.equal(new Set(Object.values(sheets).map(String)).size, Object.keys(sheets).length);
    for (const id of result.winnerIds) assert.ok(open[id].lines.length >= 5);

    // It is in the history, and the players' numbers count it.
    await local.settled();
    const [past] = await repo.listMatches('bingo');
    assert.equal(past.result.calls, called.length);
    assert.equal(past.player_count, n);
    const saved = await repo.getMatch(past.id);
    assert.deepEqual(saved.rounds.map((r) => r.called), called);
    assert.deepEqual(saved.result.order, players.map((p) => p.id));
    for (const p of saved.players) assert.deepEqual([...p.stats.grid].sort((a, b) => a - b), ALL);
    assert.equal(await repo.activeMatch('bingo'), null);
    local.closeTable();
  });
}

test('a match goes on after the app was closed, with the same sheets', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Priya');
  await local.startMatch({ players, rules });
  await local.openTable();
  const calls = [];
  const sheets = {};
  for (let i = 0; i < 5; i++) {
    await until((t) => t.waiting, 'a turn');
    local.takePhone();
    view = local.currentTable();
    sheets[view.me] = view.match.mine.grid;
    calls.push(free()[i]);
    local.callOut({ number: calls.at(-1), turn: view.match.turn });
  }
  await until((t) => t.waiting, 'the next turn');
  const { me } = view;
  local.closeTable();
  assert.equal(local.currentTable(), null);

  assert.equal(await local.openTable(), true);
  view = local.currentTable();
  assert.equal(view.waiting.kind, 'held');
  assert.equal(view.me, me);
  assert.deepEqual(view.match.called, calls);
  local.takePhone();
  view = local.currentTable();
  assert.deepEqual(view.match.mine.grid, sheets[me]);
  // A break hides the sheet at once.
  local.hold();
  view = local.currentTable();
  assert.equal(view.match.mine, null);
  assert.equal(view.waiting.kind, 'held');

  // A new match takes its place, and the other games are not touched.
  await local.startMatch({ players: players.slice(0, 2), rules });
  await local.settled();
  const active = await repo.activeMatch('bingo');
  assert.equal(active.state.players.length, 2);
  assert.equal(await repo.activeMatch('wwe'), null);
  local.closeTable();
});

test('the clock only runs while someone has the phone, and then calls a number for them', opts, async () => {
  const players = await people('Hari', 'Ravi');
  await local.startMatch({ players, rules: { ...rules, turnSeconds: 10 } });
  await local.openTable();
  await until((t) => t.waiting, 'a turn');
  const { me } = view;
  await tick(40);
  view = local.currentTable();
  assert.equal(view.match.called.length, 0, 'nothing happens while the phone changes hands');
  local.takePhone();
  view = local.currentTable();
  assert.ok(view.match.deadline > Date.now());
  await until((t) => t.match.called.length === 1, 'the clock');
  assert.deepEqual([view.match.calls[0].callerId, view.match.calls[0].cause], [me, 'timeout']);
  local.closeTable();
});

test('stopping early: most lines wins, or nothing is kept before the first number', opts, async () => {
  const players = await people('Hari', 'Ravi');
  const before = (await repo.listMatches('bingo')).length;
  await local.startMatch({ players, rules });
  await local.openTable();
  assert.equal(local.endNow(), false);
  await local.settled();
  assert.equal(await repo.activeMatch('bingo'), null);
  assert.equal((await repo.listMatches('bingo')).length, before);

  await local.startMatch({ players, rules });
  await local.openTable();
  await until((t) => t.waiting, 'a turn');
  local.takePhone();
  view = local.currentTable();
  local.callOut({ number: 7, turn: view.match.turn });
  assert.equal(local.endNow(), true);
  view = local.currentTable();
  assert.equal(view.status, 'finished');
  assert.deepEqual(view.match.result.winnerIds, [], 'one number is no line, so nobody wins');
  await local.settled();
  assert.equal((await repo.listMatches('bingo')).length, before + 1);

  await local.rematch();
  view = local.currentTable();
  assert.equal(view.match.phase, 'start');
  assert.deepEqual(view.match.called, []);
  local.closeTable();
});
