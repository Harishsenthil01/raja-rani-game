// The phone's own database (mobile/src/db): an update keeps everything that was saved by an earlier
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
let getDb;

const storage = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-db-'));
  const file = join(dir, 'rajarani.db');

  // A phone with app 2.0.0, whose database is at version 2: finished games and matches, one of each that is being played, and a saved setting.
  const source = readFileSync(fileURLToPath(app('db/index.native.js')), 'utf8');
  const [v1, v2] = [...source.slice(source.indexOf('const MIGRATIONS = [')).matchAll(/`([^`]*CREATE TABLE[^`]*)`/g)].map((m) => m[1]);
  const old = await openSqlite(file);
  await old.execAsync(`${v1} ${v2}
    PRAGMA user_version = 2;
    INSERT INTO players (name, created_at) VALUES ('Hari', 1), ('Ravi', 1), ('Priya', 1), ('Nobody', 1);
    INSERT INTO settings VALUES ('offline.config', '{"rounds":7}', 1);
    INSERT INTO games (status, config, total_rounds, rounds_played, created_at, updated_at, finished_at) VALUES ('finished', '{}', 1, 1, 1, 1, 2);
    INSERT INTO games (status, config, total_rounds, state, created_at, updated_at) VALUES ('playing', '{}', 5, '{"stage":"play"}', 3, 3);
    INSERT INTO game_players VALUES (1, 1, 0, 1000, 1), (1, 2, 1, 500, 2), (1, 3, 2, 0, 3);
    INSERT INTO round_results VALUES (1, 1, 1, 'Raja', 0, 1000, 0, 0), (1, 1, 2, 'Rani', 1, 500, 0, 0), (1, 1, 3, 'Thief', 4, 0, 0, 0);
    INSERT INTO matches (game, status, settings, state, rounds, winner_id, started_at, updated_at) VALUES ('wwe', 'finished', '{}', NULL, 9, 1, 1, 1), ('wwe', 'playing', '{}', '{"step":4}', 0, NULL, 2, 2);
    INSERT INTO match_players VALUES (1, 1, 0, 12, 1, '{}'), (1, 2, 1, 0, 2, '{}');
    INSERT INTO match_rounds VALUES (1, 1, '{}'), (1, 2, '{}');`);
  old.close();

  Object.defineProperty(globalThis, 'localStorage', { value: storage(), configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage(), configurable: true });
  await phoneCode({ sqlite: () => openSqlite(file) });
  phone = await import(app('db/repo.js'));
  browser = await import(app('db/repo.web.js'));
  ({ getDb } = await import(app('db/index.native.js')));
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const count = async (table) => (await (await getDb()).getFirstAsync(`SELECT COUNT(*) AS n FROM ${table}`)).n;

test('an update keeps the players, the settings and what is being played', opts, async () => {
  assert.deepEqual((await phone.listPlayers()).map((p) => p.name), ['Hari', 'Nobody', 'Priya', 'Ravi']);
  assert.deepEqual(await phone.getSetting('offline.config'), { rounds: 7 });
  assert.deepEqual((await phone.activeGame()).state, { stage: 'play' });
  assert.deepEqual((await phone.activeMatch('wwe')).state, { step: 4 });
  const { dbInfo, DB_VERSION } = await import(app('db/index.native.js'));
  assert.equal((await dbInfo()).version, DB_VERSION);
  assert.equal(await phone.activeSolo(1, 'wwe'), null);
  assert.deepEqual(await phone.soloRecord(1, 'wwe'), {});
});

test('what older versions kept of finished matches is left alone', opts, async () => {
  const kept = ['round_results', 'game_players', 'match_players', 'match_rounds'];
  const before_ = await Promise.all(kept.map(count));
  assert.deepEqual(before_, [3, 3, 2, 2]);
  await phone.dropGame(1); // finished long ago: not what this is for
  await phone.dropMatch(1);
  await phone.dropGame((await phone.activeGame()).id);
  await phone.dropMatch((await phone.activeMatch('wwe')).id);
  assert.deepEqual([await count('games'), await count('matches')], [1, 1]);
  const people = await phone.listPlayers();
  const id = (name) => people.find((p) => p.name === name)?.id;
  await phone.deletePlayer(id('Hari')); // played in both
  await phone.deletePlayer(id('Nobody'));
  assert.deepEqual((await phone.listPlayers()).map((p) => p.name), ['Priya', 'Ravi']);
  assert.deepEqual(await Promise.all(kept.map(count)), before_);
  await phone.renamePlayer(id('Ravi'), 'Hari'); // the name is free again
  assert.deepEqual((await phone.listPlayers()).map((p) => p.name), ['Hari', 'Priya']);
  const again = await phone.addPlayer('hari');
  assert.equal(again.id, id('Ravi'));
});

const undated = (v) => JSON.parse(JSON.stringify(v, (k, x) => (/_at$|^at$/.test(k) && x ? 'time' : x)));

