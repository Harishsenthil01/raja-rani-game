import { HALVES, MONTHS, language, ordinal, tr } from '../platform/language';
import { fitIn } from './measure';
import { FONTS } from './type';

// Indian digit grouping (1,00,000) without relying on Intl support in the JS engine.
export function groupIN(n) {
  const s = String(Math.trunc(Math.abs(n)));
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}
export const money = (n) => `${(n ?? 0) < 0 ? '−' : ''}₹${groupIN(n ?? 0)}`;

export { ordinal };

const month = (x) => MONTHS[language()][x.getMonth()];
export const shortDate = (d) => {
  const x = new Date(d);
  return `${x.getDate()} ${month(x)} ${x.getFullYear()}`;
};
export const dateTime = (d) => {
  const x = new Date(d);
  const h = x.getHours();
  return `${x.getDate()} ${month(x)}, ${((h + 11) % 12) + 1}:${String(x.getMinutes()).padStart(2, '0')} ${HALVES[language()][h < 12 ? 0 : 1]}`;
};

// Stable avatar hue per username (same as the web app, so colours match across devices).
export function hueFor(name = '') {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) % 360;
}
/** "All 5 rounds are done." */
export const allDone = (n) => (n === 2 ? tr('raja.bothDone') : tr('raja.allDone', { n }));

/** A size at which `text` fits on one line of `room` points in the font of titles: `size` if it can, smaller for a long name. */
export const fitSize = (text, room, size, { min = 9 } = {}) => fitIn(FONTS.display)(text, room, size, min);
