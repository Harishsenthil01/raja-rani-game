// WWE Cards and Cricket Cards without a server, round by round: whole matches on one phone that is passed around, and
// against the computer, played by the app's own code (mobile/src/games/wwe/local and computer). The same independent
// referee as in card-rounds.test.js works out every round by itself.
// ROUND_LOG_PHONE=<file> writes down every comparison, for the test reports in docs/testing.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';
import { Referee, WINS, fairDeal, fairPlaces, told } from './referee.js';

const opts = { skip: missing };
const ME = 1; // the person, in a match against computers
const owner = { id: 7, name: 'Anbu' };
const TITLE = { wwe: 'WWE Cards', ipl: 'Cricket Cards, IPL', odi: 'Cricket Cards, ODI / World Cup' };
const log = [];
let dir, repo;
const G = {}; // id → { deck, rules, local, solo, written(card, stat) }

before(async () => {
  if (missing) return;
  dir = fs.mkdtempSync(join(tmpdir(), 'phone-rounds-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  repo = await import(app('db/repo.js'));
  const { createLocalMatch } = await import(app('games/wwe/local/match.js'));
  const { createSolo } = await import(app('games/wwe/computer/match.js'));
  const { BUILT_IN } = await import(app('games/wwe/local/superstars.js'));
  const { ORIGINALS, deckOf } = await import(app('games/cricket/local/players.js'));
  const { writeStat } = await import(app('games/cricket/local/formats.js'));
  const make = (id, game, deck, written) => {
    const local = createLocalMatch(game);
    const solo = createSolo(game);
    Object.assign(solo.times, { factor: 0.0002, wait: () => 0 });
    G[id] = { game, deck, local, solo, written, rules: { ...local.localGame.defaultConfig, setId: deck.id, turnSeconds: 0 } };
  };
  make('wwe', 'wwe', { id: null, name: BUILT_IN.name, attributes: BUILT_IN.attributes, cards: BUILT_IN.cards.map((c) => ({ ...c, id: c.no })) }, (card, attr) => card.stats[attr.key]);
  for (const id of ['ipl', 'odi']) {
    const { set, cards } = deckOf(id, ORIGINALS);
    make(id, 'cricket', { ...set, cards }, (card, attr) => writeStat(attr, card.stats[attr.key]) || null);
  }
  // Time runs two thousand times faster in here.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 2000, ...rest);
});
after(() => {
  if (process.env.ROUND_LOG_PHONE) fs.writeFileSync(process.env.ROUND_LOG_PHONE, JSON.stringify(log));
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

const breath = () => new Promise((r) => { setImmediate(r); });

/** What the referee needs, and what it says about a finished match. */
function judge(id, { dealt, seen, me, names, where, level, hidden, rules, started }) {
  const { deck, written } = G[id];
  const size = rules.cardLimit || 48;
  fairDeal({ seats: dealt.seats, piles: dealt.decks, pot: dealt.pot, first: dealt.callerId, leftover: rules.leftover, size });
  const all = new Map(deck.cards.map((c) => [c.id, { name: c.name, figures: Object.fromEntries(deck.attributes.map((a) => [a.key, written(c, a)])) }]));
  assert.deepEqual(deck.attributes.map((a) => a.key), Object.keys(WINS[id]), 'the stats that are played');
  for (const c of Object.values(dealt.cards)) { assert.ok(all.has(c.id), c.name); if (id !== 'wwe') assert.equal(c.art.format, id); }
  const referee = new Referee({ seats: dealt.seats, piles: dealt.decks, pot: dealt.pot, first: dealt.callerId, card: (x) => all.get(x), wins: WINS[id], rules });
  referee.follow(seen);
  const last = seen.at(-1);
  assert.equal(last.result.reason, 'all_cards');
  assert.equal(referee.has(last.result.winnerId), size, 'the winner has every card');
  fairPlaces(last.result, referee);
  for (const m of seen) referee.saw(typeof me === 'function' ? me(m) : me, [m], { hidden });
  const at = (x) => dealt.seats.indexOf(x) + 1;
  log.push({
    game: id, where, level, players: dealt.seats.length, rules: Object.fromEntries(Object.entries(rules).filter(([k, v]) => G[id].rules[k] !== v)), ms: Date.now() - started, rounds: referee.lines.at(-1).round, comparisons: referee.lines.length,
    ties: referee.lines.filter((l) => l.winner === null).length, clock: referee.lines.filter((l) => l.cause === 'timeout').length, moments: seen.length, reason: last.result.reason, winner: at(last.result.winnerId), names,
    lines: referee.lines.map((l) => ({ ...l, caller: at(l.caller), winner: l.winner === null ? null : at(l.winner), plays: l.plays.map((x) => ({ ...x, id: at(x.id) })), counts: dealt.seats.map((x) => l.counts[x]) })),
  });
  return referee;
}

/* ---------- one phone, passed around */

async function pass(id, n, { misses = 0, ...change } = {}) {
  const { local, deck, rules: standard, game } = G[id];
  const rules = { ...standard, ...change };
  const people = await Promise.all(Array.from({ length: n }, (_, i) => repo.addPlayer(`${id} ${n} ${i}`)));
  const started = Date.now();
  await local.startMatch({ players: people, rules, deck });
  const dealt = structuredClone((await repo.activeMatch(game)).state.match);
  await local.openTable();
  const seen = [];
  const waits = new Set();
  let table = null;
  const look = () => {
    if (local.currentTable() === table) return;
    table = local.currentTable();
    const t = told(table);
    t.waiting = Boolean(table.waiting);
    seen.push(t);
  };
  look();
  let missed = null;
  for (let i = 0; table.status !== 'finished'; i++) {
    assert.ok(i < 400_000, 'the match goes on');
    if (table.waiting) {
      // The card stays hidden until its owner has the phone, and nothing can be called before.
      waits.add(table.match.turn);
      assert.deepEqual([table.match.cards, table.match.callable], [{}, []]);
      assert.equal(table.me, table.match.callerId, 'the phone goes to whoever’s turn it is');
      assert.throws(() => local.pickStat({ stat: 'rank', turn: table.match.turn }), /Take the phone/);
      local.takePhone();
      look();
      const { match } = table;
      if (misses && missed !== match.turn - 1 && Math.random() < misses) missed = match.turn; // too slow
      else {
        local.pickStat({ stat: match.callable[Math.floor(Math.random() ** 2 * match.callable.length)], turn: match.turn });
        look();
        assert.throws(() => local.pickStat({ stat: match.callable[0], turn: match.turn }), /Take the phone/, 'a second tap does nothing');
      }
    } else {
      await breath();
      look();
    }
  }
  assert.ok(waits.size > 0);
  judge(id, { dealt, seen, me: (m) => (m.phase === 'deal' ? dealt.seats[0] : m.callerId), where: 'one phone', hidden: (m) => m.waiting, rules, started });
  await local.settled();
  assert.equal(await repo.activeMatch(game), null, 'a finished match isn’t kept');
  local.closeTable();
}

/* ---------- against the computer */

async function solo(id, count, level, { skips = false } = {}) {
  const { solo: s, deck, rules, game } = G[id];
  const started = Date.now();
  const seen = [];
  const { table, adapter, go, play } = s.game;
  const wrong = [];
  let dealt = null;
  s.game.table = (x) => { const t = table(x); dealt ??= structuredClone(x.match); seen.push(told(t)); return t; };
  // "Skip to the end" plays the rest at once. The screen only shows the end of it, the referee wants every step.
  const step = (what) => (m, ...x) => { what(m, ...x); if (skips) seen.push(told({ match: s.game.view(m, ME), status: m.phase === 'done' ? 'finished' : 'playing' })); };
  Object.assign(s.game, { go: step(go), play: step(play) });
  let skipped = 0;
  // What a computer gets to see when it decides: its own top card and nobody else's, like a person.
  const choose = adapter.choose;
  const decided = [];
  adapter.choose = (x) => {
    if (Object.keys(x.view.cards).join() !== String(x.me)) wrong.push(`computer ${x.me} sees the cards of ${Object.keys(x.view.cards)}`);
    if (JSON.stringify(x.view).includes('decks')) wrong.push('a computer sees the piles');
    const stat = choose.call(adapter, x);
    decided.push([x.view.turn, x.me, x.view.cards[x.me].id, stat]);
    return stat;
  };
  try {
    await s.start({ owner, count, level, rules, deck });
    await s.open({ owner: owner.id });
    for (let i = 0, turn = 0; s.currentTable().status !== 'finished'; i++) {
      assert.ok(i < 400_000, 'the match goes on');
      const { match } = s.currentTable();
      if (skips && s.currentTable().watching) {
        skipped++;
        s.skip();
        assert.equal(s.currentTable().status, 'finished', 'on to the end');
      } else if (match.phase === 'choose' && match.callerId === ME && match.turn !== turn) {
        ({ turn } = match);
        s.play({ stat: match.callable[Math.floor(Math.random() * match.callable.length)], turn });
      }
      await breath();
    }
  } finally {
    Object.assign(s.game, { table, go, play });
    adapter.choose = choose;
  }
  assert.deepEqual(wrong, []);
  const { players } = s.currentTable();
  const referee = judge(id, { dealt, seen, me: ME, names: players.map((p) => p.username), where: 'against the computer', level, rules, started });
  for (const [turn, who, card, stat] of decided) {
    const line = referee.lines.find((l) => l.turn === turn);
    assert.deepEqual([line.caller, line.stat, line.cause], [who, stat, 'player'], 'what a computer decides is what is played');
    assert.equal(referee.moments.get([...referee.moments.keys()].find((k) => k.startsWith(`${turn} choose`))).tops[who], card, 'with its top card');
  }
  await s.settled();
  assert.equal(await repo.activeSolo(owner.id, game), null);
  s.close();
  return skipped;
}

for (const id of ['wwe', 'ipl', 'odi']) {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) test(`${TITLE[id]}, one phone: ${n} players until one has every card`, opts, () => pass(id, n));
  test(`${TITLE[id]}, one phone: with a clock that runs out now and then`, opts, () => pass(id, 4, { turnSeconds: 10, cardLimit: 24, misses: 0.4 }));
  for (const [i, count] of [1, 2, 3, 4, 5, 6, 7].entries()) test(`${TITLE[id]}, against ${count} computer${count > 1 ? 's' : ''}: until one has every card`, opts, () => solo(id, count, ['easy', 'medium', 'hard'][i % 3]));
  for (const level of ['easy', 'medium', 'hard']) test(`${TITLE[id]}, against 3 computers, ${level}`, opts, () => solo(id, 3, level));
  test(`${TITLE[id]}, against computers: out, and on to the end at once`, opts, async () => { let n = 0; for (let i = 0; i < 40 && n < 2; i++) n += await solo(id, 4, 'hard', { skips: true }); assert.ok(n >= 2); });
}
