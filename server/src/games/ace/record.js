// What a finished match adds to the numbers of everybody who played in it (platform/gameStore.js). The match itself isn't kept.

/** `penalties`: how many penalty cards, or for which rounds. `clean` counts the matches without one. */
export function numbers({ rounds, won, lost, penalties, cuts, piles, taken, most }) {
  return { rounds, won, lost, clean: (Array.isArray(penalties) ? penalties.length : penalties) ? 0 : 1, cuts, piles, taken, 'max:most': most };
}

export const tally = (match) => match.result.standings.map(({ userId, rank, penalties, ...stats }) => ({ userId, rank, score: penalties, stats: numbers({ ...stats, penalties }) }));
