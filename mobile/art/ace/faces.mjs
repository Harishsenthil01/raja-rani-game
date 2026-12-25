// The deck of Ace in Cards: 52 faces and a back. node faces.mjs <sharp's folder> <courts> <out>
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { BRASS, GREEN, INK, IVORY, RUBY, SUIT_PATHS, colourOf } from './suits.mjs';
const [, , from, courts, out, only] = process.argv;
const sharp = createRequire(from + '/package.json')('sharp');
mkdirSync(out, { recursive: true });
const W = 360, H = 540;
const suit = (s, x, y, size, fill = colourOf(s), extra = '') => `<path d="${SUIT_PATHS[s]}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})" fill="${fill}" ${extra}/>`;
const turned = (body) => `${body}<g transform="rotate(180 ${W / 2} ${H / 2})">${body}</g>`;
const G = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url), 'utf8'));
/** Text as outlines, centred on x, with its baseline at y. `fit` is the widest it may get. */
export function words(font, text, x, y, size, fill, { gap = 0, fit = Infinity } = {}) {
  const chars = [...text].map((ch) => G[font][ch]);
  const total = chars.reduce((n, g) => n + g.w, 0) + (gap * 1000 / size) * (chars.length - 1);
  const k = size / 1000;
  const kx = Math.min(k, fit / total);
  let at = 0;
  return `<g transform="translate(${x - (total * kx) / 2} ${y}) scale(${kx} ${k})" fill="${fill}">${chars.map((g) => { const p = `<path d="${g.d}" transform="translate(${at} 0)"/>`; at += g.w + gap * 1000 / size; return p; }).join('')}</g>`;
}
const NAMES = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };

/** The corner: big enough to be read on a phone when only a strip of the card shows. */
function index(rank, s) {
  const c = colourOf(s);
  if (rank === 'Q') return `${words('abril', rank, 50, 78, 88, c)}${suit(s, 50, 120, 43)}`; // its tail hangs down
  return `${words('abril', rank, 50, 83, 96, c, { fit: 74, gap: rank === '10' ? -5 : 0 })}${suit(s, 50, 113, 47)}`;
}

const L = 122, M = 180, R = 238;
const ROWS4 = [94, 211.3, 328.7, 446];
const pips = {
  2: [[M, 94], [M, 446]], 3: [[M, 94], [M, 270], [M, 446]],
  4: [[L, 94], [R, 94], [L, 446], [R, 446]], 5: [[L, 94], [R, 94], [M, 270], [L, 446], [R, 446]],
  6: [[L, 94], [R, 94], [L, 270], [R, 270], [L, 446], [R, 446]],
  7: [[L, 94], [R, 94], [M, 182], [L, 270], [R, 270], [L, 446], [R, 446]],
  8: [[L, 94], [R, 94], [M, 182], [L, 270], [R, 270], [M, 358], [L, 446], [R, 446]],
  9: [...ROWS4.flatMap((y) => [[L, y], [R, y]]), [M, 270]],
  10: [...ROWS4.flatMap((y) => [[L, y], [R, y]]), [M, 152.6], [M, 387.4]],
};
const number = (rank, s) => pips[rank].map(([x, y]) => (y > H / 2 + 1 ? `<g transform="rotate(180 ${x} ${y})">${suit(s, x, y, 64)}</g>` : suit(s, x, y, 64))).join('');

