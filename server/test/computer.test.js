// Matches against the computer on the phone (mobile/src/platform/computer): every game, with one computer up to the
// most, on every level, played to the end by the phone's own host, saved, stopped and opened again.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
const ME = 1;
const owner = { id: 7, name: 'Anbu' };
let dir;
let repo;
let deck;
const G = {};
const decks = {};

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-computer-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  const { BUILT_IN } = await import(app('games/wwe/local/superstars.js'));
  deck = { id: null, name: 'Superstars', attributes: BUILT_IN.attributes, cards: BUILT_IN.cards.map((card) => ({ ...card, id: card.no })) };
  repo = await import(app('db/repo.js'));
  for (const id of ['raja-rani', 'wwe', 'bingo', 'ace']) G[id] = (await import(app(`games/${id}/computer/match.js`))).solo;
  // Cricket Cards is played by the same host as WWE Cards, with cards of its own for the IPL and for ODIs.
  const { createSolo } = await import(app('games/wwe/computer/match.js'));
  const { ORIGINALS, deckOf } = await import(app('games/cricket/local/players.js'));
  for (const format of ['ipl', 'odi']) {
    G[`cricket ${format}`] = createSolo('cricket');
    const { set, cards } = deckOf(format, ORIGINALS);
    decks[`cricket ${format}`] = { ...set, cards };
    RULES[`cricket ${format}`] = { ...RULES.wwe, setId: set.id };
    MOVE[`cricket ${format}`] = MOVE.wwe;
  }
  for (const s of Object.values(G)) { s.times.factor = 0.0004; s.times.wait = () => 0; }
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const RULES = { 'raja-rani': { rounds: 2 }, wwe: { maxRounds: 20, deckSize: 16 }, bingo: {}, ace: { rounds: 1 } };
/** The person's own turn: any move the rules allow, or null if it isn't their turn. */
const MOVE = {
  'raja-rani': ({ status, round }) => (status === 'playing' && round.phase === 'seeking' && round.seekerId === ME && round.candidates.length ? { accusedId: round.candidates[0], turn: round.turn } : null),
  wwe: ({ match }) => (match.phase === 'choose' && match.callerId === ME ? { stat: match.callable[0], turn: match.turn } : null),
  bingo: ({ match }) => (match.phase === 'choose' && match.callerId === ME ? { number: Array.from({ length: match.mode.numbers }, (_, i) => i + 1).find((n) => !match.called.includes(n)), turn: match.turn } : null),
  ace: ({ match }) => {
    if (match.phase !== 'play' || match.turnId !== ME) return null;
    const suit = match.table[0]?.card.slice(-1);
    const same = match.hand.filter((card) => card.endsWith(suit));
    const ready = match.hand.filter((card) => !match.pile.includes(card)); // not what they have just taken
    return { card: (same.length ? same : ready.length ? ready : [match.pile.at(-1)])[0], turn: match.turn };
  },
};
async function until(done, what) {
  const t = Date.now();
  while (!done()) {
    if (Date.now() - t > 15_000) throw new Error(`${what} doesn't go on`);
    await new Promise((r) => setTimeout(r, 0));
  }
}
/** Plays on until `stop(table)`, or to the end. */
async function play(id, stop = () => false) {
  const s = G[id];
  let moves = 0;
  await until(() => {
    const table = s.currentTable();
    if (table.status === 'finished' || stop(table)) return true;
    if (table.status === 'round_end') s.next();
    const move = MOVE[id](table);
    if (move) { moves++; s.play(move); }
    return false;
  }, id);
  return moves;
}
const start = (id, count, level) => G[id].start({ owner, count, level, rules: RULES[id], deck: decks[id] ?? deck }).then(() => G[id].open({ owner: owner.id }));

