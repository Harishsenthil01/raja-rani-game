// What a finished match adds to the numbers of everybody who played in it (platform/gameStore.js). The match itself isn't kept.

/** `favourite`: the name of the stat somebody called most often. */
export const numbers = ({ won, calls, callsWon, peak, biggest, favourite }) => ({ won, calls, callsWon, 'max:peak': peak, 'max:biggest': biggest, ...(favourite && { [`called:${favourite}`]: 1 }) });

export const tally = (match) => match.result.standings.map(({ userId, rank, cards, favourite, ...stats }) => ({
  userId, rank, score: cards, stats: numbers({ ...stats, favourite: match.attributes.find((a) => a.key === favourite)?.name }),
}));
