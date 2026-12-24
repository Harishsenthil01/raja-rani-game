// Saved rooms and finished matches for the games on Retro Game. Every game shares these tables and is
// told apart by its id, so a new game needs no new history tables.

export function createMatchStore(sql, game) {
  const { query, one, many } = sql;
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

    // ---- matches
    async create({ roomCode, hostId, settings, players }) {
      // One statement, so a failure never leaves a match without its players.
      const row = await one(
        `WITH m AS (INSERT INTO matches (game, room_code, host_id, settings) VALUES ($1, $2, $3, $4) RETURNING id),
              p AS (INSERT INTO match_players (match_id, user_id, username, seat)
                    SELECT m.id, u.id, x.username, x.seat FROM m, jsonb_to_recordset($5::jsonb) AS x("userId" int, username text, seat int)
                      JOIN users u ON u.id = x."userId")
         SELECT id FROM m`,
        [game, roomCode, hostId, JSON.stringify(settings), JSON.stringify(players.map(({ userId, username }, seat) => ({ userId, username, seat })))],
      );
      return row.id;
    },
    async saveRound(matchId, number, detail) {
      await query('INSERT INTO match_rounds (match_id, number, detail) VALUES ($1, $2, $3) ON CONFLICT (match_id, number) DO NOTHING', [matchId, number, JSON.stringify(detail)]);
    },
    /** `players`: [{ userId, score, rank, stats }]. */
    async finish(matchId, { rounds, winnerId, result, players }) {
      await query(
        `WITH x AS (SELECT * FROM jsonb_to_recordset($5::jsonb) AS r("userId" int, score int, rank int, stats jsonb)),
              p AS (UPDATE match_players mp SET score = x.score, rank = x.rank, stats = x.stats FROM x WHERE mp.match_id = $1 AND mp.user_id = x."userId")
         UPDATE matches SET rounds = $2, winner_id = (SELECT id FROM users WHERE id = $3), result = $4, ended_at = now() WHERE id = $1`,
        [matchId, rounds, winnerId, JSON.stringify(result), JSON.stringify(players)],
      );
    },
    discard(matchId) {
      return query('DELETE FROM matches WHERE id = $1 AND game = $2 AND ended_at IS NULL', [matchId, game]);
    },

    list(userId, limit = 50) {
      return many(
        `SELECT m.id, m.room_code, m.rounds, m.started_at, m.ended_at, m.result, m.settings,
                me.score AS my_score, me.rank AS my_rank, w.username AS winner_name,
                (SELECT count(*)::int FROM match_players x WHERE x.match_id = m.id) AS player_count
           FROM match_players me
           JOIN matches m ON m.id = me.match_id
      LEFT JOIN match_players w ON w.match_id = m.id AND w.user_id = m.winner_id
          WHERE me.user_id = $1 AND m.game = $2 AND m.ended_at IS NOT NULL
       ORDER BY m.started_at DESC LIMIT $3`,
        [userId, game, limit],
      );
    },
    /** Only for someone who played in it. */
    async get(matchId, userId) {
      const match = await one(
        `SELECT m.* FROM matches m JOIN match_players me ON me.match_id = m.id AND me.user_id = $2 WHERE m.id = $1 AND m.game = $3 AND m.ended_at IS NOT NULL`,
        [matchId, userId, game],
      );
      if (!match) return null;
      const players = await many('SELECT user_id, username, seat, score, rank, stats FROM match_players WHERE match_id = $1 ORDER BY rank NULLS LAST, seat', [matchId]);
      const rounds = await many('SELECT number, detail FROM match_rounds WHERE match_id = $1 ORDER BY number', [matchId]);
      return { ...match, players, rounds: rounds.map((r) => ({ number: r.number, ...r.detail })) };
    },
    /** Finished matches and wins, plus every saved per-player stats object for the game to add up. */
    async totals(userId) {
      const t = await one(
        `SELECT count(*)::int AS played, count(*) FILTER (WHERE me.rank = 1)::int AS wins, coalesce(max(me.score), 0)::int AS best
           FROM match_players me JOIN matches m ON m.id = me.match_id
          WHERE me.user_id = $1 AND m.game = $2 AND m.ended_at IS NOT NULL`,
        [userId, game],
      );
      return { ...t, winRate: t.played ? Math.round((t.wins / t.played) * 100) : 0 };
    },
    async playerStats(userId) {
      return (await many(
        `SELECT me.stats FROM match_players me JOIN matches m ON m.id = me.match_id
          WHERE me.user_id = $1 AND m.game = $2 AND m.ended_at IS NOT NULL AND me.stats IS NOT NULL ORDER BY m.id DESC LIMIT 500`,
        [userId, game],
      )).map((r) => r.stats);
    },
  };
}
