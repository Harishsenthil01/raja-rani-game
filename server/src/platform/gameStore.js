// What is saved for the games on Retro Game: the rooms that are open, and what every player has done, added up. A match
// is not kept once it is over. Every game shares these tables and is told apart by its id, so a new game needs no new ones.

/** How two numbers of the same name go together: under `max:…` the higher one stays, under `min:…` the lower one, all others are added. */
const TOGETHER = `(SELECT coalesce(jsonb_object_agg(k, CASE left(k, 4) WHEN 'max:' THEN greatest(a, b) WHEN 'min:' THEN least(a, b) ELSE coalesce(a, 0) + coalesce(b, 0) END), '{}'::jsonb)
  FROM (SELECT coalesce(o.key, n.key) AS k, o.value::numeric AS a, n.value::numeric AS b FROM jsonb_each_text(t.stats) o FULL JOIN jsonb_each_text(excluded.stats) n ON o.key = n.key) z)`;

/** The same for one player's matches in a list. */
function addUp(all) {
  const sum = {};
  for (const stats of all) {
    for (const [k, v] of Object.entries(stats)) sum[k] = !(k in sum) ? v : k.startsWith('max:') ? Math.max(sum[k], v) : k.startsWith('min:') ? Math.min(sum[k], v) : sum[k] + v;
  }
  return sum;
}
const numbersOnly = (stats) => Object.fromEntries(Object.entries(stats ?? {}).filter(([, v]) => Number.isFinite(v)));

export function createGameStore(sql, game) {
  const { query, one, many } = sql;

  /** One statement: all of it is written, or nothing. `once`: only if this has never been done before. */
  const write = (rows, once) => query(
    `${once ? `WITH first AS (INSERT INTO app_meta (key, value) VALUES ('totals:' || $1, 'done') ON CONFLICT (key) DO NOTHING RETURNING key)` : ''}
     INSERT INTO player_totals AS t (user_id, game, played, wins, best, stats)
     SELECT u.id, $1::text, x.played, x.wins, x.best, x.stats
       FROM jsonb_to_recordset($2::jsonb) AS x("userId" int, played int, wins int, best int, stats jsonb)
       JOIN users u ON u.id = x."userId" AND u.deleted_at IS NULL
      ${once ? 'WHERE EXISTS (SELECT 1 FROM first)' : ''}
     ON CONFLICT (user_id, game) DO UPDATE SET played = t.played + excluded.played, wins = t.wins + excluded.wins, best = greatest(t.best, excluded.best), stats = ${TOGETHER}`,
    [game, JSON.stringify(rows)],
  );

  return {
    // ---- live rooms (snapshot of the state held in memory)
    saveRoom(room) {
      return query(
        `INSERT INTO game_rooms (code, game, host_id, status, state, updated_at) VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (code) DO UPDATE SET host_id = $3, status = $4, state = $5, updated_at = now() WHERE game_rooms.game = $2`,
        [room.code, game, room.hostId, room.status, JSON.stringify(room)],
      );
    },
    deleteRoom(code) {
      return query('DELETE FROM game_rooms WHERE code = $1 AND game = $2', [code, game]);
    },
    async loadRooms(maxAgeHours = 24) {
      await query(`DELETE FROM game_rooms WHERE game = $1 AND updated_at < now() - ($2 || ' hours')::interval`, [game, String(maxAgeHours)]);
      return (await many('SELECT state FROM game_rooms WHERE game = $1', [game])).map((r) => r.state);
    },

    // ---- what everybody has done
    /** A match is over. `players`: [{ userId, rank, score, stats }], where `stats` are the numbers this game adds up. */
    add(players) {
      return write(players.map(({ userId, rank, score, stats }) => ({ userId, played: 1, wins: rank === 1 ? 1 : 0, best: score ?? 0, stats: numbersOnly(stats) })));
    },
    /** { played, wins, winRate, best, stats } */
    async totals(userId) {
      const { played = 0, wins = 0, best = 0, stats = {} } = (await one('SELECT played, wins, best, stats FROM player_totals WHERE user_id = $1 AND game = $2', [userId, game])) ?? {};
      return { played, wins, best, winRate: played ? Math.round((wins / played) * 100) : 0, stats };
    },
    /**
     * Until 25 December 2026 every match was kept. The first time the server starts after that, they are added up as well,
     * so that nobody loses anything. Their records stay in the database untouched. `read`: () → [{ userId, played, wins, best, stats }]
     */
    async takeOver(read) {
      if (await one("SELECT 1 AS done FROM app_meta WHERE key = 'totals:' || $1", [game])) return;
      const people = new Map();
      for (const row of await read()) people.set(row.userId, [...(people.get(row.userId) ?? []), row]);
      const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
      await write([...people].map(([userId, rows]) => ({ userId, played: sum(rows, 'played'), wins: sum(rows, 'wins'), best: Math.max(...rows.map((r) => r.best)), stats: addUp(rows.map((r) => numbersOnly(r.stats))) })), true);
    },
    /** `numbers`: what this game adds up, out of the stats that were kept with a match. */
    oldMatches: (numbers) => async () => (await many(
      'SELECT me.user_id, me.score, me.rank, me.stats FROM match_players me JOIN matches m ON m.id = me.match_id WHERE m.game = $1 AND m.ended_at IS NOT NULL', [game],
    )).map((r) => ({ userId: r.user_id, played: 1, wins: r.rank === 1 ? 1 : 0, best: r.score ?? 0, stats: numbers(r.stats ?? {}) })),
  };
}
