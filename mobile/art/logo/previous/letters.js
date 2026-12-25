/**
 * The Retro Game lettering: each letter is one line (a "skeleton") in a box 100 high. Drawing the
 * same line several times, thinner each time, gives the striped lettering of the logo.
 * [path, width]
 */
export const LETTERS = {
  R: ['M0 100V22A22 22 0 0 1 22 0H36A26 26 0 0 1 36 52H0M34 52 62 100', 62],
  E: ['M58 0H22A22 22 0 0 0 0 22V78A22 22 0 0 0 22 100H58M0 50H48', 58],
  T: ['M0 0H66M33 0V100', 66],
  O: ['M34 0A34 34 0 0 0 0 34V66A34 34 0 0 0 68 66V34A34 34 0 0 0 34 0Z', 68],
  G: ['M66 22A30 30 0 0 0 36 0H34A34 34 0 0 0 0 34V66A34 34 0 0 0 68 66V54H40', 68],
  A: ['M0 100V32A32 32 0 0 1 64 32V100M0 62H64', 64],
  M: ['M0 100V24A22 22 0 0 1 44 24V100M44 24A22 22 0 0 1 88 24V100', 88],
};

/** Lay out a word: returns its letters with their x positions and the total width. */
export function layout(word, gap = 34) {
  let x = 0;
  const letters = [];
  for (const c of word) {
    if (c === ' ') { x += 46; continue; }
    const [d, w] = LETTERS[c];
    letters.push({ d, x });
    x += w + gap;
  }
  return { letters, width: x - gap };
}

/** Outside to inside: colour and line width. */
export const BANDS = [
  ['#0fa3a3', 27],
  ['#ff4f45', 20.500],
  ['#ff9a2e', 14],
  ['#fff1d6', 7],
];
