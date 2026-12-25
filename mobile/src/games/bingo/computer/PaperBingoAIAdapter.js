/**
 * How the computer plays Paper Bingo. It has a sheet of its own and sees only that one. Of the others it
 * knows how many lines they have, as everybody does.
 *
 *   easy    calls any number that is still free
 *   medium  fills up one line at a time: the one that is nearly full
 *   hard    looks for the lines that win with the fewest numbers altogether, and calls what helps most of them
 */
import { GameSpecificAIAdapter, best, pick } from '../../../platform/computer/GameSpecificAIAdapter.js';
import { linesOn } from '../local/grid.js';

const bits = (x) => {
  let n = 0;
  for (let v = x; v; v &= v - 1) n++;
  return n;
};
const SLACK = 1; // plans that need one number more than the best one count too, but less

export class PaperBingoAIAdapter extends GameSpecificAIAdapter {
  legal(view, me) {
    if (view.phase !== 'choose' || view.callerId !== me) return [];
    return Array.from({ length: view.mode.numbers }, (_, i) => i + 1).filter((n) => !view.called.includes(n));
  }

  choose({ view, legal, level, rng }) {
    if (level === 'easy') return pick(legal, rng);
    const { size, letters } = view.mode;
    const { grid } = view.mine;
    const done = new Set(view.called);
    const open = linesOn(size).map((places) => places.filter((i) => !done.has(grid[i])));
    const onSheet = legal.filter((n) => grid.includes(n));
    if (!onSheet.length) return pick(legal, rng);

    if (level === 'medium') {
      const unfinished = open.filter((places) => places.length);
      return grid[pick(best(unfinished, (places) => -places.length, rng), rng)];
    }
    // What a number does for the lines it is on: the fewer are missing, the more it is worth.
    const nearness = (n) => open.reduce((sum, places) => sum + (places.some((i) => grid[i] === n) ? 4 ** (size - places.length) : 0), 0);

    // Every plan is a choice of as many lines as it takes to win. One bit for every place on the sheet, in two
    // halves, says which numbers a plan still needs. Lines that miss little come first, and among equal ones the
    // diagonals and then rows and columns by turns, because lines that cross share a number. So a good plan is
    // found at once, and everything that can't be as good any more is left out: 8 × 8 has 43,758 plans.
    const order = (line) => (line >= size * 2 ? line - size * 2 : 2 + (line % size) * 2 + (line >= size ? 1 : 0));
    const half = (places, from) => places.reduce((m, i) => (i >= from && i < from + 32 ? m | (1 << (i - from)) : m), 0);
    const masks = open.map((places, line) => ({ places, line })).sort((a, b) => a.places.length - b.places.length || order(a.line) - order(b.line)).map(({ places }) => [half(places, 0), half(places, 32)]);
    let fewest = Infinity;
    let plans = [];
    const plan = (from, left, low, high) => {
      const count = bits(low) + bits(high);
      if (count > fewest + SLACK) return;
      if (!left) {
        if (count < fewest) {
          fewest = count;
          plans = plans.filter((p) => p.count <= fewest + SLACK);
        }
        plans.push({ count, low, high });
        return;
      }
      for (let i = from; i <= masks.length - left; i++) plan(i + 1, left - 1, low | masks[i][0], high | masks[i][1]);
    };
    plan(0, letters.length, 0, 0);
    const worth = new Map(onSheet.map((n) => [n, 0]));
    const spots = onSheet.map((n) => { const i = grid.indexOf(n); return { n, low: i < 32 ? 1 << i : 0, high: i < 32 ? 0 : 1 << (i - 32) }; });
    for (const p of plans) for (const x of spots) if ((p.low & x.low) || (p.high & x.high)) worth.set(x.n, worth.get(x.n) + 0.3 ** (p.count - fewest));
    return best(onSheet, (n) => worth.get(n) * (1 + nearness(n) / 1e6), rng);
  }
}