for (const id of ['raja-rani', 'wwe', 'bingo', 'ace', 'cricket ipl', 'cricket odi']) {
  test(`${id}: every number of computers, every level, to the end and counted`, opts, async () => {
    const { minPlayers, maxPlayers } = G[id].game;
    for (let count = Math.max(1, minPlayers - 1); count < maxPlayers; count++) {
      const level = ['easy', 'medium', 'hard'][count % 3];
      const before = await repo.soloRecord(owner.id, G[id].game.id);
      await start(id, count, level);
      const { players } = G[id].currentTable();
      assert.equal(players.length, count + 1);
      assert.deepEqual(players.map((p) => !!p.computer), [false, ...Array(count).fill(true)], 'one person, the rest computers');
      assert.equal(new Set(players.map((p) => p.username)).size, count + 1, 'everybody has a name of their own');
      await play(id);
      await G[id].settled();
      const { me, match, game } = G[id].currentTable();
      const winners = match ? match.result.winnerIds : game.standings.filter((x) => x.rank === 1).map((x) => x.userId);
      assert.ok(winners.length >= 1, 'somebody has won');
      const now = (await repo.soloRecord(owner.id, G[id].game.id))[level];
      assert.deepEqual([now.played - (before[level]?.played ?? 0), now.won - (before[level]?.won ?? 0)], [1, winners.includes(me) ? 1 : 0], 'it is counted once');
      assert.equal(await repo.activeSolo(owner.id, G[id].game.id), null, 'nothing is left open');
      G[id].close();
    }
  });

  test(`${id}: every level with the same number of players`, opts, async () => {
    for (const level of ['easy', 'medium', 'hard']) {
      await start(id, 3, level);
      await play(id);
      assert.equal(G[id].currentTable().status, 'finished', level);
      await G[id].settled();
      G[id].close();
    }
  });

  test(`${id}: a break, stopping, and carrying on later`, opts, async () => {
    const s = G[id];
    await start(id, 3, 'medium');
    await play(id, (t) => MOVE[id](t));
    if (s.currentTable().status !== 'finished') {
      s.hold();
      assert.equal(s.currentTable().paused, true);
      const before = JSON.stringify(s.currentTable().match ?? s.currentTable().round);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(JSON.stringify(s.currentTable().match ?? s.currentTable().round), before, 'nobody plays during a break');
      s.carryOn();
      assert.equal(s.currentTable().paused, false);
      // The app is closed in the middle, and opened again.
      await s.settled();
      const names = s.currentTable().players.map((p) => p.username);
      s.close();
      assert.ok(await repo.activeSolo(owner.id, G[id].game.id), 'the match waits');
      assert.ok(await s.open({ owner: owner.id }));
      assert.deepEqual(s.currentTable().players.map((p) => p.username), names, 'the same company');
      assert.equal(await repo.activeSolo(99, G[id].game.id), null, 'and only for the one who started it');
    }
    await play(id);
    await s.settled();
    s.close();

    // Ending it from the pause: the result shows, not the pause.
    await start(id, 3, 'easy');
    let rounds = 0;
    await play(id, (t) => { rounds = Math.max(rounds, t.history?.length ?? t.match?.log?.length ?? t.match?.called?.length ?? 0); return rounds > 0 && MOVE[id](t); });
    if (s.currentTable().status !== 'finished') {
      s.hold();
      assert.equal(s.endNow(), true);
      assert.equal(s.currentTable().status, 'finished');
      assert.equal(s.currentTable().paused, false, 'a result is never behind "Paused"');
    }
    await s.settled();
    s.close();
  });
}

test('ace: no computer leads a card again that has just been cut, nor into a cut it can avoid', opts, async () => {
  const E = await import(app('games/ace/local/engine.js'));
  const { suitOf } = await import(app('games/ace/local/deck.js'));
  const { defaultConfig } = await import(app('games/ace/local/config.js'));
  const { AceInCardsAIAdapter } = await import(app('games/ace/computer/AceInCardsAIAdapter.js'));
  const ai = new AceInCardsAIAdapter();
  for (const level of ['easy', 'medium', 'hard']) {
    let cuts = 0;
    for (let game = 0; game < 24; game++) {
      const ids = Array.from({ length: 2 + (game % 6) }, (_, i) => i + 1);
      const memory = Object.fromEntries(ids.map((id) => [id, ai.memory()]));
      const m = E.createMatch({ playerIds: ids, config: { ...defaultConfig(), rounds: 1 } });
      const watch = () => { for (const id of ids) ai.observe(memory[id], E.viewMatch(m, id), id); };
      E.begin(m);
      watch();
      let pile = null;
      while (m.phase !== 'result') {
        if (m.phase === 'sweep') {
          pile = m.last.kind === 'cut' ? { cards: m.table.map((x) => x.card), suit: suitOf(m.table[0].card), cutId: m.last.cutId } : null;
          E.advance(m);
          watch();
          continue;
        }
        const id = m.turnId;
        const view = E.viewMatch(m, id);
        const legal = ai.legal(view, id);
        const hand = [...m.hands[id]];
        const card = ai.choose({ view, me: id, legal, memory: memory[id], level, rng: Math.random });
        assert.ok(hand.includes(card) && legal.includes(card), 'only a card from its own hand');
        if (!m.table.length && pile) {
          cuts++;
          if (pile.cards.includes(card)) assert.deepEqual(hand.filter((x) => !pile.cards.includes(x)), [], `${level} leads ${card} again`);
          const next = ids[(ids.indexOf(id) + 1) % ids.length];
          if (next === pile.cutId && m.hands[next].length && suitOf(card) === pile.suit) {
            // Only if the next player would cut anything they could lead.
            const has = new Set(m.hands[next].map(suitOf));
            assert.ok(legal.every((x) => !has.has(suitOf(x))), `${level} leads the suit again that was just cut`);
          }
          pile = null;
        }
        E.playCard(m, { userId: id, card, turn: m.turn });
        assert.ok(!m.hands[id].includes(card), 'a played card is out of the hand');
        watch();
      }
    }
    assert.ok(cuts > 60, `${level}: ${cuts} cuts`);
  }
});