/** A line that follows the shape of a suit, inside it. */
const inner = (s, x, y, size, k, colour, w) => `<path d="${SUIT_PATHS[s]}" transform="translate(${x} ${y}) scale(${(size / 100) * k}) translate(-50 -50)" fill="none" stroke="${colour}" stroke-width="${w / ((size / 100) * k)}" stroke-linejoin="round"/>`;
function ace(s) {
  if (s !== 'S') return `${suit(s, 180, 270, 176)}${inner(s, 180, s === 'H' ? 264 : 270, 176, 0.8, IVORY, 2.6)}`;
  // The Ace of Spades is the emblem of the game.
  const rays = Array.from({ length: 23 }, (_, i) => { const a = ((-90 + (i - 11) * 9.4) * Math.PI) / 180, b = 0.034; const p = (t) => `${180 + 330 * Math.cos(t)} ${372 + 330 * Math.sin(t)}`; return `<path d="M180 372L${p(a - b)}L${p(a + b)}Z" fill="${BRASS}" fill-opacity="${i % 2 ? 0.5 : 0.92}"/>`; }).join('');
  return `<defs><clipPath id="in"><path d="${SUIT_PATHS.S}" transform="translate(180 262) scale(2.18) translate(-50 -50)"/></clipPath><mask id="m"><rect width="360" height="540" fill="#fff"/><circle cx="180" cy="276" r="50" fill="#000"/></mask></defs>
    ${suit('S', 180, 266, 262)}
    <g clip-path="url(#in)"><g mask="url(#m)">${rays}</g></g>
    ${inner('S', 180, 264, 262, 0.9, IVORY, 2.4)}
    <circle cx="180" cy="276" r="47" fill="${INK}" stroke="${BRASS}" stroke-width="3"/><circle cx="180" cy="276" r="40.5" fill="none" stroke="${IVORY}" stroke-width="1.6"/>
    ${words('abril', 'A', 180, 299, 66, IVORY)}
    ${words('jost', 'ACE IN CARDS', 180, 432, 17, INK, { gap: 4 })}
    <path d="M92 446H268M112 452.5H248" stroke="${BRASS}" stroke-width="2.4"/>`;
}

/** The classic court figures by Dmitry Fomin (Wikimedia Commons, CC0), in this deck's colours and with its own corners. */
const TARGETS = { '#5555aa': GREEN, '#000000': INK, '#ffff55': BRASS, '#ff5555': RUBY, '#ffffff': IVORY };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const nearest = (h) => { const a = rgb(h); return Object.entries(TARGETS).map(([k, v]) => [rgb(k).reduce((n, x, i) => n + (x - a[i]) ** 2, 0), v]).sort((x, y) => x[0] - y[0])[0][1]; };
async function court(rank, s) {
  const file = `${courts}/${{ J: 'jack', Q: 'queen', K: 'king' }[rank]}-${NAMES[s]}.svg`;
  const svg = readFileSync(file, 'utf8').replace(/#[0-9a-f]{6}\b/gi, (h) => nearest(h.toLowerCase()));
  const png = await sharp(Buffer.from(svg), { density: 72 * 2 }).resize(W * 2, H * 2, { fit: 'fill' }).png().toBuffer();
  return `<defs><clipPath id="card"><rect x="9" y="9" width="342" height="522"/></clipPath></defs><image clip-path="url(#card)" href="data:image/png;base64,${png.toString('base64')}" width="${W}" height="${H}"/>${turned(`<path d="M0 0H105V30L122 58V137H0Z" fill="${IVORY}"/>`)}`;
}

const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${IVORY}"/>${body}</svg>`;
const RANKS = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];
const want = only ? only.split(',') : RANKS.flatMap((r) => ['S', 'C', 'D', 'H'].map((s) => r + s));
await Promise.all(want.map(async (card) => {
  const s = card.slice(-1), rank = card.slice(0, -1);
  const middle = 'JQK'.includes(rank) ? await court(rank, s) : rank === 'A' ? ace(s) : number(rank, s);
  await sharp(Buffer.from(wrap(middle + turned(index(rank, s)))), { density: 72 }).png({ palette: true, colours: 48, dither: 0, compressionLevel: 9, effort: 10 }).toFile(`${out}/${card}.png`);
}));

