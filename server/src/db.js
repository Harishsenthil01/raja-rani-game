// Data layer. Uses real PostgreSQL when DATABASE_URL is set (production),
// otherwise an embedded Postgres (PGlite) on disk, so local dev needs no setup.
// Both speak the same SQL, so there is one set of queries.

import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  saved_config  JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username));
-- Since December 2026 an account can also have an email and Google. Accounts from before stay as they are.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL; -- none for somebody who only uses Google
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT; -- Google's own number for the person, which never changes
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS session INTEGER NOT NULL DEFAULT 0; -- goes up when everybody has to sign in again
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ; -- an empty row: only there so that other people's old matches still add up
CREATE UNIQUE INDEX IF NOT EXISTS users_email_once ON users (lower(email)) WHERE email_verified;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_once ON users (google_sub);
-- What went wrong on a phone, without saying whose phone it was.
CREATE TABLE IF NOT EXISTS crash_reports (
  id       SERIAL PRIMARY KEY,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  app      TEXT NOT NULL,                 -- version of the app
  system   TEXT NOT NULL,                 -- Android or iOS, and its version
  screen   TEXT NOT NULL,
  message  TEXT NOT NULL,
  stack    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
  code       TEXT PRIMARY KEY,
  host_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL,
  state      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS games (
  id            SERIAL PRIMARY KEY,
  room_code     TEXT NOT NULL,
  host_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  config        JSONB NOT NULL,
  total_rounds  INTEGER NOT NULL,
  rounds_played INTEGER NOT NULL DEFAULT 0,
  winner_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at      TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS game_players (
  game_id  INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  total    INTEGER NOT NULL DEFAULT 0,
  rank     INTEGER,
  PRIMARY KEY (game_id, user_id)
);
CREATE TABLE IF NOT EXISTS round_results (
  game_id      INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_name    TEXT NOT NULL,
  role_index   INTEGER NOT NULL,
  role_amount  INTEGER NOT NULL,
  penalty      INTEGER NOT NULL DEFAULT 0,
  earned       INTEGER NOT NULL,
  correct      INTEGER NOT NULL DEFAULT 0,
  wrong        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (game_id, round_number, user_id)
);
CREATE INDEX IF NOT EXISTS round_results_user ON round_results (user_id);
CREATE INDEX IF NOT EXISTS game_players_user ON game_players (user_id);

-- What every player has done in a game, added up: all that is kept of a match once it is over (platform/gameStore.js).
-- games, game_players, round_results, matches, match_players and match_rounds hold what was played until 25 December 2026.
-- It was added up here as well when the server first started after that. Nothing is written to them any more.
CREATE TABLE IF NOT EXISTS player_totals (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game    TEXT NOT NULL,
  played  INTEGER NOT NULL DEFAULT 0,
  wins    INTEGER NOT NULL DEFAULT 0,
  best    INTEGER NOT NULL DEFAULT 0,
  stats   JSONB NOT NULL DEFAULT '{}',
  PRIMARY KEY (user_id, game)
);

-- Shared by every game on Retro Game except Raja Rani, which keeps its own tables above.
CREATE TABLE IF NOT EXISTS game_rooms (
  code       TEXT PRIMARY KEY,
  game       TEXT NOT NULL,
  host_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL,
  state      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS matches (
  id         SERIAL PRIMARY KEY,
  game       TEXT NOT NULL,
  room_code  TEXT NOT NULL,
  host_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  settings   JSONB NOT NULL,
  rounds     INTEGER NOT NULL DEFAULT 0,
  winner_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  result     JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  seat     INTEGER NOT NULL DEFAULT 0,
  score    INTEGER NOT NULL DEFAULT 0,
  rank     INTEGER,
  stats    JSONB,
  PRIMARY KEY (match_id, user_id)
);
CREATE TABLE IF NOT EXISTS match_rounds (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  number   INTEGER NOT NULL,
  detail   JSONB NOT NULL,
  PRIMARY KEY (match_id, number)
);
CREATE INDEX IF NOT EXISTS match_players_user ON match_players (user_id);
CREATE INDEX IF NOT EXISTS game_rooms_host ON game_rooms (host_id);
`;

export async function openDatabase({ url = process.env.DATABASE_URL, dataDir } = {}) {
  let query, exec, close, kind;
  if (url) {
    const { default: pg } = await import('pg');
    // SSL for public hosts; none for local or private-network hosts (e.g. docker "db", Render "dpg-xxx-a").
    const host = new URL(url).hostname;
    const privateHost = !host.includes('.') || /^(localhost|127\.|10\.|192\.168\.)/.test(host);
    const ssl = url.includes('sslmode=') ? undefined : process.env.PGSSL === 'disable' || (privateHost && process.env.PGSSL !== 'require') ? false : { rejectUnauthorized: false };
    const pool = new pg.Pool({ connectionString: url, ssl, max: Number(process.env.PG_POOL_MAX) || 10 });
    // Without this, a connection the database closes while idle would crash the whole server.
    pool.on('error', (e) => console.error('idle database connection lost:', e.message));
    query = async (sql, params) => {
      try {
        return await pool.query(sql, params);
      } catch (e) {
        if (!connectionLost(e)) throw e;
        return pool.query(sql, params); // the pool opens a fresh connection
      }
    };
    exec = (sql) => query(sql); // no parameters, so several statements can go in one call
    close = () => pool.end();
    kind = 'postgres';
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    if (dataDir) fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    const db = dataDir ? new PGlite(dataDir) : new PGlite();
    await db.waitReady;
    // PGlite is single-connection: serialise queries so transactions never interleave.
    let chain = Promise.resolve();
    query = (sql, params) => {
      const run = chain.then(() => db.query(sql, params));
      chain = run.catch(() => {});
      return run;
    };
    exec = (sql) => {
      const run = chain.then(() => db.exec(sql));
      chain = run.catch(() => {});
      return run;
    };
    close = () => db.close();
    kind = dataDir ? 'pglite' : 'pglite-memory';
  }
  await exec(SCHEMA);
  return createStore({ query, exec, close, kind });
}

/** A hosted database drops connections when it sleeps or restarts; one retry gets a new one. */
const connectionLost = (e) => ['57P01', '57P02', '57P03', '08006', '08003', 'ECONNRESET', 'EPIPE'].includes(e.code) || /Connection terminated/i.test(e.message ?? '');

function createStore({ query, exec, close, kind }) {
  const one = async (sql, params) => (await query(sql, params)).rows[0] ?? null;
  const many = async (sql, params) => (await query(sql, params)).rows;

  return {
    kind,
    close,
    /** For game modules, which keep their own tables and queries in their own folder. */
    sql: { query, exec, one, many },

    async getMeta(key) {
      return (await one('SELECT value FROM app_meta WHERE key = $1', [key]))?.value ?? null;
    },
    async setMetaIfMissing(key, value) {
      await query('INSERT INTO app_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [key, value]);
      return this.getMeta(key);
    },

    // ---- users
    /** `more`: { email, emailVerified, fullName, photo, googleSub } */
    createUser(username, passwordHash, { email = null, emailVerified = false, fullName = null, photo = null, googleSub = null } = {}) {
      return one(
        `INSERT INTO users (username, password_hash, email, email_verified, full_name, photo, google_sub, last_login)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now()) RETURNING *`,
        [username, passwordHash, email, emailVerified, fullName, photo, googleSub],
      );
    },
    findUserByName(username) {
      return one('SELECT * FROM users WHERE lower(username) = lower($1) AND deleted_at IS NULL', [username]);
    },
    getUser(id) {
      return one('SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL', [id]);
    },
    findUserByGoogle(sub) {
      return one('SELECT * FROM users WHERE google_sub = $1', [sub]);
    },
    /** Everybody who has given this address, whoever has proved it first. */
    findUsersByEmail(email) {
      return many('SELECT * FROM users WHERE lower(email) = lower($1) ORDER BY email_verified DESC, id LIMIT 5', [email]);
    },
    /** Changes some columns of an account. The names come from auth.js, never from a phone. */
    updateUser(id, changes) {
      const names = Object.keys(changes);
      return one(`UPDATE users SET ${names.map((n, i) => `${n} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING *`, [id, ...names.map((n) => changes[n])]);
    },
    /** An address belongs to whoever has proved it, so nobody else keeps it. */
    dropEmailClaims(email, exceptId) {
      return query('UPDATE users SET email = NULL WHERE lower(email) = lower($1) AND NOT email_verified AND id <> $2', [email, exceptId]);
    },
    savePreferences(id, preferences) {
      return one('UPDATE users SET preferences = preferences || $2::jsonb WHERE id = $1 RETURNING preferences', [id, JSON.stringify(preferences)]);
    },
    /** Which of these accounts still exist. */
    async existingUsers(ids) {
      return new Set((await many('SELECT id FROM users WHERE id = ANY($1::int[]) AND deleted_at IS NULL', [ids])).map((r) => r.id));
    },
    renameUser(id, username) {
      return one('UPDATE users SET username = $2 WHERE id = $1 RETURNING id, username, created_at', [id, username]);
    },
    /** Removes the account and, through the foreign keys, its scores. */
    deleteUser(id) {
      return query('DELETE FROM users WHERE id = $1', [id]);
    },
    /**
     * Somebody deletes their own account. Everything about them goes. In old matches that others played as well, from
     * the time when they were kept, "Deleted player" takes the place of the name; matches nobody else is left of go too.
     */
    async closeUser(id) {
      const me = Number(id);
      if (!Number.isInteger(me)) return;
      // One string of statements is one transaction: all of it happens, or nothing.
      await exec(`
        DELETE FROM player_totals WHERE user_id = ${me};
        UPDATE game_players SET username = 'Deleted player' WHERE user_id = ${me};
        UPDATE match_players SET username = 'Deleted player' WHERE user_id = ${me};
        UPDATE users SET username = '#' || id, password_hash = NULL, saved_config = NULL, email = NULL, email_verified = false,
          full_name = NULL, photo = NULL, google_sub = NULL, last_login = NULL, preferences = '{}', session = session + 1, deleted_at = now()
          WHERE id = ${me};
        DELETE FROM games g WHERE EXISTS (SELECT 1 FROM game_players p WHERE p.game_id = g.id AND p.user_id = ${me})
          AND NOT EXISTS (SELECT 1 FROM game_players p JOIN users u ON u.id = p.user_id WHERE p.game_id = g.id AND u.deleted_at IS NULL);
        DELETE FROM matches m WHERE EXISTS (SELECT 1 FROM match_players p WHERE p.match_id = m.id AND p.user_id = ${me})
          AND NOT EXISTS (SELECT 1 FROM match_players p JOIN users u ON u.id = p.user_id WHERE p.match_id = m.id AND u.deleted_at IS NULL);
      `);
    },
    /** The newest 500 are kept. */
    async saveCrash({ app, system, screen, message, stack }) {
      await query('INSERT INTO crash_reports (app, system, screen, message, stack) VALUES ($1, $2, $3, $4, $5)', [app, system, screen, message, stack]);
      await query('DELETE FROM crash_reports WHERE id <= (SELECT max(id) - 500 FROM crash_reports)');
    },
    saveUserConfig(id, config) {
      return query('UPDATE users SET saved_config = $2 WHERE id = $1', [id, JSON.stringify(config)]);
    },

    // ---- live rooms (snapshot of the authoritative in-memory state)
    saveRoom(room) {
      return query(
        `INSERT INTO rooms (code, host_id, status, state, updated_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (code) DO UPDATE SET host_id = $2, status = $3, state = $4, updated_at = now()`,
        [room.code, room.hostId, room.status, JSON.stringify(room)],
      );
    },
    deleteRoom(code) {
      return query('DELETE FROM rooms WHERE code = $1', [code]);
    },
    async loadRooms(maxAgeHours = 24) {
      await query(`DELETE FROM rooms WHERE updated_at < now() - ($1 || ' hours')::interval`, [String(maxAgeHours)]);
      return (await many('SELECT state FROM rooms')).map((r) => r.state);
    },
    async roomCodeTaken(code) {
      return Boolean(await one('SELECT 1 AS x FROM rooms WHERE code = $1 UNION ALL SELECT 1 FROM game_rooms WHERE code = $1 LIMIT 1', [code]));
    },

  };
}
