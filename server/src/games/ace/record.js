// What is kept of a match for the history. The app runs a copy of this file for Pass & Play, so a match
// on one phone is kept in the same form as an online one: after a change, run `npm run copy-rules`.

import { penaltyFor } from './penalty.js';

/** One round. `entry` is a line of the match's log. Its place in the match is saved next to it as `number`. */
export function roundRecord({ round, winnerId, loserId, order, left, laps, out, ends }) {
  return { penalty: penaltyFor(round), winnerId, loserId, order, left, laps, out, ends };
}

/** The end of a finished match. `score` is the number of penalty cards, so a low one is good. */
export function finalRecord(match) {
  const { reason, winnerId, winnerIds, rounds, standings } = match.result;
  return {
    rounds,
    winnerId,
    result: { reason, winnerIds, order: match.seats },
    players: standings.map(({ userId, rank, penalties, ...stats }) => ({ userId, rank, score: penalties, stats: { ...stats, penalties: match.penalties[userId] } })),
  };
}
