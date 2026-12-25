// The parts of the Retro Game logo, each on the same grid of 128 × 128 pixels.
import { Art } from './pixels.mjs';

export const SIZE = 128;
export const INK = '#07121f';
/** Outside to inside: the four stripes of Retro Game, also used in the app (platform/theme.js). */
export const STRIPES = ['#0fa3a3', '#ff4f45', '#ff9a2e', '#fff1d6'];

const CORAL = ['#4d1026', '#7d1a30', '#b02a37', '#dc3d3e', '#fb5548', '#ff7a5e', '#ffa384', '#ffd6bb'];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const layer = () => new Art(SIZE, SIZE);
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dither = (x, y) => (BAYER[y & 3][x & 3] + 0.5) / 16 - 0.5;

/* ---------- the console ---------- */
export const CONSOLE = { x: 64, y: 86 };
const roundBox = (x, y, w, h, r) => { const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const melt = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };
/** How far a point is from the edge of the body; negative is inside. */
const body = (x, y) => { const ax = Math.abs(x); return melt(roundBox(x, y, 55, 20, 17), Math.hypot(ax - 38, (y - 13) * 0.95) - 15.5, 9); };

function well(art, cx, cy, r) {
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.hypot(x, y);
    if (d > r - 0.4) continue;
    const edge = d > r - 1.5;
    art.set(cx + x, cy + y, edge ? (y > r * 0.35 ? CORAL[6] : y < -r * 0.2 ? CORAL[0] : CORAL[1]) : y < -r + 4 && d > r - 3.2 ? '#04101a' : '#0b2433');
  }
}
function button(art, cx, cy, [dark, mid, light]) {
  const shape = ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'];
  const at = (dy, c) => shape.forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') art.set(cx - 3 + i, cy - 3 + j + dy, c); }));
  at(2, '#04101a'); at(1, dark); at(0, mid);
  for (const [x, y] of [[-1, -3], [0, -3], [1, -3], [-2, -2], [-3, -1], [-3, 0]]) art.set(cx + x, cy + y, light);
  art.rect(cx - 1, cy - 2, 2, 1, '#ffffff'); art.set(cx - 2, cy - 1, '#ffffff');
}

/** The body with its cross and buttons. The screen is still dark: `screen` lights it. */
export function handheld() {
  const { x: X, y: Y } = CONSOLE, a = layer();
  // the side wall under the face
  a.each((x, y) => { for (let k = 5; k > 0; k--) if (body(x - X, y - Y - k) < 0) return k > 3 ? CORAL[0] : CORAL[1]; return null; });
  a.each((x, y) => {
    const u = x - X, v = y - Y, d = body(u, v);
    if (d >= 0) return null;
    const t = clamp(-d / 13), gx = body(u + 0.5, v) - body(u - 0.5, v), gy = body(u, v + 0.5) - body(u, v - 0.5);
    const tilt = 1 - t, up = Math.sqrt(1 - tilt * tilt * 0.96);
    const light = gx * tilt * -0.34 + gy * tilt * -0.7 + up * 0.62;
    let i = Math.round(1.5 + light * 4.3 - v * 0.022 + dither(x, y) * 0.35);
    if (-d < 1.1) i += gy < -0.2 ? 1 : 0;
    return CORAL[clamp(i, 1, 7)];
  });
  // shine along the top edge
  for (let x = -40; x <= -27; x++) a.set(X + x, Y - 17, '#ffe9d8');
  for (const x of [-24, -23, -20]) a.set(X + x, Y - 17, '#ffe9d8');

  // the cross
  const L = X - 38, B = X + 38, M = Y + 3;
  well(a, L, M, 13);
  const cross = (x, y) => (Math.abs(x) <= 3 && Math.abs(y) <= 9) || (Math.abs(y) <= 3 && Math.abs(x) <= 9);
  for (let y = -10; y <= 12; y++) for (let x = -10; x <= 10; x++) {
    if (cross(x, y)) {
      const top = !cross(x, y - 1), left = !cross(x - 1, y), low = !cross(x, y + 1) || !cross(x + 1, y);
      a.set(L + x, M - 1 + y, top || left ? '#ffffff' : low ? '#e9cfa9' : '#fff1d6');
    } else if (cross(x, y - 1) || cross(x, y - 2)) a.set(L + x, M - 1 + y, '#a77f63');
  }
  for (const [x, y] of [[0, -7], [-1, -6], [0, -6], [1, -6], [0, 7], [-1, 6], [0, 6], [1, 6], [-7, 0], [-6, -1], [-6, 0], [-6, 1], [7, 0], [6, -1], [6, 0], [6, 1]]) a.set(L + x, M - 1 + y, '#d9b88e');
  a.set(L, M - 1, '#d9b88e');

  // four buttons, one for each stripe: the same four dots that lead to the dashboard
  well(a, B, M, 13);
  button(a, B, M - 7, ['#075a63', '#17b5b0', '#7be6d8']);
  button(a, B + 7, M, ['#8c1c30', '#ff5a4a', '#ffb09a']);
  button(a, B, M + 7, ['#a34a10', '#ff9a2e', '#ffd28f']);
  button(a, B - 7, M, ['#a98a68', '#fff1d6', '#ffffff']);

  // the screen, switched off
  a.rect(X - 22, Y - 13, 45, 1, CORAL[1]).rect(X - 23, Y - 12, 47, 28, CORAL[1]).rect(X - 22, Y + 16, 45, 1, CORAL[6]);
  a.rect(X - 21, Y - 12, 43, 28, INK).rect(X - 22, Y - 11, 45, 26, INK);
  a.rect(X - 20, Y - 9, 41, 22, '#0a2630');
  return a.outlined(INK, 2);
}
export const SCREEN = { x: CONSOLE.x - 20, y: CONSOLE.y - 9, w: 41, h: 22 };

