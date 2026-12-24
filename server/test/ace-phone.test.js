// Ace in Cards on one phone (mobile/src/games/ace/local): the same rules as online, with the phone going from
// hand to hand, and every step saved so a match survives the app being closed.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DECK, playable, suitOf } from '../src/games/ace/deck.js';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let dir;
let repo;
let local;
let rules;
let view; // the table on screen

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-ace-'));
  await phoneCode({ sqlite: () => openSqlite(join(dir, 'rajarani.db')) });
  repo = await import(app('db/repo.js'));
  local = await import(app('games/ace/local/match.js'));
  rules = { ...local.localGame.defaultConfig, turnSeconds: 0, rounds: 1 };
  // Time runs a thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 1000, ...rest);
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const tick = (ms = 2) => new Promise((r) => { setTimeout(r, ms * 1000); });
async function until(check, what) {
  for (let i = 0; i < 4000; i++) {
    view = local.currentTable();
    if (view && check(view)) return view;
    await tick();
  }
  throw new Error(`waited too long for ${what}: ${JSON.stringify(view && { status: view.status, phase: view.match.phase, waiting: view.waiting, me: view.me })}`);
}
const people = (...names) => Promise.all(names.map((n) => repo.addPlayer(n)));
const lead = () => (view.match.table.length ? suitOf(view.match.table[0].card) : null);
const allowed = () => playable(view.match.hand, lead());
const any = (list) => list[Math.floor(Math.random() * list.length)];
/** Every card named in what the screen is given. */
const cardsOn = (t) => new Set((JSON.stringify(t).match(/"(10|[2-9AKQJ])[SCDH]"/g) ?? []).map((c) => c.slice(1, -1)));
const open = () => new Set([...view.match.table.map((x) => x.card), ...view.match.log.flatMap((x) => x.left)]);
/** Play a card for whoever has the turn. */
function one(pick = () => any(allowed())) {
  if (view.waiting) local.takePhone();
  view = local.currentTable();
  local.playOut({ card: pick(), turn: view.match.turn });
  view = local.currentTable();
}

for (const n of [2, 3, 4, 5]) {
  test(`${n} players on one phone, from the first card to the penalty card`, opts, async () => {
    const players = await people(...['Hari', 'Ravi', 'Priya', 'Meena', 'Kumar'].slice(0, n));
    await local.startMatch({ players, rules });
    await local.openTable();
    view = local.currentTable();
    assert.equal(view.match.phase, 'deal');
    assert.equal(view.match.hand, null, 'no cards are open while they are dealt');
    assert.deepEqual([...cardsOn(view)], []);

    let holder = null;
    let kept = 0;
    for (let plays = 0; plays < 900; plays++) {
      await until((t) => t.match.phase === 'play' || t.match.phase === 'result' || t.status === 'finished', 'a turn');
      if (view.match.phase !== 'play') break;
      const { me } = view;
      if (view.waiting) {
        // Between two turns no hand is on screen, no clock runs, and it says who passes the phone to whom.
        assert.equal(view.match.hand, null);
        assert.deepEqual([...cardsOn(view)].filter((c) => !open().has(c)), []);
        assert.equal(view.match.deadline, null);
        assert.deepEqual([view.waiting.kind, view.waiting.from], ['next', holder]);
        assert.notEqual(me, holder, 'whoever goes on right after their own card keeps the phone');
        assert.throws(() => local.playOut({ card: 'AS', turn: view.match.turn }), /Take the phone/);
        local.takePhone();
        view = local.currentTable();
      } else {
        assert.equal(me, holder);
        kept += 1;
      }
      assert.equal(view.waiting, null);
      assert.equal(view.me, me);
      assert.equal(view.match.hand.length, view.match.counts[me]);
      assert.deepEqual([...cardsOn(view)].filter((c) => !open().has(c) && !view.match.hand.includes(c)), [], 'only their own cards open');
      const { turn } = view.match;
      const hand = [...view.match.hand];
      const card = any(allowed());
      local.playOut({ card, turn });
      assert.throws(() => local.playOut({ card, turn }), /Take the phone|already over|not your turn|Wait|don’t have/, 'a second tap does nothing');
      holder = me;
      view = local.currentTable();
      if (view.match.phase === 'sweep') assert.deepEqual(view.match.hand, hand.filter((c) => c !== card), 'they keep the phone while the cards are cleared away');
    }
    if (n > 2) assert.ok(kept > 0);
    assert.equal(view.match.phase, 'result');
    assert.equal(view.match.hand, null, 'the result is for everyone to see');
    const [entry] = view.match.log;
    assert.deepEqual(view.match.penalties[entry.loserId], [1]);
    assert.equal(entry.order.length, n - 1);
    local.goOn({ turn: view.match.turn });
    view = local.currentTable();
    assert.equal(view.status, 'finished');
    assert.ok(!view.match.result.winnerIds.includes(entry.loserId));

    // It is in the history, and the players' numbers count it.
    await local.settled();
    const [past] = await repo.listMatches('ace');
    assert.equal(past.rounds, 1);
    assert.equal(past.player_count, n);
    const saved = await repo.getMatch(past.id);
    assert.deepEqual(saved.rounds.map((r) => [r.number, r.penalty, r.loserId, r.winnerId]), [[1, 'AS', entry.loserId, entry.winnerId]]);
    assert.deepEqual(saved.result.order, players.map((p) => p.id));
    for (const p of saved.players) assert.deepEqual(p.stats.penalties, p.user_id === entry.loserId ? [1] : []);
    assert.equal(await repo.activeMatch('ace'), null);
    local.closeTable();
  });
}

