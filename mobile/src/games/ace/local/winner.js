// COPY of server/src/games/ace/winner.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: when the match is over, and who has won it.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

import { penaltyCards, reachedLimit } from './penalty.js';

/**
 * What a lost round means for its loser and for the match. Losing alone puts nobody out: that only
 * happens if the host has set a limit.
 *   out   the loser may not go on
 *   ends  why the match is over after this round, or null
 */
export function afterRound({ config, round, stillIn, loserId, penalties }) {
  const hit = stillIn.includes(loserId) && reachedLimit(penaltyCards(penalties[loserId]), config);
  const out = hit && config.atLimit === 'out';
  const left = stillIn.length - (out ? 1 : 0);
  if (hit && config.atLimit === 'end') return { out, ends: 'limit' };
  if (left < 2) return { out, ends: 'last_player' };
  if (round >= config.rounds) return { out, ends: 'rounds' };
  return { out, ends: null };
}

/**
 * Everyone from first to last. Those still in come first: the fewest penalty cards wins, then the most
 * rounds won, and if that is the same too they share the place. Then whoever went out, the last one first,
 * and at the end whoever left.
 */
export function standings({ seats, out, penalties, won }) {
  const gone = new Map(out.map((o, i) => [o.userId, { ...o, order: i }]));
  const rows = seats.map((userId) => {
    const o = gone.get(userId);
    return { userId, penalties: penalties[userId].length, won: won[userId], out: o?.why ?? null, order: o?.order ?? -1 };
  });
  const group = (r) => (r.out === null ? 0 : r.out === 'limit' ? 1 : 2);
  const compare = (a, b) => group(a) - group(b) || (group(a) ? b.order - a.order : a.penalties - b.penalties || b.won - a.won);
  rows.sort(compare);
  let rank = 0;
  return rows.map(({ order, ...r }, i) => {
    if (i === 0 || compare(rows[i - 1], rows[i]) !== 0) rank = i + 1;
    return { ...r, rank };
  });
}