/* ---------- letters ---------- */
const BIG = {
  R: ['#####.', '######', '##..##', '##..##', '######', '#####.', '##.##.', '##..##', '##..##'],
  E: ['######', '######', '##....', '#####.', '#####.', '##....', '##....', '######', '######'],
  T: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  O: ['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'],
  G: ['.####.', '######', '##....', '##....', '##.###', '##.###', '##..##', '######', '.####.'],
  A: ['.####.', '######', '##..##', '##..##', '######', '######', '##..##', '##..##', '##..##'],
  M: ['##....##', '###..###', '########', '########', '##.##.##', '##....##', '##....##', '##....##', '##....##'],
};
const SMALL = {
  G: ['.###', '#...', '#...', '#.##', '#..#', '#..#', '.###'],
  A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  E: ['####', '#...', '#...', '###.', '#...', '#...', '####'],
};
export const WORD = { x: 15, y: 32, cell: 3, step: 20 };
const SUNSET = [[8, '#fff1d6', '#ffffff', '#f3d3a0'], [15, '#ffc93f', '#ffe491', '#e59a1c'], [21, '#ff9a2e', '#ffc46f', '#d96a14'], [27, '#ff5f47', '#ff9a7c', '#c5323a']];
const SEA = [[8, '#fff1d6', '#ffffff', '#e2d9b0'], [15, '#8ff0d4', '#cbfbe9', '#4fc7ae'], [21, '#2fc4b8', '#7fe6d8', '#159390'], [27, '#12959a', '#3fc2bd', '#0a686f']];
/** One big letter of RETRO in the colours of a sunset, standing `deep` pixels tall off the page. */
export function letter(ch, x0, y0, bands = SUNSET, walls = ['#9c2140', '#74163a', '#4f0f30'], deep = 5) {
  const a = layer(), g = BIG[ch], c = WORD.cell;
  const on = (x, y) => g[Math.floor((y - y0) / c)]?.[Math.floor((x - x0) / c)] === '#';
  a.each((x, y) => {
    if (on(x, y)) {
      const [, mid, light, dark] = bands.find(([end]) => y - y0 < end);
      if (!on(x, y - 1) || !on(x - 1, y)) return light;
      if (!on(x, y + 1) || !on(x + 1, y)) return dark;
      return mid;
    }
    for (let k = 1; k <= deep; k++) if (on(x, y - k)) return walls[k <= 1 ? 0 : k <= 3 ? 1 : 2];
    // holes, and the space between two legs, stay dark whatever is behind them
    const i = Math.floor((x - x0) / c), row = y >= y0 && y < y0 + 27 + deep && g[Math.min(8, Math.floor((y - y0) / c))];
    return row && 'ROA'.includes(ch) && i > 0 && row.slice(0, i).includes('#') && row.slice(i + 1).includes('#') ? INK : null;
  });
  return a.outlined(INK, 2);
}
export const retro = () => {
  const word = [...'RETRO'].map((ch, i) => letter(ch, WORD.x + i * WORD.step, WORD.y));
  // close the slits between two letters, or what lies behind them glitters through
  const taken = (x, y) => word.some((l) => l.a(x, y));
  word.forEach((l, n) => {
    const edge = WORD.x + n * WORD.step;
    for (let y = WORD.y; n && y < WORD.y + 27; y++) for (let x = edge - 7; x < edge + 7; x++) {
      if (taken(x, y)) continue;
      let across = 1, down = 1;
      for (let k = 1; k < 7 && !taken(x - k, y); k++) across++;
      for (let k = 1; k < 7 && !taken(x + k, y); k++) across++;
      for (let k = 1; k < 7 && !taken(x, y - k); k++) down++;
      for (let k = 1; k < 7 && !taken(x, y + k); k++) down++;
      if (Math.min(across, down) < 5 && down < 7) l.set(x, y, INK);
    }
  });
  return word;
};

