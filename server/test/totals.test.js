// Until 25 December 2026 every match was kept. When the server starts for the first time after that, they are added up
// (platform/gameStore.js), so nobody's profile loses anything. This runs over a database as it was before.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { createGameStore } from '../src/platform/gameStore.js';

delete process.env.DATABASE_URL;
const dir = mkdtempSync(join(tmpdir(), 'totals-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const open = () => createApp({ databaseUrl: process.env.TEST_DATABASE_URL, dataDir: join(dir, 'data'), clientDir: '/nonexistent', google: { clientIds: [] }, firebase: { key: '' } });

test('matches from before are added up once, for every game, and stay where they are', async () => {
  let app = await open();
  const { sql } = app.store;
  await sql.query("DELETE FROM app_meta WHERE key LIKE 'totals:%'"); // as if this server had never started before
  const [a, b, c] = await Promise.all(['Tot_Asha', 'Tot_Bala', 'Tot_Gone'].map((n) => app.store.createUser(n, null)));
  await sql.query("UPDATE users SET deleted_at = now() WHERE id = $1", [c.id]);

  const match = async (game, ended, players) => {
    const { id } = await sql.one("INSERT INTO matches (game, room_code, settings, ended_at) VALUES ($1, 'OLDOLD', '{}', $2) RETURNING id", [game, ended ? '2026-12-20T10:00:00Z' : null]);
    for (const [i, [u, score, rank, stats]] of players.entries()) await sql.query('INSERT INTO match_players (match_id, user_id, username, seat, score, rank, stats) VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, u.id, u.username, i, score, rank, stats && JSON.stringify(stats)]);
  };
  const wwe = (won, calls, callsWon, peak, biggest, favourite) => ({ won, calls, callsWon, peak, biggest, favourite });
  await match('wwe', true, [[a, 48, 1, wwe(9, 8, 6, 48, 12, 'Rank')], [b, 0, 2, wwe(3, 4, 1, 20, 6, 'Height')], [c, 0, 3, wwe(0, 0, 0, 12, 0, null)]]);
  await match('wwe', true, [[a, 10, 2, wwe(2, 5, 1, 30, 16, 'Rank')], [b, 38, 1, wwe(8, 9, 7, 38, 9, 'Weight')]]);
  await match('wwe', false, [[a, 0, null, null], [b, 0, null, null]]); // never finished
  await match('bingo', true, [[a, 5, 1, { own: 7, lines: [0, 1, 2, 5, 10], wonIn: 17, grid: [] }], [b, 3, 2, { own: 6, lines: [0, 1, 2], grid: [] }]]);
  await match('bingo', true, [[a, 5, 1, { own: 5, lines: [0, 1, 2, 5, 10], wonIn: 14, grid: [] }], [b, 4, 2, { own: 5, lines: [0, 1, 2, 3], grid: [] }]]);
  await match('ace', true, [[a, 0, 1, { rounds: 4, won: 3, lost: 0, cuts: 5, piles: 1, taken: 9, most: 20, penalties: [] }], [b, 4, 2, { rounds: 4, won: 1, lost: 4, cuts: 2, piles: 6, taken: 40, most: 31, penalties: [1, 2, 3, 4] }]]);

  const game = async (ended, rounds, players) => {
    const { id } = await sql.one("INSERT INTO games (room_code, config, total_rounds, rounds_played, ended_at) VALUES ('OLDOLD', '{}', 5, $1, $2) RETURNING id", [rounds, ended ? '2026-12-20T10:00:00Z' : null]);
    for (const [u, total, rank, results] of players) {
      await sql.query('INSERT INTO game_players (game_id, user_id, username, total, rank) VALUES ($1, $2, $3, $4, $5)', [id, u.id, u.username, total, rank]);
      for (const [i, [role, index, earned, correct, wrong]] of results.entries()) await sql.query('INSERT INTO round_results (game_id, round_number, user_id, role_name, role_index, role_amount, earned, correct, wrong) VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)', [id, i + 1, u.id, role, index, earned, correct, wrong]);
    }
  };
  await game(true, 2, [[a, 1500, 1, [['Raja', 0, 1000, 1, 0], ['Rani', 1, 500, 1, 2]]], [b, 300, 2, [['Mandri', 2, 300, 0, 0], ['Thief', 4, 0, 0, 1]]]]);
  await game(false, 1, [[a, 1000, null, [['Raja', 0, 1000, 0, 1]]], [b, 0, null, [['Thief', 4, 0, 0, 0]]]]); // the room was closed in the middle
  await game(false, 0, [[a, 0, null, []], [b, 0, null, []]]); // and one that never began
  await app.close();

  for (let start = 0; start < 2; start++) { // and once more: nothing counts twice
    app = await open();
    const of = (id, u) => app.games[id].summary(u.id);
    const value = (s, label) => s.details.find((d) => d.label === label).value;
    const w = await of('wwe', a);
    assert.deepEqual([w.played, w.wins, w.winRate, value(w, 'Rounds won'), value(w, 'Calls won'), value(w, 'Most cards held'), value(w, 'Biggest win'), value(w, 'Favourite stat')], [2, 1, 50, 11, '54%', 48, '16 cards', 'Rank']);
    const n = await of('bingo', a);
    assert.deepEqual([n.played, n.wins, value(n, 'Lines completed'), value(n, 'Most lines in a match'), value(n, 'Fastest BINGO'), value(n, 'Numbers you called')], [2, 2, 10, 5, '14 numbers', 12]);
    assert.equal(value(await of('bingo', b), 'Fastest BINGO'), '–');
    const [x, y] = [await of('ace', a), await of('ace', b)];
    assert.deepEqual([value(x, 'Matches without one'), value(x, 'Penalty cards'), value(y, 'Matches without one'), value(y, 'Penalty cards')], [1, 0, 0, 4]);
    const r = await app.rooms.totals.profile(a.id);
    assert.deepEqual([r.games, r.finished, r.wins, r.win_rate, r.best_game, r.rounds, r.earned, r.best_round, r.correct, r.wrong], [2, 1, 1, 100, 1500, 3, 2500, 1000, 2, 3]);
    assert.deepEqual(r.roles, [{ role_name: 'Raja', role_index: 0, times: 2 }, { role_name: 'Rani', role_index: 1, times: 1 }]);
    assert.equal((await app.store.sql.many('SELECT 1 FROM player_totals WHERE user_id = $1', [c.id])).length, 0, 'nothing for a deleted account');
    assert.equal((await app.store.sql.one('SELECT count(*)::int AS n FROM matches WHERE room_code = $1', ['OLDOLD'])).n, 6, 'the old records are untouched');
    if (!start) await app.close();
  }

  // What is played from now on is added to it.
  const saved = createGameStore(app.store.sql, 'bingo');
  await saved.add([{ userId: a.id, rank: 2, score: 6, stats: { lines: 6, own: 3, 'min:wonIn': undefined } }, { userId: b.id, rank: 1, score: 5, stats: { lines: 5, own: 4, 'min:wonIn': 11 } }]);
  const { played, wins, best, stats } = await saved.totals(a.id);
  assert.deepEqual([played, wins, best, stats], [3, 2, 6, { lines: 16, own: 15, 'min:wonIn': 14 }]);
  assert.equal((await saved.totals(b.id)).stats['min:wonIn'], 11);
  await app.close();
});
