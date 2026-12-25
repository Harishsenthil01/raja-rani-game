import { groupIN } from '../../lib/format';

/** Other ways to write a value, by the `format` of its stat. A game that has them adds them here (games/cricket/figures.js). */
export const WRITERS = {};

/** 73 → 6'1" */
export function feet(n) {
  const total = Math.round(n * 10) / 10;
  const f = Math.floor(total / 12);
  return `${f}'${Math.round((total - f * 12) * 10) / 10}"`;
}
export const number = (n) => {
  const [, decimals] = String(n).split('.');
  return `${groupIN(n)}${decimals ? `.${decimals}` : ''}`;
};
/** A stat's value and unit. A mark like " sits right on the number; a word like lbs is printed smaller. `none`: what a card without the value says. */
export function statParts({ format, unit = '', none = '–' }, value) {
  if (value === null || value === undefined) return [none, ''];
  if (format === 'feet') return [feet(value), ''];
  if (WRITERS[format]) return [WRITERS[format](value), ''];
  return /^[a-z]/i.test(unit) ? [number(value), unit] : [`${number(value)}${unit}`, ''];
}
export const statText = (attr, value) => statParts(attr, value).filter(Boolean).join(' ');
/** How many cards one match is played with: at most what a match takes, or the host's smaller choice. */
export const deckSize = (config, cards, limits) => Math.min(cards, config.cardLimit || Infinity, limits?.maxDeck ?? 48);

export const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
