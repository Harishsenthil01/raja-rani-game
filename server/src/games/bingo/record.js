// What is kept of a match for the history. The app runs a copy of this file for Pass & Play, so a match
// on one phone is kept in the same form as an online one: after a change, run `npm run copy-rules`.

/** One call. `entry` is a line of the match's log. Its place in the match is saved next to it as `number`. */
export function roundRecord(match, entry) {
  const { round, callerId, number, cause, gained, winners } = entry;
  return { round, callerId, called: number, cause, gained: Object.fromEntries(Object.entries(gained).map(([id, lines]) => [id, lines.length])), winners };
}

/** The end of a finished match, with every player's sheet. Only some of it may be shown: see seenBy. */
export function finalRecord(match) {
  const { reason, winnerId, winnerIds, rounds, calls, standings } = match.result;
  return {
    rounds,
    winnerId,
    result: { reason, winnerIds, calls, order: match.seats, starterId: match.starterId, called: match.called, mode: match.mode },
    players: standings.map(({ userId, rank, lines, ...stats }) => ({
      userId,
      rank,
      score: lines,
      stats: { ...stats, grid: match.grids[userId], lines: match.lines[userId], ...(reason === 'bingo' && winnerIds.includes(userId) && { wonIn: calls }) },
    })),
  };
}

/** A finished match as one player may see it: with their own sheet and the winner's, and nobody else's. */
export function seenBy(match, userId) {
  const open = new Set([userId, ...(match.result?.winnerIds ?? [])]);
  const cover = (p) => {
    if (open.has(p.user_id) || !p.stats) return p;
    const { grid, lines, ...stats } = p.stats;
    return { ...p, stats };
  };
  return { ...match, players: match.players.map(cover) };
}
