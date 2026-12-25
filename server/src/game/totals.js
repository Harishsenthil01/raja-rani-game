// What Raja Rani adds up for every player. A game itself isn't kept once it is over.
import { createGameStore } from '../platform/gameStore.js';

/** The numbers of one player in some rounds: [{ roleName, roleIndex, earned, correct, wrong, penalty }] */
function numbers(rounds) {
  const sum = (key) => rounds.reduce((n, r) => n + (Number(r[key]) || 0), 0);
  const roles = {};
  for (const r of rounds) { const key = `role:${r.roleIndex}:${r.roleName}`; roles[key] = (roles[key] ?? 0) + 1; }
  return { rounds: rounds.length, earned: sum('earned'), correct: sum('correct'), wrong: sum('wrong'), penalties: sum('penalty'), 'max:round': Math.max(0, ...rounds.map((r) => r.earned)), ...roles };
}

export function createRajaTotals(sql) {
  const saved = createGameStore(sql, 'raja-rani');
  return {
    /** A game is over. `finished` counts those that were played to an end: a few from before December 2026 weren't. */
    add({ history, standings }) {
      return saved.add(standings.map(({ userId, rank, total }) => ({ userId, rank, score: total, stats: { finished: 1, ...numbers(history.flatMap((h) => h.results.filter((r) => r.userId === userId))) } })));
    },

    async profile(userId) {
      const { played, wins, best, stats } = await saved.totals(userId);
      const finished = stats.finished ?? 0;
      return {
        games: played, finished, wins, best_game: best, win_rate: finished ? Math.round((wins / finished) * 100) : 0,
        rounds: stats.rounds ?? 0, earned: stats.earned ?? 0, best_round: stats['max:round'] ?? 0, correct: stats.correct ?? 0, wrong: stats.wrong ?? 0, penalties: stats.penalties ?? 0,
        roles: Object.entries(stats).filter(([k]) => k.startsWith('role:')).map(([k, times]) => { const [, index, ...name] = k.split(':'); return { role_name: name.join(':'), role_index: Number(index), times }; }).sort((a, b) => a.role_index - b.role_index),
      };
    },

    /** Games from the time when every one was kept (see gameStore.js). */
    takeOver: () => saved.takeOver(async () => {
      const games = await sql.many('SELECT gp.user_id, gp.total, gp.rank, g.ended_at FROM game_players gp JOIN games g ON g.id = gp.game_id WHERE g.rounds_played > 0');
      const rounds = await sql.many('SELECT user_id, role_name, role_index, earned, correct, wrong, penalty FROM round_results');
      const of = new Map();
      for (const r of rounds) of.set(r.user_id, [...(of.get(r.user_id) ?? []), { ...r, roleName: r.role_name, roleIndex: r.role_index }]);
      return [
        ...games.map((g) => ({ userId: g.user_id, played: 1, wins: g.ended_at && g.rank === 1 ? 1 : 0, best: g.ended_at ? g.total : 0, stats: { finished: g.ended_at ? 1 : 0 } })),
        ...[...of].map(([userId, list]) => ({ userId, played: 0, wins: 0, best: 0, stats: numbers(list) })),
      ];
    }),
  };
}
