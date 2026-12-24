// Card sets: what a valid set, stat and card look like. Used by the card manager and the game,
// so nothing about the number of cards or the stats on them is fixed in code.

import { PlayError } from '../../platform/errors.js';

export const CARD_LIMITS = {
  setsPerUser: 12,
  cardsPerSet: 250, // a copy of the built-in 200 still has room for your own
  attributes: { min: 2, max: 8 },
  photoBytes: 400 * 1024,
  photosPerUser: 200,
};

/** Drawn portraits a card can use when it has no photo. */
export const LOOKS = ['short', 'longhair', 'bald', 'goatee', 'longbeard', 'cap', 'hat', 'bandana', 'mask', 'luchador', 'flattop', 'waves', 'curls', 'blond', 'mullet', 'slick', 'braids'];

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const colour = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : fallback);

export function cleanSetInfo(raw) {
  const name = text(raw?.name, 40);
  if (name.length < 2) throw new PlayError('Give the card set a name.');
  return { name, description: text(raw?.description, 140) };
}

/** Stats printed on every card of a set. `key` ties a stat to its values, so renaming keeps them. */
export function cleanAttributes(raw) {
  const { min, max } = CARD_LIMITS.attributes;
  if (!Array.isArray(raw) || raw.length < min || raw.length > max) throw new PlayError(`A card set needs ${min} to ${max} stats.`);
  const keys = new Set();
  const names = new Set();
  return raw.map((a) => {
    const name = text(a?.name, 14);
    if (!name) throw new PlayError('Every stat needs a name.');
    if (names.has(name.toLowerCase())) throw new PlayError(`There are two stats called ${name}.`);
    names.add(name.toLowerCase());
    let key = /^[a-z][a-z0-9_]{0,23}$/.test(String(a?.key ?? '')) ? a.key : name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 20) || 'stat';
    for (let base = key, i = 2; keys.has(key); i++) key = `${base}_${i}`;
    keys.add(key);
    return { key, name, unit: text(a?.unit, 6), better: a?.better === 'low' ? 'low' : 'high', format: a?.format === 'feet' ? 'feet' : 'number' };
  });
}

export function cleanStats(raw, attributes) {
  const stats = {};
  for (const a of attributes) {
    const v = raw?.[a.key];
    if (v === null || v === undefined || v === '') {
      stats[a.key] = null;
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 999_999) throw new PlayError(`${a.name} must be a number from 0 to 999,999.`);
    stats[a.key] = Math.round(n * 100) / 100;
  }
  return stats;
}

/** A card somebody added. Only the original cards have a photo that comes with the app (`art.stock`). */
export function cleanCard(raw, attributes) {
  const name = text(raw?.name, 28);
  if (name.length < 2) throw new PlayError('Give the card a name.');
  const stats = cleanStats(raw?.stats, attributes);
  const enabled = raw?.enabled !== false;
  if (enabled && attributes.every((a) => stats[a.key] === null)) throw new PlayError('Fill in at least one stat, or switch the card off.');
  return {
    name,
    subtitle: text(raw?.subtitle, 36),
    stats,
    enabled,
    art: {
      look: LOOKS.includes(raw?.art?.look) ? raw.art.look : 'short',
      tone: colour(raw?.art?.tone, '#2a78c2'),
      accent: colour(raw?.art?.accent, '#ffb52e'),
    },
  };
}

/** The real type of an uploaded photo, read from its first bytes (the sender's label isn't trusted). */
export function photoType(bytes) {
  if (!bytes || bytes.length < 16) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}
