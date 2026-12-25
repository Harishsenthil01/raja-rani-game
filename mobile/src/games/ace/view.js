/** Small questions about a match, asked by several parts of the screen. */
import { suitOf } from './local/deck';

/** The suit everyone has to follow, or null. */
export const leadOf = (match) => (match.table.length ? suitOf(match.table[0].card) : null);
/** Who plays in this turn round the table, in order: those who have, and those still to come. */
export function lineUp(match) {
  const { seats, table, counts, leaderId, out } = match;
  if (leaderId === null) return [];
  const from = seats.indexOf(leaderId);
  const round = [...seats.slice(from), ...seats.slice(0, from)];
  const played = new Set(table.map((x) => x.userId));
  return round.filter((id) => played.has(id) || (counts[id] > 0 && !out.some((o) => o.userId === id)));
}