/** GAME, lit up on the console's screen. */
export function screen() {
  const a = layer(), { x, y, w, h } = SCREEN;
  a.each((i, j) => {
    if (i < x || j < y || i >= x + w || j >= y + h) return null;
    const corner = (i === x || i === x + w - 1) && (j === y || j === y + h - 1);
    return corner ? null : (j - y) % 2 ? '#0d5a61' : '#116a70';
  });
  const text = layer();
  let at = x + 2;
  for (const ch of 'GAME') {
    SMALL[ch].forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') text.rect(at + i * 2, y + 4 + j * 2, 2, 2, '#eafff0'); }));
    at += SMALL[ch][0].length * 2 + 1;
  }
  // a glow round the letters
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) if (!text.a(i, j) && a.a(i, j) && (text.a(i - 1, j) || text.a(i + 1, j) || text.a(i, j - 1) || text.a(i, j + 1))) a.set(i, j, '#25a89f');
  return a.draw(text);
}

/* ---------- behind and around ---------- */
export const ARCH = { x: 64, y: 62, r: 54, w: 5 };
/** The arch is four discs on top of each other, 0 is the outermost, and a dark one that leaves only their edges. */
export const discs = () => [...STRIPES, '#0a2630'].map((c, n) => {
  const { x: X, y: Y, r, w } = ARCH, out = r - n * w;
  const a = layer().each((x, y) => (y < Y + 22 && Math.hypot(x + 0.5 - X, Math.min(0, y + 0.5 - Y)) <= (n && y > Y - 4 ? Math.min(out, 44) : out) ? c : null));
  return n ? a : a.outlined(INK, 2);
});

const sprite = (rows, colours) => { const a = new Art(rows[0].length + 4, rows.length + 4); rows.forEach((r, j) => [...r].forEach((v, i) => { if (colours[v]) a.set(i + 2, j + 2, colours[v]); })); return a.outlined(INK, 2); };

export const die = () => sprite([
  '.......ww.......',
  '.....wwwwww.....',
  '...wwwwwwwwww...',
  '.wwwwwwrrwwwwww.',
  'cwwwwwwrrwwwwwwd',
  'cccwwwwwwwwwwddd',
  'cccccwwwwwwddddd',
  'crrccccwwddddrrd',
  'crrccccccddddrrd',
  'ccccccccdddddddd',
  'ccccccccdddddddd',
  'ccccrrccddrrdddd',
  'ccccrrccddrrdddd',
  '.cccccccddddddd.',
  '...cccccddddd...',
  '.....cccddd.....',
  '.......cd.......',
], { w: '#ffffff', c: '#ffe3b8', d: '#e3b27f', r: '#d8343c' });

