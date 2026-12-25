/**
 * The phone's own database (SQLite, via expo-sqlite).
 *
 * - One file, `rajarani.db`, in the app's private storage (Android: /data/data/<app id>/files/SQLite).
 *   Other apps can't read it, and it isn't copied to Google backups (android.allowBackup is off).
 * - Created on first launch; every later launch opens the same file. Nothing is ever dropped.
 * - Schema changes are numbered migrations tracked in PRAGMA user_version. Each runs once, inside a
 *   transaction, so a crash mid-upgrade leaves the previous version intact and it simply runs again.
 * - WAL journalling: a write is either fully on disk or not at all, even if the app is killed.
 *
 * In a browser, repo.web.js does the same job without SQLite, so this file isn't used there.
 */
import * as SQLite from 'expo-sqlite';

export const DB_NAME = 'rajarani.db';

/**
 * Append-only. Never edit or reorder a migration that has shipped: add a new one at the end.
 * Each entry upgrades the database from version i to i + 1.
 */
const MIGRATIONS = [
  // v1: local players, offline games and their round-by-round money, settings, and a cache of online data.
  `
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status TEXT NOT NULL DEFAULT 'playing',      -- playing | finished | abandoned
    config TEXT NOT NULL,                         -- JSON game settings (roles, money, rules)
    total_rounds INTEGER NOT NULL,
    rounds_played INTEGER NOT NULL DEFAULT 0,
    state TEXT,                                   -- JSON snapshot of a game in progress, to resume after a restart
    end_reason TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    finished_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS game_players (
    game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    player_id INTEGER NOT NULL REFERENCES players(id),
    seat INTEGER NOT NULL,
    total INTEGER NOT NULL DEFAULT 0,
    rank INTEGER,
    PRIMARY KEY (game_id, player_id)
  );
  CREATE TABLE IF NOT EXISTS round_results (
    game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    round_number INTEGER NOT NULL,
    player_id INTEGER NOT NULL REFERENCES players(id),
    role_name TEXT NOT NULL,
    role_index INTEGER NOT NULL,
    earned INTEGER NOT NULL,
    penalty INTEGER NOT NULL DEFAULT 0,
    forfeit INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (game_id, round_number, player_id)
  );
  CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, updated_at);
  CREATE TABLE IF NOT EXISTS online_cache (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
  // v2: Pass & Play matches of every other game. The games share these tables and are told apart by
  // their id, so a new game needs no new tables. The players are the same people as above.
  `
  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'playing',      -- playing | finished | abandoned
    settings TEXT NOT NULL,                       -- JSON: the rules and the cards it is played with
    state TEXT,                                   -- JSON snapshot of a match in progress
    rounds INTEGER NOT NULL DEFAULT 0,
    winner_id INTEGER REFERENCES players(id),     -- empty when it was a draw
    result TEXT,                                  -- JSON: how it ended
    started_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS match_players (
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    player_id INTEGER NOT NULL REFERENCES players(id),
    seat INTEGER NOT NULL,
    score INTEGER,
    rank INTEGER,
    stats TEXT,                                   -- JSON: whatever the game counts
    PRIMARY KEY (match_id, player_id)
  );
  CREATE TABLE IF NOT EXISTS match_rounds (
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    detail TEXT NOT NULL,                         -- JSON
    PRIMARY KEY (match_id, number)
  );
  CREATE INDEX IF NOT EXISTS idx_matches_game ON matches(game, status, updated_at);
  CREATE INDEX IF NOT EXISTS idx_match_players_player ON match_players(player_id);
  `,
  // v3: matches against the computer, for every game. They belong to the account that played them. The
  // computers are made up for each match, so they are kept in it and not among the players of Pass & Play.
  `
  CREATE TABLE IF NOT EXISTS solo_matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner TEXT NOT NULL,                          -- the id of the account
    game TEXT NOT NULL,
    level TEXT NOT NULL,                          -- easy | medium | hard
    status TEXT NOT NULL DEFAULT 'playing',      -- playing | finished | abandoned
    players TEXT NOT NULL,                        -- JSON [{ id, name, computer }] and, at the end, how each did
    settings TEXT NOT NULL,                       -- JSON: the rules it is played with
    state TEXT,                                   -- JSON snapshot of a match in progress
    rounds INTEGER NOT NULL DEFAULT 0,
    rank INTEGER,                                 -- how the player did: 1 is a win
    score INTEGER,
    winner_id INTEGER,                            -- which of the players won, empty when it was a draw
    result TEXT,                                  -- JSON: how it ended
    started_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS solo_rounds (
    match_id INTEGER NOT NULL REFERENCES solo_matches(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    detail TEXT NOT NULL,                         -- JSON
    PRIMARY KEY (match_id, number)
  );
  CREATE INDEX IF NOT EXISTS idx_solo_owner ON solo_matches(owner, game, status, updated_at);
  `,
  // v4: a match is no longer kept once it is over: from now on games, matches and solo_matches only hold what is being
  // played. (What older versions kept stays in them; no screen shows it.) Of a match against the computer it is counted
  // who won. A player with old matches can't be deleted from the table without them, so they are only put aside: gone.
  `
  CREATE TABLE IF NOT EXISTS solo_totals (
    owner TEXT NOT NULL,
    game TEXT NOT NULL,
    level TEXT NOT NULL,
    played INTEGER NOT NULL DEFAULT 0,
    won INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (owner, game, level)
  );
  INSERT OR IGNORE INTO solo_totals (owner, game, level, played, won)
    SELECT owner, game, level, COUNT(*), COALESCE(SUM(CASE WHEN rank = 1 THEN 1 ELSE 0 END), 0) FROM solo_matches WHERE status = 'finished' GROUP BY owner, game, level;
  ALTER TABLE players ADD COLUMN gone INTEGER NOT NULL DEFAULT 0;
  `,
];
export const DB_VERSION = MIGRATIONS.length;

let opening = null;

async function migrate(db) {
  const row = await db.getFirstAsync('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version > DB_VERSION) {
    // A newer app wrote this file and the app was downgraded: read it as it is, change nothing.
    return version;
  }
  while (version < DB_VERSION) {
    const next = version + 1;
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(MIGRATIONS[version]);
      await txn.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return version;
}

/** The open database. The first call creates the file (first launch) and brings its schema up to date. */
export function getDb() {
  if (!opening) {
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      return db;
    })().catch((e) => {
      opening = null; // let the next call try again
      throw new DbError('The phone’s game storage could not be opened.', e);
    });
  }
  return opening;
}

export class DbError extends Error {
  constructor(message, cause) {
    super(message);
    this.cause = cause;
  }
}

// SQLite lets one connection write at a time, and a transaction has a connection of its own. So writes
// wait for each other here; otherwise two at the same moment fail with "database is locked".
let last = Promise.resolve();
function inTurn(task) {
  const done = last.then(task);
  last = done.catch(() => {});
  return done;
}

/** One write. */
export const run = (sql, ...args) => inTurn(async () => (await getDb()).runAsync(sql, ...args));

/** Run several writes as one: all of them land, or none do. */
export const transaction = (task) => inTurn(async () => (await getDb()).withExclusiveTransactionAsync(task));

export async function dbInfo() {
  const db = await getDb();
  const v = await db.getFirstAsync('PRAGMA user_version');
  return { path: db.databasePath, version: v?.user_version ?? 0 };
}
