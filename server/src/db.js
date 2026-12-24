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
    createUser(username, passwordHash) {
      return one(
        'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, created_at',
        [username, passwordHash],
      );
    },
    findUserByName(username) {
      return one('SELECT * FROM users WHERE lower(username) = lower($1)', [username]);
    },
    getUser(id) {
      return one('SELECT id, username, saved_config, created_at FROM users WHERE id = $1', [id]);
    },
    /** Which of these accounts still exist. */
    async existingUsers(ids) {
      return new Set((await many('SELECT id FROM users WHERE id = ANY($1::int[])', [ids])).map((r) => r.id));
    },
    renameUser(id, username) {
      return one('UPDATE users SET username = $2 WHERE id = $1 RETURNING id, username, created_at', [id, username]);
    },
    /** Removes the account and, through the foreign keys, its scores. */
    deleteUser(id) {
      return query('DELETE FROM users WHERE id = $1', [id]);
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

    // ---- games & history
    async createGame({ roomCode, hostId, config, totalRounds, players }) {
      // One statement, so a failure never leaves a half-saved game behind.
      const g = await one(
        `WITH g AS (INSERT INTO games (room_code, host_id, config, total_rounds) VALUES ($1, $2, $3, $4) RETURNING id),
              p AS (INSERT INTO game_players (game_id, user_id, username)
                    SELECT g.id, u.id, x.username FROM g, jsonb_to_recordset($5::jsonb) AS x("userId" int, username text)
                      JOIN users u ON u.id = x."userId")
         SELECT id FROM g`,
        [roomCode, hostId, JSON.stringify(config), totalRounds, JSON.stringify(players.map(({ userId, username }) => ({ userId, username })))],
      );
      return g.id;
    },
    addGamePlayer(gameId, { userId, username }) {
      return query(
        'INSERT INTO game_players (game_id, user_id, username) SELECT $1::int, u.id, $3::text FROM users u WHERE u.id = $2::int ON CONFLICT DO NOTHING',
        [gameId, userId, username],
      );
    },
    async saveRound(gameId, roundNumber, results, totals) {
      for (const r of results) {
        await query(
          `INSERT INTO round_results (game_id, round_number, user_id, role_name, role_index, role_amount, penalty, earned, correct, wrong)
           SELECT $1::int,$2::int,u.id,$4::text,$5::int,$6::int,$7::int,$8::int,$9::int,$10::int
             FROM users u WHERE u.id = $3::int ON CONFLICT DO NOTHING`,
          [gameId, roundNumber, r.userId, r.roleName, r.roleIndex, r.roleAmount, r.penalty, r.earned, r.correct, r.wrong],
        );
      }
      for (const [userId, total] of Object.entries(totals)) {
        await query('UPDATE game_players SET total = $3 WHERE game_id = $1 AND user_id = $2', [gameId, Number(userId), total]);
      }
      await query('UPDATE games SET rounds_played = $2 WHERE id = $1', [gameId, roundNumber]);
    },
    async finishGame(gameId, standings) {
      for (const s of standings) {
        await query('UPDATE game_players SET total = $3, rank = $4 WHERE game_id = $1 AND user_id = $2', [gameId, s.userId, s.total, s.rank]);
      }
      const winner = standings.find((s) => s.rank === 1);
      await query('UPDATE games SET ended_at = now(), winner_id = (SELECT id FROM users WHERE id = $2) WHERE id = $1', [gameId, winner?.userId ?? null]);
    },

    listGames(userId, limit = 50) {
      return many(
        `SELECT g.id, g.room_code, g.total_rounds, g.rounds_played, g.started_at, g.ended_at,
                me.total AS my_total, me.rank AS my_rank,
                w.username AS winner_name, w.total AS winner_total,
                (SELECT count(*)::int FROM game_players x WHERE x.game_id = g.id) AS player_count
           FROM game_players me
           JOIN games g ON g.id = me.game_id
      LEFT JOIN game_players w ON w.game_id = g.id AND w.user_id = g.winner_id
          WHERE me.user_id = $1 AND g.rounds_played > 0
       ORDER BY g.started_at DESC
          LIMIT $2`,
        [userId, limit],
      );
    },
    async getGame(gameId, userId) {
      const member = await one('SELECT 1 AS x FROM game_players WHERE game_id = $1 AND user_id = $2', [gameId, userId]);
      if (!member) return null;
      const game = await one(
        `SELECT g.id, g.room_code, g.config, g.total_rounds, g.rounds_played, g.started_at, g.ended_at, g.winner_id,
                h.username AS host_name
           FROM games g LEFT JOIN users h ON h.id = g.host_id WHERE g.id = $1`,
        [gameId],
      );
      const players = await many(
        'SELECT user_id, username, total, rank FROM game_players WHERE game_id = $1 ORDER BY rank NULLS LAST, total DESC',
        [gameId],
      );
      const rounds = await many(
        `SELECT round_number, user_id, role_name, role_index, role_amount, penalty, earned
           FROM round_results WHERE game_id = $1 ORDER BY round_number, role_index`,
        [gameId],
      );
      return { ...game, players, rounds };
    },

    async profile(userId) {
      const totals = await one(
        `SELECT count(DISTINCT gp.game_id)::int AS games,
                count(DISTINCT gp.game_id) FILTER (WHERE g.ended_at IS NOT NULL)::int AS finished,
                count(DISTINCT gp.game_id) FILTER (WHERE gp.rank = 1 AND g.ended_at IS NOT NULL)::int AS wins,
                coalesce(max(gp.total) FILTER (WHERE g.ended_at IS NOT NULL), 0)::int AS best_game
           FROM game_players gp JOIN games g ON g.id = gp.game_id
          WHERE gp.user_id = $1 AND g.rounds_played > 0`,
        [userId],
      );
      const rounds = await one(
        `SELECT count(*)::int AS rounds, coalesce(sum(earned), 0)::int AS earned,
                coalesce(max(earned), 0)::int AS best_round,
                coalesce(sum(correct), 0)::int AS correct, coalesce(sum(wrong), 0)::int AS wrong,
                coalesce(sum(penalty), 0)::int AS penalties
           FROM round_results WHERE user_id = $1`,
        [userId],
      );
      const roles = await many(
        `SELECT role_name, min(role_index)::int AS role_index, count(*)::int AS times
           FROM round_results WHERE user_id = $1 GROUP BY role_name ORDER BY min(role_index), role_name`,
        [userId],
      );
      const winRate = totals.finished ? Math.round((totals.wins / totals.finished) * 100) : 0;
      return { ...totals, win_rate: winRate, ...rounds, roles };
    },
  };
}
