/** Makes the computers for a match: each with a number, a name and a face. */
import { inEvery, tr } from '../language/LanguageManager.js';

/** The colour of each face, far enough apart that no two in a company look alike. */
const HUES = [165, 265, 35, 205, 330, 95, 12, 295, 185];

/** The player who holds the phone. The computers follow. */
export const ME = 1;

export function createComputers(count, rng = Math.random) {
  const names = tr('computer.names').split(',');
  // A different company every time, but no name twice.
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return Array.from({ length: count }, (_, i) => ({ id: ME + 1 + i, name: tr('computer.named', { name: names[i % names.length] }), computer: true, hue: HUES[i % HUES.length] }));
}

/** Only the name of a computer, without the word for "computer", where there is little room for it. In whichever language it was made. */
export function shortName(name) {
  for (const pattern of inEvery('computer.named')) {
    const [before, after] = pattern.split('{name}');
    if (name.length > before.length + after.length && name.startsWith(before) && name.endsWith(after)) return name.slice(before.length, name.length - after.length);
  }
  return name;
}

/** What a table or a record says about a player: people have only a name. */
export const faceOf = ({ name, computer, hue }) => ({ name, computer: !!computer, ...(computer && { hue }) });
