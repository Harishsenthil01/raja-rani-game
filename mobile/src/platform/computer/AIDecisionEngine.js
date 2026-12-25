/** Asks a game's adapter for a move, and makes sure that what comes back is one the rules allow. */
import { pick } from './GameSpecificAIAdapter.js';

export function decide(adapter, { view, me, memory, level, extra, rng = Math.random }) {
  const legal = adapter.legal(view, me);
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  try {
    const move = adapter.choose({ view, me, legal, memory, level, extra, rng });
    if (legal.includes(move)) return move;
    console.warn('A computer wanted a move that is not allowed, so it plays another one.');
  } catch (e) {
    console.warn('A computer could not decide, so it plays anything:', e?.message);
  }
  return pick(legal, rng);
}
