/** How long the table shows a move, in ms: an arrow flies to the accused, lands, and everybody sees what came of it. */
export const ARROW_MS = 600;
export const MOVE_MS = { correct: 1600, forced: 1600, giveup: 1600, timeout: 1600, wrong: 2000, late: 2300 };

/** How long the table needs for what has happened in the last turn: with too many wrong guesses that is two things. */
export function showing(log) {
  const last = log.at(-1);
  const before = last?.kind === 'giveup' ? MOVE_MS[log.at(-2)?.kind] ?? 0 : 0;
  return (MOVE_MS[last?.kind] ?? 0) + before;
}
