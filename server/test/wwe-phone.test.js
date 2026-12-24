// WWE Cards on one phone (mobile/src/games/wwe/local): the same rules as online, with the phone going
// from hand to hand, and every step saved so a match survives the app being closed.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let dir;
let repo;
let local;
let deck;
let rules;
let view; // the table on screen

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-wwe-'));
  await phoneCode({ sqlite: () => openSqlite(join(dir, 'rajarani.db')) });
  repo = await import(app('db/repo.js'));
  local = await import(app('games/wwe/local/match.js'));
  const { BUILT_IN } = await import(app('games/wwe/local/superstars.js'));
  deck = { id: null, name: BUILT_IN.name, attributes: BUILT_IN.attributes, cards: BUILT_IN.cards.map((c) => ({ ...c, id: c.no })) };
  rules = { ...local.localGame.defaultConfig };
  // Time runs a thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 1000, ...rest);
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const tick = (ms = 2) => new Promise((r) => { setTimeout(r, ms * 1000); });
async function until(check, what) {
  for (let i = 0; i < 2000; i++) {
    view = local.currentTable();
    if (view && check(view)) return view;
    await tick();
  }
  throw new Error(`waited too long for ${what}: ${JSON.stringify(view && { status: view.status, phase: view.match.phase, waiting: view.waiting, me: view.me })}`);
}
const people = async (...names) => Promise.all(names.map((n) => repo.addPlayer(n)));

test('a match is played to the end on one phone, and kept', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Priya');
  await local.startMatch({ players, rules: { ...rules, cardLimit: 12, turnSeconds: 0 }, deck });
  await local.openTable();
  view = local.currentTable();
  assert.equal(view.match.phase, 'deal');
  assert.equal(view.me, players[0].id, 'the first player sits at the bottom until the starter is picked');

  let first = true;
  let holder = null;
  let turns = 0;
  while (turns < 3000) {
    await until((t) => t.waiting || t.status === 'finished', 'a turn');
    if (view.status === 'finished') break;
    // Nothing of the card shows, and no clock runs, until its owner has the phone.
    assert.deepEqual(view.match.cards, {});
    assert.deepEqual(view.match.callable, []);
    assert.equal(view.me, view.match.callerId);
    // The hand-over says who has the phone now, and who gets it.
    if (first) assert.deepEqual([view.waiting.kind, view.waiting.from, view.waiting.same], ['start', null, false]);
    else assert.deepEqual([view.waiting.from, view.waiting.same], holder === view.me ? [null, true] : [holder, false]);
    if (view.waiting.kind === 'won') assert.ok(view.waiting.cards >= 2);
    first = false;
    holder = view.me;
    assert.throws(() => local.pickStat({ stat: 'rank', turn: view.match.turn }), /Take the phone/);
    local.takePhone();
    view = local.currentTable();
    assert.equal(view.waiting, null);
    assert.deepEqual(Object.keys(view.match.cards), [String(view.me)], 'only their own card opens');
    assert.equal(view.match.deadline, null, 'the clock is off');
    const { turn, callable } = view.match;
    local.pickStat({ stat: callable[turns % callable.length], turn });
    assert.throws(() => local.pickStat({ stat: 'rank', turn }), /Take the phone/, 'a second tap does nothing');
    turns += 1;
  }
  const { result, winnerCards, total } = view.match;
  assert.equal(result.reason, 'all_cards');
  assert.equal(total, 12);
  assert.equal(winnerCards.length, 12);

  await local.settled();
  assert.equal(await repo.activeMatch('wwe'), null);
  const [row] = await repo.listMatches('wwe');
  assert.equal(row.winner_name, view.match.names[result.winnerId]);
  assert.equal(row.top_score, 12);
  const full = await repo.getMatch(row.id);
  assert.equal(full.rounds.at(-1).round, result.rounds);
  assert.deepEqual(full.rounds.map((r) => r.number), full.rounds.map((_, i) => i + 1), 'every result once, in order');
  assert.equal(full.players.reduce((n, p) => n + p.score, 0), 12);
  assert.ok(full.rounds[0].plays.every((p) => typeof p.card === 'string'));
  const winner = (await repo.listMatchPlayers('wwe')).find((p) => p.id === result.winnerId);
  assert.deepEqual([winner.played, winner.wins], [1, 1]);

  // The same players again: a new match, dealt at once.
  await local.rematch(deck);
  view = local.currentTable();
  assert.equal(view.match.phase, 'deal');
  assert.ok(view.match.deadline);
  assert.equal(view.config.turnSeconds, 0);
  assert.equal(local.endNow(), false, 'nothing was played, so there is no result');
  await local.settled();
  assert.equal((await repo.listMatches('wwe')).length, 1);
  assert.equal(await repo.activeMatch('wwe'), null);
});