test('a match goes on after the app was closed, with the same cards', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Priya');
  await local.startMatch({ players, rules: { ...rules, rounds: 4 } });
  await local.openTable();
  for (let i = 0; i < 7; i++) {
    await until((t) => t.match.phase === 'play', 'a turn');
    one();
  }
  await until((t) => t.match.phase === 'play', 'the next turn');
  if (view.waiting) local.takePhone();
  view = local.currentTable();
  const { me } = view;
  const { hand, counts, waste, table } = view.match;
  local.closeTable();
  assert.equal(local.currentTable(), null);

  assert.equal(await local.openTable(), true);
  view = local.currentTable();
  assert.equal(view.waiting.kind, 'held');
  assert.equal(view.me, me);
  assert.equal(view.match.hand, null);
  assert.deepEqual([view.match.counts, view.match.waste, view.match.table], [counts, waste, table]);
  local.takePhone();
  view = local.currentTable();
  assert.deepEqual(view.match.hand, hand);
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0) + waste + table.length, DECK.length);
  // A break hides the cards at once.
  local.hold();
  view = local.currentTable();
  assert.equal(view.match.hand, null);
  assert.equal(view.waiting.kind, 'held');

  // A new match takes its place, and the other games are not touched.
  await local.startMatch({ players: players.slice(0, 2), rules });
  await local.settled();
  const active = await repo.activeMatch('ace');
  assert.equal(active.state.players.length, 2);
  assert.equal(await repo.activeMatch('bingo'), null);
  assert.equal(await repo.activeMatch('wwe'), null);
  local.closeTable();
});

test('the clock only runs while someone has the phone, and then plays a card for them', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Priya');
  await local.startMatch({ players, rules: { ...rules, turnSeconds: 10 } });
  await local.openTable();
  await until((t) => t.waiting, 'a turn');
  const { me } = view;
  const { turn } = view.match;
  await tick(40);
  view = local.currentTable();
  assert.equal(view.match.turn, turn, 'nothing happens while the phone changes hands');
  local.takePhone();
  view = local.currentTable();
  assert.ok(view.match.deadline > Date.now());
  const could = allowed();
  await until((t) => t.match.turn > turn || t.match.phase === 'sweep', 'the clock');
  const played = view.match.table.find((x) => x.userId === me);
  assert.ok(could.includes(played.card), 'a card they were allowed to play');
  local.closeTable();
});

test('several rounds, a limit, and stopping early', opts, async () => {
  const players = await people('Hari', 'Ravi', 'Priya');
  const before = (await repo.listMatches('ace')).length;
  await local.startMatch({ players, rules: { ...rules, rounds: 8, limit: 'cards', limitCards: 1, atLimit: 'out' } });
  await local.openTable();
  assert.equal(local.endNow(), false, 'nothing to keep before the first round is over');
  await local.settled();
  assert.equal(await repo.activeMatch('ace'), null);
  assert.equal((await repo.listMatches('ace')).length, before);

  await local.startMatch({ players, rules: { ...rules, rounds: 8, limit: 'cards', limitCards: 1, atLimit: 'out' } });
  await local.openTable();
  while (view?.match.phase !== 'result') { await until((t) => t.match.phase === 'play' || t.match.phase === 'result', 'a turn'); if (view.match.phase === 'play') one(); }
  const { loserId } = view.match.log[0];
  assert.equal(view.match.log[0].out, true);
  // The next round starts by itself, and whoever is out gets no cards.
  await until((t) => t.match.round === 2 && t.match.phase === 'play', 'the second round');
  assert.equal(view.match.counts[loserId], 0);
  assert.notEqual(view.me, loserId);
  assert.equal(local.endNow(), true);
  view = local.currentTable();
  assert.equal(view.status, 'finished');
  assert.equal(view.match.result.rounds, 1);
  assert.equal(view.match.result.standings.at(-1).userId, loserId);
  await local.settled();
  assert.equal((await repo.listMatches('ace')).length, before + 1);

  await local.rematch();
  view = local.currentTable();
  assert.equal(view.match.phase, 'deal');
  assert.deepEqual(Object.values(view.match.penalties), [[], [], []]);
  local.closeTable();
});