test('a move that is not allowed changes nothing, not even with a computer waiting', opts, async () => {
  const s = G.wwe;
  await start('wwe', 2, 'medium');
  await play('wwe', (t) => MOVE.wwe(t));
  if (s.currentTable().status !== 'finished') {
    const { turn } = s.currentTable().match;
    assert.throws(() => s.play({ stat: 'charm', turn }));
    assert.throws(() => s.play({ stat: 'rank', turn: turn - 1 }));
    assert.equal(s.currentTable().match.turn, turn);
  }
  s.close();
});

test('bingo: the person’s own sheet is used once, the computers have random ones, and wrong ones are refused', opts, async () => {
  const s = G.bingo;
  const grid = Array.from({ length: 64 }, (_, i) => 64 - i);
  await s.start({ owner, count: 3, level: 'hard', rules: { mode: 'eight' }, sheet: { way: 'own', grid } });
  await s.open({ owner: owner.id });
  assert.deepEqual(s.currentTable().match.mine.grid, grid);
  assert.equal(s.currentTable().own, true);
  assert.equal(s.currentTable().match.mode.size, 8);
  await play('bingo');
  const { result, progress } = s.currentTable().match;
  assert.ok(result.reason === 'bingo' && result.winnerIds.every((id) => progress[id] >= 8));
  await s.again();
  assert.notDeepEqual(s.currentTable().match.mine.grid, grid, 'a new sheet for the next match');
  await s.settled();
  s.close();
  await assert.rejects(s.start({ owner, count: 1, level: 'easy', rules: {}, sheet: { way: 'own', grid } }), /has to be full/, 'the wrong size');
  await assert.rejects(s.start({ owner, count: 1, level: 'easy', rules: {}, sheet: { way: 'own', grid: Array(25).fill(1) } }), /has to be full/);
});

test('bingo: on every size a better computer needs fewer numbers, and is quick about it', opts, async () => {
  const { PaperBingoAIAdapter } = await import(app('games/bingo/computer/PaperBingoAIAdapter.js'));
  const { MODES } = await import(app('games/bingo/local/config.js'));
  const { makeGrid, fullLines } = await import(app('games/bingo/local/grid.js'));
  const ai = new PaperBingoAIAdapter();
  for (const mode of MODES) {
    const average = {};
    const times = [];
    for (const level of ['easy', 'medium', 'hard']) {
      let sum = 0;
      const matches = 14;
      for (let k = 0; k < matches; k++) {
        const grid = makeGrid(mode);
        const called = [];
        // Alone at the table: how many numbers until every letter is crossed out?
        while (fullLines(grid, called, mode.size).length < mode.letters.length) {
          const view = { phase: 'choose', callerId: 1, mode, called, mine: { grid, lines: [] } };
          const t = performance.now();
          called.push(ai.choose({ view, legal: ai.legal(view, 1), level, rng: Math.random }));
          times.push(performance.now() - t);
        }
        assert.equal(new Set(called).size, called.length);
        sum += called.length;
      }
      average[level] = sum / matches;
    }
    assert.ok(average.hard <= average.medium && average.medium < average.easy, `${mode.name}: ${JSON.stringify(average)}`);
    // Not the slowest of all: on a busy computer any of them may have to wait for another program.
    const slow = times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)];
    assert.ok(slow < 60, `${mode.name}: ${slow.toFixed()} ms for a decision`);
    if (process.env.SHOW) console.log(mode.name, average, slow.toFixed(1), 'ms');
  }
});