test('a match goes on after the app was closed', opts, async () => {
  const players = await people('Hari', 'Meena');
  await local.startMatch({ players, rules: { ...rules, cardLimit: 24 }, deck });
  await local.openTable();
  await until((t) => t.waiting, 'the first turn');
  local.takePhone();
  view = local.currentTable();
  local.pickStat({ stat: view.match.callable[0], turn: view.match.turn });
  await until((t) => t.waiting && t.match.turn === 2, 'the second turn');
  const before = view;
  await local.settled();

  local.closeTable(); // the app is gone
  assert.equal(local.currentTable(), null);
  assert.equal(await local.openTable(), true);
  view = local.currentTable();
  assert.equal(view.waiting.kind, 'held');
  assert.deepEqual([view.match.round, view.match.turn, view.me, view.match.counts], [before.match.round, before.match.turn, before.me, before.match.counts]);
  assert.deepEqual(view.match.names, before.match.names);

  // Going to the background hides the card and stops the clock.
  local.takePhone();
  const { deadline, opened } = local.currentTable().match;
  assert.equal(deadline - opened, 45000);
  await tick(6); // some time passes
  local.hold();
  view = local.currentTable();
  assert.deepEqual([view.waiting.kind, view.match.cards, view.match.deadline], ['held', {}, null]);
  assert.throws(() => local.pickStat({ stat: 'rank', turn: view.match.turn }), /Take the phone/);

  // The clock goes on from where it stopped, so a break never buys thinking time.
  local.takePhone();
  view = local.currentTable();
  const left = view.match.deadline - Date.now();
  assert.ok(left < 45000 && left > 40000, `${left} ms left`);
  assert.equal(view.match.deadline - view.match.opened, 45000, 'the bar shows it too');
  assert.equal(local.endNow(), true);
  view = local.currentTable();
  assert.equal(view.status, 'finished');
  assert.equal(view.match.result.reason, 'host');
  await local.settled();
  local.closeTable();
  assert.equal(await local.openTable(), false, 'nothing left to carry on with');
});

test('out of time: a random stat is called, or the turn moves on', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Zoya');
  await local.startMatch({ players, rules: { ...rules, cardLimit: 24, turnSeconds: 10 }, deck });
  await local.openTable();
  await until((t) => t.waiting, 'the first turn');
  await tick(40); // much longer than a turn: it waits for the player to take the phone
  assert.ok(local.currentTable().waiting);
  local.takePhone();
  await until((t) => t.match.phase === 'reveal', 'the random stat');
  assert.equal(view.match.showdown.cause, 'timeout');
  local.closeTable();

  await local.startMatch({ players, rules: { ...rules, cardLimit: 24, turnSeconds: 10, timeoutRule: 'pass' }, deck });
  await local.openTable();
  await until((t) => t.waiting, 'the first turn');
  const slow = view.me;
  local.takePhone();
  await until((t) => t.waiting && t.me !== slow, 'the next player');
  assert.deepEqual([view.waiting.kind, view.waiting.userId], ['pass', slow]);
  local.closeTable();
});

test('with open cards nobody has to take the phone first', opts, async () => {
  const players = await people('Hari', 'Ravi');
  await local.startMatch({ players, rules: { ...rules, cardLimit: 16, openCards: true }, deck });
  await local.openTable();
  await until((t) => t.match.phase === 'choose', 'the first turn');
  assert.equal(view.waiting, null);
  assert.equal(Object.keys(view.match.cards).length, 2);
  assert.ok(view.match.deadline);
  local.closeTable();
  await assert.rejects(local.startMatch({ players: players.slice(0, 1), rules, deck }), /at least 2 players/);
  await assert.rejects(local.startMatch({ players, rules: { ...rules, turnSeconds: 5 }, deck }), /turn timer/);
});