export const card = () => {
  const rows = ['wwwwwwwwwwwww', 'wwwwwwwwwwwww', 'wwwwwwbwwwwww', 'wwwwwbbbwwwww', 'wwwwbbbbbwwww', 'wwwbbbbbbbwww', 'wwbbbbbbbbbww', 'wwbbbbbbbbbww', 'wwbbbbbbbbbww', 'wwwbbwbwbbwww', 'wwwwwbbbwwwww', 'wwwwbbbbbwwww', 'wwwwwwwwwwwww', 'ssssssssssssS'];
  return sprite(rows.map((r, j) => { const lean = Math.round((rows.length - 1 - j) / 3.4); return '.'.repeat(lean) + r + '.'.repeat(4 - lean); }), { w: '#fff8ea', b: '#12343f', s: '#d9b88e', S: '#d9b88e' });
};

export const spark = (c = '#fff1d6') => { const a = new Art(9, 9); [[4, 1], [4, 2], [4, 3], [4, 5], [4, 6], [4, 7], [1, 4], [2, 4], [3, 4], [5, 4], [6, 4], [7, 4]].forEach(([x, y]) => a.set(x, y, c)); a.set(4, 4, '#ffffff'); return a; };

export const DIE = { x: 12, y: 9 }, CARD = { x: 96, y: 10 };
/** The whole logo on nothing. */
export function logo({ lit = true } = {}) {
  const a = layer();
  discs().forEach((d) => a.draw(d));
  a.draw(die(), DIE.x, DIE.y).draw(card(), CARD.x, CARD.y).draw(handheld());
  if (lit) a.draw(screen());
  retro().forEach((l) => a.draw(l));
  return a;
}

/** RETRO GAME on one line, for the top of a screen. */
export function wordmark() {
  const out = new Art(230, 40);
  let x = 4;
  for (const [word, bands, walls] of [['RETRO', SUNSET], ['GAME', SEA, ['#0b5b66', '#084450', '#062f3b']]]) {
    for (const ch of word) { out.draw(letter(ch, 4, 4, bands, walls), x - 4, 0); x += BIG[ch][0].length * 3 + 2; }
    x += 7;
  }
  return out.crop(out.box());
}

/** One colour only, for Android's themed icons: the light shapes, without the dark lines and shadows. */
export function plain() {
  const front = layer(), arch = layer();
  discs().forEach((d, n) => arch.draw(d.silhouette(n === 0 || n === 2 ? '#ffffff' : INK)));
  front.draw(arch).draw(die(), DIE.x, DIE.y).draw(card(), CARD.x, CARD.y).draw(handheld()).draw(screen());
  retro().forEach((l) => front.draw(l));
  const dark = new Set([INK, '#0b2433', '#04101a', '#0a2630', '#9c2140', '#74163a', '#4f0f30', '#0d5a61', '#116a70', '#25a89f', '#12343f', '#d8343c', CORAL[0], CORAL[1]]);
  const hex = (i) => '#' + [0, 1, 2].map((k) => front.d[i + k].toString(16).padStart(2, '0')).join('');
  return layer().each((x, y) => { const i = (y * SIZE + x) * 4; return front.d[i + 3] && !dark.has(hex(i)) ? '#ffffff' : null; });
}

/** Night petrol with rays of light, in five flat tones that melt into each other as they did on old machines. */
export function backdrop(w = SIZE, h = SIZE, { cx = w / 2, cy = h * 0.56, reach = SIZE, from = 4.6, most = 5 } = {}) {
  const tones = ['#04161b', '#07222a', '#0b323b', '#11464f', '#195f67', '#227a7f'];
  return new Art(w, h).each((x, y) => {
    const u = x + 0.5 - cx, v = y + 0.5 - cy, d = Math.hypot(u, v) / reach;
    const ray = Math.floor(((Math.atan2(v, u) + Math.PI) / (Math.PI * 2)) * 24 + 0.5) % 2;
    return tones[clamp(Math.round(from - d * 6 + (ray ? 0.5 : -0.5) + dither(x, y) * 0.42), 0, most)];
  });
}
