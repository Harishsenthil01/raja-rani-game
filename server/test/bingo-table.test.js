// Paper Bingo's table (mobile/src/games/bingo/layout.js): everything has its place on every screen, for every
// number of players, and nothing lies on anything else.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let layout;
before(async () => {
  if (missing) return;
  await phoneCode({ sqlite: () => openSqlite(':memory:') });
  layout = await import(app('games/bingo/layout.js'));
});

// Wide and high, in points: small and large phones, upright and sideways, a tablet and a window on a computer.
const SCREENS = [[320, 640], [360, 640], [360, 740], [375, 667], [393, 852], [411, 914], [600, 960], [820, 1180], [897, 1225], [640, 320], [667, 375], [740, 360], [760, 360], [852, 393], [914, 411], [1180, 820], [1280, 720]];
const MODES = [{ size: 5, numbers: 25 }, { size: 6, numbers: 36 }, { size: 7, numbers: 49 }, { size: 8, numbers: 64 }];

const apart = (a, b) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
const inside = (r, W, H) => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= W + 0.5 && r.y + r.h <= H + 0.5;

for (const mode of MODES) {
  test(`${mode.size} × ${mode.size}: nothing overlaps or leaves the screen, with 2 to 8 players`, opts, () => {
    for (const [W, H] of SCREENS) {
      for (let others = 1; others <= 7; others++) {
        const t = layout.tableLayout(W, H, { others, ...mode });
        assert.equal(t.seats.length, others, 'everyone has a seat');
        const places = Object.entries({ sheet: t.sheet, note: t.note, say: t.say, pad: t.pad, caption: t.caption, ...Object.fromEntries(t.seats.map((r, i) => [`seat ${i + 1}`, r])) });
        const where = `${W} × ${H}, ${others + 1} players`;
        for (const [name, r] of places) assert.ok(inside(r, W, H) && r.w > 0 && r.h > 0, `${where}: ${name} is outside the screen ${JSON.stringify(r)}`);
        places.forEach(([a, ra], i) => places.slice(i + 1).forEach(([b, rb]) => assert.ok(apart(ra, rb), `${where}: ${a} and ${b} overlap ${JSON.stringify([ra, rb])}`)));
        const slips = Array.from({ length: mode.numbers }, (_, i) => layout.slipRect(t, i + 1));
        for (const [i, r] of slips.entries()) assert.ok(inside(r, W, H), `${where}: the slip ${i + 1} is outside the screen`);
        const last = layout.cellRect(t, mode.size, mode.numbers - 1);
        assert.ok(last.x + last.w <= t.sheet.x + t.sheet.w && last.y + last.h <= t.sheet.me.y, `${where}: the numbers stay on the sheet, over the name`);
      }
    }
  });
}

// Phones turn sideways for a match, so upright is only seen in a browser window. A number can be tapped on
// the slips and on the sheet: at least one of the two is a comfortable size.
test('5 × 5: the numbers are large enough to tap', opts, () => {
  for (const [W, H] of SCREENS) {
    for (let others = 1; others <= 7; others++) {
      const t = layout.tableLayout(W, H, { others, ...MODES[0] });
      const slip = Math.min(t.slip.w, t.slip.h);
      const where = `${W} × ${H}, ${others + 1} players: a slip is ${slip.toFixed()}, a box on the sheet ${t.sheet.cell}`;
      assert.ok(Math.max(slip, t.sheet.cell) >= (W > H ? 36 : 29) && Math.min(slip, t.sheet.cell) >= 25, where);
    }
  }
});

test('bigger sheets, played sideways on a phone: a box or a slip is still wide enough for a finger', opts, () => {
  for (const [W, H] of SCREENS.filter(([w, h]) => w > h)) {
    for (let others = 1; others <= 7; others++) {
      for (const mode of MODES.slice(1)) {
        const t = layout.tableLayout(W, H, { others, ...mode });
        const most = Math.max(Math.min(t.slip.w, t.slip.h), t.sheet.cell);
        assert.ok(most >= (H < 350 ? 22 : 27), `${W} × ${H}, ${others + 1} players, ${mode.size} × ${mode.size}: ${most.toFixed(1)}`);
      }
    }
  }
});
