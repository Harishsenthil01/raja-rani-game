// What is kept of a match for the history. Plain data that can be read without the cards, which may
// be edited or deleted later. The app runs a copy of this file for Pass & Play, so a match on one
// phone is kept in the same form as an online one: after a change, run `npm run copy-rules`.

/** One comparison. `entry` is a line of the match's log. */
export function roundRecord(match, entry) {
  const attr = match.attributes.find((a) => a.key === entry.stat);
  return {
    round: entry.round,
    tieBreak: entry.tieBreak,
    callerId: entry.callerId,
    stat: attr.name,
    unit: attr.unit,
    format: attr.format,
    cause: entry.cause,
    winnerId: entry.winnerId,
    by: entry.by,
    tied: entry.tied,
    collected: entry.collected,
    pot: entry.pot,
    plays: entry.plays.map((p) => ({ userId: p.userId, card: match.cards[p.cardId].name, value: p.value })),
  };
}

/** The end of a finished match. */
export function finalRecord(match) {
  const { reason, winnerId, winnerIds, rounds, standings } = match.result;
  const statName = (key) => match.attributes.find((a) => a.key === key)?.name ?? null;
  return {
    rounds,
    winnerId,
    result: { reason, winnerIds, total: match.total, winnerCards: winnerId ? match.decks[winnerId].map((id) => match.cards[id].name) : [] },
    players: standings.map(({ userId, rank, cards, ...stats }) => ({ userId, rank, score: cards, stats: { ...stats, favourite: statName(stats.favourite) } })),
  };
}
