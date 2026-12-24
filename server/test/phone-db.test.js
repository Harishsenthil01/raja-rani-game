// The phone's own database (mobile/src/db): an upgrade keeps everything that was saved by an earlier
// version, and the browser's version of it gives the same answers as SQLite on the phone.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let dir;
let phone;
let browser;

const storage = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-db-'));
  const file = join(dir, 'rajarani.db');

  // A phone that already has version 1 of the database, with a finished game and a saved setting on it.
  const source = readFileSync(fileURLToPath(app('db/index.native.js')), 'utf8');
  const v1 = source.match(/const MIGRATIONS = \[\s*\/\/ v1[^`]*`([^`]*)`/)[1];
  const old = await openSqlite(file);
  await old.execAsync(`${v1}
    PRAGMA user_version = 1;
    INSERT INTO players (name, created_at) VALUES ('Hari', 1), ('Ravi', 1), ('Priya', 1);
    INSERT INTO settings VALUES ('offline.config', '{"rounds":7}', 1);
    INSERT INTO games (status, config, total_rounds, rounds_played, created_at, updated_at, finished_at) VALUES ('finished', '{}', 1, 1, 1, 1, 2);
    INSERT INTO game_players VALUES (1, 1, 0, 1000, 1), (1, 2, 1, 500, 2), (1, 3, 2, 0, 3);
    INSERT INTO round_results VALUES (1, 1, 1, 'Raja', 0, 1000, 0, 0), (1, 1, 2, 'Rani', 1, 500, 0, 0), (1, 1, 3, 'Thief', 4, 0, 0, 0);`);
  old.close();

  Object.defineProperty(globalThis, 'localStorage', { value: storage(), configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage(), configurable: true });
  await phoneCode({ sqlite: () => openSqlite(file) });
  phone = await import(app('db/repo.js'));
  browser = await import(app('db/repo.web.js'));
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

test('an upgrade keeps the players, games and settings already on the phone', opts, async () => {
  const people = await phone.listPlayers();
  assert.deepEqual(people.map((p) => [p.name, p.games, p.wins, p.earned]), [['Hari', 1, 1, 1000], ['Priya', 1, 0, 0], ['Ravi', 1, 0, 500]]);
  assert.deepEqual(await phone.getSetting('offline.config'), { rounds: 7 });
  const g = await phone.getGame(1);
  assert.equal(g.history[0].results.length, 3);
  const { dbInfo } = await import(app('db/index.native.js'));
  assert.equal((await dbInfo()).version, 2);
  assert.deepEqual(await phone.listMatches('wwe'), []);
});

const record = (ids, winnerId) => ({
  rounds: 3, winnerId, result: { reason: 'all_cards', winnerIds: [winnerId], total: 12, winnerCards: ['A', 'B'] },
  players: ids.map((userId, i) => ({ userId, rank: userId === winnerId ? 1 : i + 2, score: userId === winnerId ? 12 : 0, stats: { won: i, calls: 2 } })),
});
const undated = (v) => JSON.parse(JSON.stringify(v, (k, x) => (/_at$|^at$/.test(k) && x ? 'time' : x)));

/** The same steps on both. Returns everything a screen would read, without the times. */
async function play(repo) {
  const seen = {};
  const people = [];
  for (const name of ['  Meena  ', 'Arun', 'meena', 'Zoya', 'Bala']) people.push(await repo.addPlayer(name));
  assert.equal(people[0].id, people[2].id, 'the same name again is the same player');
  const [meena, arun, , zoya, bala] = people;
  await assert.rejects(repo.addPlayer('   '), /Enter a name/);
  await assert.rejects(repo.renamePlayer(arun.id, 'MEENA'), /already has that name/);
  await repo.renamePlayer(bala.id, 'Balu');
  await repo.setSetting('x', { a: 1 });
  await repo.setSetting('x', { a: 2 });
  seen.setting = [await repo.getSetting('x'), await repo.getSetting('none', 'fallback')];

  // A Raja Rani game: saved, a round, finished.
  const seats = [meena, arun, zoya].map((p) => ({ id: p.id, name: p.name }));
  const game = await repo.createGame({ players: seats, config: { rounds: 2 }, totalRounds: 2, state: { stage: 'deal' } });
  await repo.saveGameState(game, { stage: 'play' });
  const { id: _, ...active } = await repo.activeGame();
  seen.active = active;
  const results = [[meena, 'Raja', 0, 1000], [arun, 'Thief', 4, 0], [zoya, 'Rani', 1, 500]].map(([p, roleName, roleIndex, earned]) => ({ userId: String(p.id), roleName, roleIndex, earned }));
  const totals = Object.fromEntries(results.map((r) => [r.userId, r.earned]));
  await repo.saveRound(game, 1, results, totals, { stage: 'roundEnd' });
  await repo.saveRound(game, 1, results, totals, { stage: 'roundEnd' });
  await repo.finishGame(game, [{ userId: String(meena.id), total: 1000, rank: 1 }, { userId: String(zoya.id), total: 500, rank: 2 }, { userId: String(arun.id), total: 0, rank: 3 }], 'Ended early.');
  assert.equal(await repo.activeGame(), null);

  // Matches of another game: one replaced before it was finished, one played to the end.
  const dropped = await repo.createMatch({ game: 'wwe', players: [arun, zoya], settings: { n: 1 }, state: { step: 0 } });
  const match = await repo.createMatch({ game: 'wwe', players: [zoya, meena, arun], settings: { n: 2 }, state: { step: 1 } });
  assert.notEqual(dropped, match);
  const other = await repo.createMatch({ game: 'chess', players: [zoya, arun], settings: {}, state: { step: 'c' } });
  await repo.saveMatch(match, { step: 2 }, [{ number: 1, detail: { stat: 'Rank' } }]);
  await repo.saveMatch(match, { step: 3 }, [{ number: 1, detail: { stat: 'again' } }, { number: 2, detail: { stat: 'Chest' } }]);
  seen.running = [(await repo.activeMatch('wwe')).state, (await repo.activeMatch('chess')).state];
  await repo.finishMatch(match, record([zoya.id, meena.id, arun.id], meena.id));
  assert.equal(await repo.activeMatch('wwe'), null);
  await repo.abandonMatch(other);
  assert.equal(await repo.activeMatch('chess'), null);

  await assert.rejects(repo.deletePlayer(zoya.id), /games in the history/);
  await repo.deletePlayer(bala.id);

  const name = new Map(people.map((p) => [p.id, p.name]));
  const byName = (list) => list.map(({ id, user_id, userId, ...rest }) => ({ who: name.get(Number(user_id ?? userId ?? id)), ...rest }));
  const mine = (list) => list.filter((p) => name.has(p.id));
  seen.players = byName(mine(await repo.listPlayers()));
  seen.wwe = byName(mine(await repo.listMatchPlayers('wwe')));
  const strip = ({ id: _id, winner_id, players, ...rest }) => ({ ...rest, winner: name.get(winner_id), players: byName(players) });
  seen.games = (await repo.listGames()).filter((g) => g.id === game).map(({ id: _id, ...g }) => g);
  const { id: _g, players, history, ...row } = await repo.getGame(game);
  seen.game = { ...row, players: byName(players), history: history.map((h) => ({ number: h.number, results: byName(h.results) })) };
  seen.matches = (await repo.listMatches('wwe')).map(({ id: _id, result, ...m }) => ({ ...m, reason: result.reason }));
  const full = await repo.getMatch(match);
  assert.deepEqual(full.result.winnerIds, [meena.id]);
  delete full.result.winnerIds;
  seen.match = strip(full);
  assert.equal(await repo.getMatch(dropped), null);

  assert.equal(await repo.cacheGet('me'), null);
  await repo.cacheSet('me', { user: 1 });
  seen.cache = await repo.cacheGet('me');
  await repo.cacheClear();
  assert.equal(await repo.cacheGet('me'), null);
  return undated(seen);
}

test('the phone and the browser give the same answers', opts, async () => {
  const a = await play(phone);
  const b = await play(browser);
  assert.deepEqual(b, a);
  assert.deepEqual(a.wwe.map((p) => [p.who, p.played, p.wins, p.winRate]), [['Arun', 1, 0, 0], ['Meena', 1, 1, 100], ['Zoya', 1, 0, 0]]);
  assert.equal(a.matches.length, 1);
  assert.deepEqual(a.match.rounds.map((r) => r.stat), ['Rank', 'Chest'], 'a round saved twice keeps the first');
});

test('two saves at the same moment both succeed', opts, async () => {
  const [a, b] = [await phone.addPlayer('One'), await phone.addPlayer('Two')];
  const id = await phone.createMatch({ game: 'wwe', players: [a, b], settings: {}, state: {} });
  await Promise.all([phone.saveMatch(id, { n: 1 }, [{ number: 1, detail: {} }]), phone.setSetting('y', 1), phone.saveMatch(id, { n: 2 }, [{ number: 2, detail: {} }]), phone.cacheSet('z', 1)]);
  assert.equal((await phone.activeMatch('wwe')).id, id);
});
