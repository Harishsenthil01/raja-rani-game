// COPY of server/src/games/bingo/grid.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// A player's sheet: writing the numbers in, checking it, and finding the lines that are complete.
// Pure functions that work for any size, from 5 x 5 with the numbers 1 to 25 up to 8 x 8 with 1 to 64.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

import { randomInt } from './host.js';

export function shuffle(list, rng = randomInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const numbersOf = ({ numbers }) => Array.from({ length: numbers }, (_, i) => i + 1);

/** One sheet, row by row. No number is on it twice. */
export const makeGrid = (mode, rng = randomInt) => shuffle(numbersOf(mode), rng).slice(0, mode.size * mode.size);

/** A random sheet that is unlike all of `others`. */
export function makeOther(others, mode, rng = randomInt) {
  let grid = makeGrid(mode, rng);
  // As good as impossible, but simple to rule out: every number moves along by one place.
  while (others.some((g) => g.length === grid.length && g.every((n, i) => n === grid[i]))) grid = [...grid.slice(1), grid[0]];
  return grid;
}

/** A sheet for every player, and never two alike. */
export function makeGrids(ids, mode, rng = randomInt) {
  const grids = {};
  for (const id of ids) grids[id] = makeOther(Object.values(grids), mode, rng);
  return grids;
}

/**
 * A sheet somebody fills in themselves: `places` are the boxes in the order they were tapped. The first one
 * gets the 1, the next one the 2, and so on. Boxes that are still empty hold null.
 */
export function gridFrom(places, { size }) {
  const grid = Array(size * size).fill(null);
  places.forEach((place, i) => { grid[place] = i + 1; });
  return grid;
}

/** True for a complete sheet: a number in every box, each one from the range of this size, and none twice. */
export function isSheet(grid, { size, numbers }) {
  return Array.isArray(grid) && grid.length === size * size && new Set(grid).size === grid.length
    && Array.from(grid).every((n) => Number.isInteger(n) && n >= 1 && n <= numbers);
}

const known = new Map();

/** Every line on a sheet, as places in the grid: the rows, the columns, then the two diagonals. 5 x 5 has 12. */
export function linesOn(size) {
  if (!known.has(size)) {
    const at = Array.from({ length: size }, (_, i) => i);
    known.set(size, [
      ...at.map((row) => at.map((col) => row * size + col)),
      ...at.map((col) => at.map((row) => row * size + col)),
      at.map((i) => i * size + i),
      at.map((i) => i * size + size - 1 - i),
    ]);
  }
  return known.get(size);
}

export const lineKind = (line, size) => (line < size ? 'row' : line < size * 2 ? 'column' : 'diagonal');

/** The lines of a sheet whose numbers have all been called. */
export function fullLines(grid, called, size) {
  const done = new Set(called);
  return linesOn(size).flatMap((places, line) => (places.every((i) => done.has(grid[i])) ? [line] : []));
}
