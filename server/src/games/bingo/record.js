// What a finished match adds to the numbers of everybody who played in it (platform/gameStore.js). The match itself isn't kept.

/** `lines`: how many, or which ones. `wonIn`: after how many numbers, for whoever had BINGO. */
export const numbers = ({ lines, own, wonIn }) => ({ lines: Array.isArray(lines) ? lines.length : lines, own, 'min:wonIn': wonIn });

export function tally({ result: { reason, winnerIds, calls, standings } }) {
  return standings.map(({ userId, rank, lines, own }) => ({ userId, rank, score: lines, stats: numbers({ lines, own, wonIn: reason === 'bingo' && winnerIds.includes(userId) ? calls : undefined }) }));
}
