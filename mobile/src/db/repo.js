/**
 * Everything the app reads and writes in the phone's database. Screens call these, never SQL directly.
 * All functions are async and throw DbError (from ./index) if the storage can't be opened.
 * A browser uses repo.web.js instead: whatever is added here is added there too (a test compares them).
 */
import { getDb, run, transaction } from './index';

const now = () => Date.now();
const json = (v) => JSON.stringify(v);
const parse = (s, fallback = null) => {
  try {
    return s == null ? fallback : JSON.parse(s);
  } catch {
    return fallback; // a damaged row reads as empty instead of crashing the screen
  }
};

/* ---------------- settings */

export async function getSetting(key, fallback = null) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', key);
  return row ? parse(row.value, fallback) : fallback;
}

export async function setSetting(key, value) {
  await run(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    key, json(value), now(),
  );
}

/* ---------------- players (people who play Pass & Play on this phone, shared by every game) */

export async function listPlayers() {
  const db = await getDb();
  return db.getAllAsync('SELECT id, name FROM players WHERE gone = 0 ORDER BY name COLLATE NOCASE');
}

const cleanName = (name) => {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!clean) throw new Error('Enter a name.');
  return clean;
};

/** Adds a player, or returns the existing one with that name (names are unique, ignoring case). */
export async function addPlayer(name) {
  const clean = cleanName(name);
  const db = await getDb();
  await run('INSERT INTO players (name, created_at) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET gone = 0', clean, now());
  return db.getFirstAsync('SELECT id, name FROM players WHERE name = ?', clean);
}

export async function renamePlayer(id, name) {
  const clean = cleanName(name);
  const db = await getDb();
  const other = await db.getFirstAsync('SELECT id, gone FROM players WHERE name = ? AND id <> ?', clean, id);
  if (other && !other.gone) throw new Error('Another player already has that name.');
  if (other) await run("UPDATE players SET name = '#' || id WHERE id = ?", other.id); // somebody who was removed: the name is free
  await run('UPDATE players SET name = ? WHERE id = ?', clean, id);
}

export async function deletePlayer(id) {
  await transaction(async (txn) => {
    const old = await txn.getFirstAsync('SELECT 1 AS used FROM game_players WHERE player_id = ? UNION SELECT 1 FROM match_players WHERE player_id = ? LIMIT 1', id, id);
    await txn.runAsync(old ? 'UPDATE players SET gone = 1 WHERE id = ?' : 'DELETE FROM players WHERE id = ?', id);
  });
}

/* ---------------- Pass & Play: the match that is being played, one for each game. Raja Rani has a table of its own */

export async function createGame({ config, totalRounds, state }) {
  const t = now();
  const res = await run('INSERT INTO games (status, config, total_rounds, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', 'playing', json(config), totalRounds, json(state ?? null), t, t);
  return res.lastInsertRowId;
}

/** Saved after every move, so a game survives the app being closed or killed. */
export async function saveGameState(id, state) {
  await run("UPDATE games SET state = ?, updated_at = ? WHERE id = ? AND status = 'playing'", json(state), now(), id);
}

/** The game in progress, if any (to resume it). */
export async function activeGame() {
  const db = await getDb();
  const g = await db.getFirstAsync("SELECT * FROM games WHERE status = 'playing' ORDER BY updated_at DESC LIMIT 1");
  if (!g) return null;
  return { ...g, config: parse(g.config, {}), state: parse(g.state) };
}

/** The game is over, or was thrown away. */
export async function dropGame(id) {
  await run("DELETE FROM games WHERE id = ? AND status = 'playing'", id);
}

export async function createMatch({ game, state }) {
  let id = null;
  await transaction(async (txn) => {
    const t = now();
    // One match at a time: a new one takes the place of a match that was never finished.
    await txn.runAsync("DELETE FROM matches WHERE game = ? AND status = 'playing'", game);
    const res = await txn.runAsync("INSERT INTO matches (game, settings, state, started_at, updated_at) VALUES (?, '{}', ?, ?, ?)", game, json(state ?? null), t, t);
    id = res.lastInsertRowId;
  });
  return id;
}

