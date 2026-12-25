// Raja Rani on one phone (mobile/src/state/localGame.js): the same rules as online, saved after every move.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let dir, repo, game, config;

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-raja-'));
  await phoneCode({ sqlite: () => openSqlite(join(dir, 'rajarani.db')) });
  repo = await import(app('db/repo.js'));
  game = await import(app('state/localGame.js'));
  ({ defaultConfig: config } = (await import(app('lib/localMeta.js'))).localMeta);
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

async function begin(names, extra = {}) {
  const players = [];
  for (const n of names) players.push(await repo.addPlayer(n));
  await game.startGame(players, { ...config, ...extra });
  const s = game.getLocalGame();
  for (const p of s.players) game.markSeen(p.userId);
  return game.getLocalGame();
}
const holder = (s, i) => s.round.seats.find((id) => s.round.hands[id] === i);

test('whole games with 3, 4 and 5 players, and every rule for a wrong guess', opts, async () => {
  for (const [names, wrongGuessRule] of [[['Hari', 'Ravi', 'Priya'], 'swap'], [['Hari', 'Ravi', 'Priya', 'Divya'], 'reshuffle'], [['Hari', 'Ravi', 'Priya', 'Divya', 'Karthik'], 'penalty']]) {
    await begin(names, { rounds: 3, turnSeconds: 0, wrongGuessRule });
    for (let i = 0; i < 500 && game.getLocalGame().stage !== 'final'; i++) {
      const s = game.getLocalGame();
      if (s.stage === 'deal') for (const p of s.players) game.markSeen(p.userId);
      else if (s.stage === 'roundEnd') game.nextRound();
      else { const open = s.round.seats.filter((id) => id !== s.round.seekerId && !(id in s.round.revealed) && !s.round.cleared.includes(id)); game.guess(open[i % open.length], s.round.turn); }
    }
    const s = game.getLocalGame();
    assert.equal(s.stage, 'final', wrongGuessRule);
    assert.equal(s.history.length, 3);
    for (const p of s.players) assert.equal(s.totals[p.userId], s.history.reduce((n, h) => n + h.results.find((r) => r.userId === p.userId).earned, 0));
    game.closeGame();
  }
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(await repo.activeGame(), null, 'nothing waits to be carried on');
});

test('two fingers at once are one guess', opts, async () => {
  const s = await begin(['Hari', 'Ravi', 'Priya', 'Divya'], { turnSeconds: 0, wrongGuessRule: 'reshuffle', maxMissesPerTurn: 0 });
  const wrong = [holder(s, 2), holder(s, 3)];
  game.guess(wrong[0], s.round.turn);
  assert.throws(() => game.guess(wrong[1], s.round.turn), /already over/);
  assert.equal(game.getLocalGame().round.misses, 1);
  await game.quitGame();
});

test('a phone call stops the clock: nobody loses their turn over it', opts, async () => {
  const s = await begin(['Hari', 'Ravi', 'Priya'], { turnSeconds: 30 });
  assert.ok(s.round.turnDeadline > Date.now());
  s.round.turnDeadline = Date.now() + 12_000; // 12 of the 30 seconds are left
  game.pauseClock();
  assert.equal(game.getLocalGame().round.turnDeadline, null);
  await new Promise((r) => setTimeout(r, 30));
  game.resumeClock();
  const left = game.getLocalGame().round.turnDeadline - Date.now();
  assert.ok(left > 11_800 && left <= 12_000, `${left} ms left`);
  // The app is closed for good during the call: carrying on later starts the turn afresh.
  game.pauseClock();
  await new Promise((r) => setTimeout(r, 40));
  const again = await game.resumeGame();
  assert.ok(again.round.turnDeadline - Date.now() > 29_000);
  assert.equal('turnLeft' in again.round, false);
  await game.quitGame();
});

test('out of time on one phone: ₹0, and the next player says themselves that it is their turn', opts, async () => {
  let s = await begin(['Hari', 'Ravi', 'Priya', 'Divya'], { turnSeconds: 30 });
  const [raja, rani] = [holder(s, 0), holder(s, 1)];
  game.timeOut();
  s = game.getLocalGame();
  assert.equal(s.round.log.at(-1).kind, 'late');
  assert.ok(!(rani in s.round.revealed), 'the Rani stays a secret');
  assert.equal(s.round.turnDeadline, null, 'the clock waits until they have the phone');
  game.timeOut === undefined || assert.equal(s.round.forfeits[raja], true);
  game.itsMe();
  s = game.getLocalGame();
  assert.equal(s.round.revealed[rani], 1);
  assert.ok(s.round.turnDeadline > Date.now());
  const before = JSON.stringify(s.round);
  game.itsMe();
  assert.equal(JSON.stringify(game.getLocalGame().round), before, 'saying it twice changes nothing');
  await game.quitGame();
});
