// The 200 original WWE cards are fixed. This fails if a name, number or photo among them changes.
// New cards go after them, so they don't affect it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUILT_IN } from '../src/games/wwe/superstars.js';

const first = BUILT_IN.cards.slice(0, 200);
const photos = fileURLToPath(new URL('../../mobile/assets/wrestlers/', import.meta.url));
const print = (parts) => parts.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex');

test('the 200 original cards are as they were made', () => {
  assert.equal(print([JSON.stringify([BUILT_IN.attributes, first])]), '2d69a736c61b97550aa9568586e767d0a1335ff9b84149e38963c28a88bc86bd');
});

test('every card has a number, a name and a photo of its own', () => {
  for (const pick of [(c) => c.no, (c) => c.name, (c) => c.art.stock]) assert.equal(new Set(BUILT_IN.cards.map(pick)).size, BUILT_IN.cards.length);
});

test('their photos are as they were made', { skip: !existsSync(photos) && 'mobile app not present' }, () => {
  assert.equal(print(first.map((c) => readFileSync(`${photos}${c.art.stock}.jpg`))), '8987fdd942ac8c2bf5f882355dd3e2de26ffce3007b7eb5adbc1950c82ac3854');
});