/** Saved after every step. */
export async function saveMatch(id, state) {
  await run("UPDATE matches SET state = ?, updated_at = ? WHERE id = ? AND status = 'playing'", json(state), now(), id);
}

/** The match in progress, if any (to carry on with it). */
export async function activeMatch(game) {
  const db = await getDb();
  const m = await db.getFirstAsync("SELECT id, state FROM matches WHERE game = ? AND status = 'playing' ORDER BY updated_at DESC, id DESC LIMIT 1", game);
  const state = m && parse(m.state);
  return state ? { id: m.id, state } : null;
}

/** The match is over, or was thrown away. */
export async function dropMatch(id) {
  await run("DELETE FROM matches WHERE id = ? AND status = 'playing'", id);
}

/* ---------------- against the computer: the match that is being played, one for each game, and how often the player won */

export async function createSolo({ owner, game, level, state }) {
  let id = null;
  await transaction(async (txn) => {
    const t = now();
    await txn.runAsync("DELETE FROM solo_matches WHERE owner = ? AND game = ? AND status = 'playing'", owner, game);
    const res = await txn.runAsync("INSERT INTO solo_matches (owner, game, level, players, settings, state, started_at, updated_at) VALUES (?, ?, ?, '[]', '{}', ?, ?, ?)", owner, game, level, json(state ?? null), t, t);
    id = res.lastInsertRowId;
  });
  return id;
}

/** Saved after every step. */
export async function saveSolo(id, state) {
  await run("UPDATE solo_matches SET state = ?, updated_at = ? WHERE id = ? AND status = 'playing'", json(state), now(), id);
}

/** The match is over: it is counted, and that is all that stays of it. */
export async function finishSolo(id, { won }) {
  await transaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO solo_totals (owner, game, level, played, won) SELECT owner, game, level, 1, ? FROM solo_matches WHERE id = ? AND status = 'playing'
       ON CONFLICT(owner, game, level) DO UPDATE SET played = played + 1, won = won + excluded.won`,
      won ? 1 : 0, id,
    );
    await txn.runAsync("DELETE FROM solo_matches WHERE id = ? AND status = 'playing'", id);
  });
}

/** Stopped before anything was played, or thrown away: it isn't counted. */
export async function dropSolo(id) {
  await run("DELETE FROM solo_matches WHERE id = ? AND status = 'playing'", id);
}

/** The account has been deleted: what this phone kept for it goes too. */
export async function forgetOwner(owner) {
  await transaction(async (txn) => {
    await txn.runAsync('DELETE FROM solo_matches WHERE owner = ?', String(owner));
    await txn.runAsync('DELETE FROM solo_totals WHERE owner = ?', String(owner));
  });
}

/** The match in progress, if any (to carry on with it). */
export async function activeSolo(owner, game) {
  const db = await getDb();
  const m = await db.getFirstAsync("SELECT id, state FROM solo_matches WHERE owner = ? AND game = ? AND status = 'playing' ORDER BY updated_at DESC, id DESC LIMIT 1", String(owner), game);
  const state = m && parse(m.state);
  return state ? { id: m.id, state } : null;
}

/** How the player has done against each level: { easy: { played, won }, … }. */
export async function soloRecord(owner, game) {
  const db = await getDb();
  const rows = await db.getAllAsync('SELECT level, played, won FROM solo_totals WHERE owner = ? AND game = ?', String(owner), game);
  return Object.fromEntries(rows.map((r) => [r.level, { played: r.played, won: r.won }]));
}

/* ---------------- cache of online data, so the profile still shows without internet */

export async function cacheSet(key, value) {
  await run(
    'INSERT INTO online_cache (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    key, json(value), now(),
  );
}

export async function cacheGet(key) {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT value, updated_at FROM online_cache WHERE key = ?', key);
  return row ? { value: parse(row.value), at: row.updated_at } : null;
}

/** On sign-out the online account's cached data is wiped from the phone. */
export async function cacheClear() {
  await run('DELETE FROM online_cache');
}