/** Matches against the computer, which belong to whoever is signed in. */
async function solo(repo) {
  const begin = (owner, game, level) => repo.createSolo({ owner: String(owner), game, level, state: { level, step: 0 } });
  const seen = {};
  const first = await begin(7, 'ace', 'easy');
  await repo.saveSolo(first, { step: 1 });
  await repo.saveSolo(first, { step: 2 });
  seen.active = await repo.activeSolo(7, 'ace');
  assert.deepEqual(seen.active.state, { step: 2 });
  assert.equal(await repo.activeSolo(8, 'ace'), null, 'somebody else on this phone starts their own');
  assert.equal(await repo.activeSolo(7, 'wwe'), null, 'every game has its own match');
  await repo.finishSolo(first, { won: true });
  assert.equal(await repo.activeSolo(7, 'ace'), null, 'a finished match isn’t kept');
  await repo.saveSolo(first, { step: 3 }); // a late save doesn't bring it back
  await repo.finishSolo(first, { won: true }); // and it counts once
  assert.equal(await repo.activeSolo(7, 'ace'), null);
  await repo.finishSolo(await begin(7, 'ace', 'easy'), { won: false });
  await begin(7, 'ace', 'hard');
  const fourth = await begin(7, 'ace', 'hard'); // takes the place of the one that was left open
  assert.equal((await repo.activeSolo(7, 'ace')).id, fourth);
  await repo.dropSolo(fourth);
  assert.equal(await repo.activeSolo(7, 'ace'), null);
  await repo.finishSolo(await begin(8, 'ace', 'hard'), { won: true });
  seen.record = [await repo.soloRecord(7, 'ace'), await repo.soloRecord('8', 'ace'), await repo.soloRecord(7, 'wwe')];
  assert.deepEqual(seen.record, [{ easy: { played: 2, won: 1 } }, { hard: { played: 1, won: 1 } }, {}]);
  await begin(8, 'wwe', 'easy');
  await repo.forgetOwner(8);
  assert.deepEqual([await repo.soloRecord(8, 'ace'), await repo.activeSolo(8, 'wwe')], [{}, null], 'the account was deleted');
  assert.deepEqual(await repo.soloRecord(7, 'ace'), seen.record[0]);
  return seen;
}

test('matches against the computer: the same on the phone and in a browser', opts, async () => {
  assert.deepEqual((await solo(phone)).record, (await solo(browser)).record);
  assert.deepEqual([await count('solo_matches'), await count('solo_rounds')], [0, 0], 'only the numbers stay');
});

/** The same steps on both. Returns everything a screen would read, without the times. */
async function play(repo) {
  const seen = {};
  const people = [];
  for (const name of ['  Meena  ', 'Arun', 'meena', 'Zoya', 'Bala']) people.push(await repo.addPlayer(name));
  assert.equal(people[0].id, people[2].id, 'the same name again is the same player');
  const [, arun, , , bala] = people;
  await assert.rejects(repo.addPlayer('   '), /Enter a name/);
  await assert.rejects(repo.renamePlayer(arun.id, 'MEENA'), /already has that name/);
  await repo.renamePlayer(bala.id, 'Balu');
  await repo.setSetting('x', { a: 1 });
  await repo.setSetting('x', { a: 2 });
  seen.setting = [await repo.getSetting('x'), await repo.getSetting('none', 'fallback')];

  // A Raja Rani game: saved after every move, and gone when it is over.
  const game = await repo.createGame({ config: { rounds: 2 }, totalRounds: 2, state: { stage: 'deal' } });
  await repo.saveGameState(game, { stage: 'play' });
  const active = await repo.activeGame();
  assert.equal(active.id, game);
  seen.active = [active.config, active.total_rounds, active.state];
  await repo.dropGame(game);
  assert.equal(await repo.activeGame(), null);

  // Matches of the other games: a new one takes the place of one that wasn't finished, but only in its own game.
  const dropped = await repo.createMatch({ game: 'wwe', state: { step: 0 } });
  const other = await repo.createMatch({ game: 'chess', state: { step: 'c' } });
  const match = await repo.createMatch({ game: 'wwe', state: { step: 1 } });
  assert.notEqual(dropped, match);
  await repo.saveMatch(match, { step: 2 });
  seen.running = [(await repo.activeMatch('wwe')).state, (await repo.activeMatch('chess')).state];
  await repo.dropMatch(match);
  await repo.saveMatch(match, { step: 3 });
  assert.equal(await repo.activeMatch('wwe'), null);
  await repo.dropMatch(other);
  assert.equal(await repo.activeMatch('chess'), null);

  await repo.deletePlayer(bala.id);
  seen.players = (await repo.listPlayers()).map((p) => p.name).filter((n) => ['Meena', 'Arun', 'Zoya', 'Balu', 'Bala'].includes(n));

  assert.equal(await repo.cacheGet('me'), null);
  await repo.cacheSet('me', { user: 1 });
  seen.cache = await repo.cacheGet('me');
  await repo.cacheClear();
  assert.equal(await repo.cacheGet('me'), null);
  return undated(seen);
}

test('the phone and the browser give the same answers', opts, async () => {
  const a = await play(phone);
  assert.deepEqual(await play(browser), a);
  assert.deepEqual(a.players, ['Arun', 'Meena', 'Zoya']);
  assert.deepEqual(a.running, [{ step: 2 }, { step: 'c' }]);
});

test('two saves at the same moment both succeed', opts, async () => {
  const id = await phone.createMatch({ game: 'wwe', state: {} });
  await Promise.all([phone.saveMatch(id, { n: 1 }), phone.setSetting('y', 1), phone.saveMatch(id, { n: 2 }), phone.cacheSet('z', 1)]);
  assert.deepEqual(await phone.activeMatch('wwe'), { id, state: { n: 2 } });
});

test('the phone and the browser offer the same functions', opts, () => {
  assert.deepEqual(Object.keys(browser).sort().filter((k) => k !== 'DbError'), Object.keys(phone).sort().filter((k) => k !== 'DbError'));
});
