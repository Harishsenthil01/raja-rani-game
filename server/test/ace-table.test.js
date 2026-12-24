// Ace in Cards' table (mobile/src/games/ace/layout.js): everything has its place on every screen, for every number
// of players, nothing lies on anything else, and every card of a hand can be read and tapped.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK, sortHand } from '../src/games/ace/deck.js';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let layout;
before(async () => {
  if (missing) return;
  await phoneCode({ sqlite: () => openSqlite(':memory:') });
  layout = await import(app('games/ace/layout.js'));
});

// Wide and high, in points. Phones are sideways during a match; upright is only seen in a browser window.
const SIDEWAYS = [[640, 320], [667, 375], [740, 360], [760, 360], [844, 390], [852, 393], [914, 411], [1024, 768], [1180, 820], [1280, 720]];
const UPRIGHT = [[360, 640], [360, 740], [375, 667], [393, 852], [411, 914], [600, 960], [820, 1180], [897, 1225]];
const SCREENS = [...SIDEWAYS, ...UPRIGHT];

const apart = (a, b) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
const inside = (r, R) => r.x >= R.x - 0.5 && r.y >= R.y - 0.5 && r.x + r.w <= R.x + R.w + 0.5 && r.y + r.h <= R.y + R.h + 0.5;
const show = (r) => JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v) : v));
const each = (fn) => { for (const [W, H] of SCREENS) for (let others = 1; others <= 7; others++) fn(W, H, others, `${W} × ${H}, ${others + 1} players`); };

test('nothing overlaps or leaves the screen, with 2 to 8 players', opts, () => {
  each((W, H, others, where) => {
    const t = layout.tableLayout(W, H, { others });
    assert.equal(t.seats.length, others, 'everyone has a seat');
    const places = Object.entries({ me: t.me, hand: t.hand, say: t.say, trick: t.trick, stake: t.stake, waste: t.waste, ...Object.fromEntries(t.seats.map((r, i) => [`seat ${i + 1}`, r])) });
    for (const [name, r] of places) assert.ok(inside(r, { x: 0, y: 0, w: W, h: H }) && r.w > 0 && r.h > 0, `${where}: ${name} is outside the screen ${show(r)}`);
    places.forEach(([a, ra], i) => places.slice(i + 1).forEach(([b, rb]) => assert.ok(apart(ra, rb), `${where}: ${a} and ${b} overlap ${show([ra, rb])}`)));
    // The buttons and the title lie in the two upper corners.
    const bar = [{ x: 0, y: 0, w: 9 + 36 + 6 + 96, h: layout.TITLE }, { x: W - 9 - 36 * 3 - 12, y: 0, w: 200, h: layout.TITLE }];
    t.seats.forEach((r, i) => bar.forEach((b) => assert.ok(apart(r, b), `${where}: seat ${i + 1} lies under the title bar`)));
    for (const r of t.seats) assert.ok(r.w >= 96 && r.h >= 50, `${where}: a seat is too small ${show(r)}`);
  });
});

test('the cards on the table: in their place, in order, and large enough', opts, () => {
  each((W, H, others, where) => {
    const { trick } = layout.tableLayout(W, H, { others });
    for (let total = 2; total <= others + 1; total++) {
      const p = layout.trickPlaces(trick, total);
      for (let i = 0; i < total; i++) assert.ok(inside(p.at(i), trick), `${where}: card ${i + 1} of ${total} is out of its place ${show([p.at(i), trick])}`);
      assert.ok(total < 2 || p.step >= p.w * 0.29, `${where}: the corners of the cards don’t show`);
      if (W > H) assert.ok(p.w >= 44, `${where}: a card is only ${p.w.toFixed()} wide`);
    }
  });
});

/** Cards in the way a hand holds them: any number, suit by suit. */
const hand = (n, seed) => sortHand([...DECK].sort((a, b) => ((DECK.indexOf(a) * 31 + seed * 17) % 52) - ((DECK.indexOf(b) * 31 + seed * 17) % 52)).slice(0, n));

test('a hand of any size stays in its place, and every card can be read', opts, () => {
  each((W, H, others, where) => {
    const { hand: rect } = layout.tableLayout(W, H, { others });
    for (const n of [1, 2, 5, 7, 10, 13, 18, 26, 34, 42, 52]) {
      const cards = hand(n, others);
      const places = layout.handPlaces(rect, cards);
      assert.deepEqual(places.map((p) => p.card), cards, 'every card once, in order');
      const what = `${where}, ${n} cards`;
      for (const p of places) assert.ok(inside({ x: p.x, y: p.y, w: p.w, h: p.w * 1.5 }, rect), `${what}: ${p.card} is outside ${show([p, rect])}`);
      const strips = places.slice(1).map((p, i) => (p.y === places[i].y ? p.x - places[i].x : Infinity));
      const strip = Math.min(...strips);
      // A hand of 18 is what three players get. More than 30 cards are rare, but still have to work.
      const least = W > H ? (n <= 18 ? 20 : n <= 34 ? 17 : 13) : n <= 18 ? 17 : n <= 34 ? 13 : 9;
      assert.ok(strip >= least, `${what}: only ${strip.toFixed(1)} points of a card show`);
      assert.ok(places[0].w >= (W > H ? 44 : 38), `${what}: a card is only ${places[0].w.toFixed()} wide`);
    }
  });
});