/* ---------- the back: ruby with art deco fans, and the spade in the middle */
{
  const fan = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#9c1022" stroke="#e8c27a" stroke-width="2.2"/>${[0.78, 0.56, 0.34].map((k) => `<circle cx="${x}" cy="${y}" r="${r * k}" fill="none" stroke="#e8c27a" stroke-opacity="${k * 0.8}" stroke-width="1.7"/>`).join('')}<circle cx="${x}" cy="${y}" r="${r * 0.13}" fill="#e8c27a"/>`;
  const r = 33, rows = [];
  for (let j = 0; j * r * 0.5 < H + r * 2; j++) for (let i = -1; i * r * 2 < W + r * 2; i++) rows.push(fan(i * r * 2 + (j % 2 ? r : 0) - 18, j * r * 0.5 + 8, r));
  const lozenge = (k) => `M180 ${270 - 128 * k}L${180 + 88 * k} 270L180 ${270 + 128 * k}L${180 - 88 * k} 270Z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><clipPath id="in"><rect x="25" y="25" width="310" height="490" rx="12"/></clipPath><radialGradient id="v" cx="50%" cy="50%" r="72%"><stop offset="0.35" stop-color="#5c0512" stop-opacity="0"/><stop offset="1" stop-color="#3a030b" stop-opacity="0.55"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="${IVORY}"/><rect x="25" y="25" width="310" height="490" rx="12" fill="#9c1022"/><g clip-path="url(#in)">${rows.join('')}<rect width="${W}" height="${H}" fill="url(#v)"/></g>
    <rect x="25" y="25" width="310" height="490" rx="12" fill="none" stroke="#7d0a1a" stroke-width="3"/>
    <path d="${lozenge(1.1)}" fill="#7d0a1a" stroke="#f0d08e" stroke-width="4"/><path d="${lozenge(0.97)}" fill="none" stroke="#f0d08e" stroke-width="1.6"/>${suit('S', 180, 268, 104, IVORY)}</svg>`;
  await sharp(Buffer.from(svg), { density: 72 }).png({ palette: true, colours: 48, dither: 0.4, compressionLevel: 9, effort: 10 }).toFile(`${out}/back.png`);
}
console.log(want.length, 'faces and the back');

/* ---------- the emblem: the Ace of Spades without its card, for titles */
{
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><clipPath id="i"><path d="${SUIT_PATHS.S}" transform="translate(320 312) scale(4.9) translate(-50 -50)"/></clipPath><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc9c"/><stop offset="1" stop-color="#b98228"/></linearGradient></defs>
    <path d="${SUIT_PATHS.S}" transform="translate(320 320) scale(6.2) translate(-50 -50)" fill="${IVORY}"/><path d="${SUIT_PATHS.S}" transform="translate(320 318) scale(5.82) translate(-50 -50)" fill="${INK}"/>
    <g clip-path="url(#i)">${Array.from({ length: 23 }, (_, k) => { const a = ((-90 + (k - 11) * 9.4) * Math.PI) / 180, b = 0.034; const p = (t) => `${320 + 700 * Math.cos(t)} ${545 + 700 * Math.sin(t)}`; return `<path d="M320 545L${p(a - b)}L${p(a + b)}Z" fill="url(#b)" fill-opacity="${k % 2 ? 0.5 : 0.95}"/>`; }).join('')}</g>
    <path d="${SUIT_PATHS.S}" transform="translate(320 314) scale(5.3) translate(-50 -50)" fill="none" stroke="${IVORY}" stroke-width="1"/>
    <circle cx="320" cy="352" r="112" fill="${INK}" stroke="url(#b)" stroke-width="7"/><circle cx="320" cy="352" r="97" fill="none" stroke="${IVORY}" stroke-width="3.4"/>${words('abril', 'A', 320, 405, 152, IVORY)}</svg>`;
  await sharp(Buffer.from(svg)).resize(420, 420).png({ palette: true, colours: 96, compressionLevel: 9, effort: 10 }).toFile(`${out}/emblem.png`);
}
