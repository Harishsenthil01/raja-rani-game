// What the names of the games are made with: shapes with a real edge that catches the light, worked out point by point.
//
// A shape starts as an SVG path and becomes a field of distances: how far every point is from the edge. From that come
// the slope of a bevel, outlines, a thickness, and shadows. Colours are 0 to 1; measures are points of the finished picture.
import fs from 'node:fs';
import { createRequire } from 'node:module';

/** How large the picture is. Every name is 900 × 600, so that all of them stand the same in the app; import this file with `?600x876` for another size. */
export const OUT = (new URL(import.meta.url).search.slice(1) || '900x600').split('x').map(Number);
const SS = 2; // worked out twice as fine
export const W = OUT[0] * SS, H = OUT[1] * SS, N = W * H;
const LETTERS = JSON.parse(fs.readFileSync(new URL('letters.json', import.meta.url), 'utf8'));

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Colours one after the other: ramp([[0, '#…'], [1, '#…']]) → (t) → [r, g, b] */
export const ramp = (stops) => { const s = stops.map(([t, c]) => [t, typeof c === 'string' ? hex(c) : c]); return (t) => { if (t <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (t <= s[i][0]) return mix3(s[i - 1][1], s[i][1], (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s.at(-1)[1]; }; };
const chance = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(chance(xi, yi), chance(xi + 1, yi), u), mix(chance(xi, yi + 1), chance(xi + 1, yi + 1), u), v); };
export const clouds = (x, y, n = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; } return s / t; };

let sharp;
export const use = (path) => { sharp = createRequire(import.meta.url)(path); };

/** How much of every point a drawing covers. `svg`: white shapes, in points of the finished picture. */
export async function cover(svg) {
  const { data, info } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${OUT[0]} ${OUT[1]}"><rect width="100%" height="100%"/><g fill="#fff">${svg}</g></svg>`), { limitInputPixels: false }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(N); for (let i = 0; i < N; i++) out[i] = data[i * info.channels] / 255; return out;
}

/* ---------- distances */
function reach(f) { // squared distance to the nearest 0 (Felzenszwalb and Huttenlocher)
  const n = Math.max(W, H), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
  const line = (len) => { let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + g[v[k]]; } };
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) g[y] = f[y * W + x]; line(H); for (let y = 0; y < H; y++) f[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) g[x] = f[y * W + x]; line(W); for (let x = 0; x < W; x++) f[y * W + x] = d[x]; }
  return f;
}
/** Distance to the edge: above 0 inside, below 0 outside. */
export function field(m) {
  const a = new Float64Array(N), b = new Float64Array(N); for (let i = 0; i < N; i++) { a[i] = m[i] > 0.5 ? 1e12 : 0; b[i] = m[i] > 0.5 ? 0 : 1e12; }
  reach(a); reach(b); const d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = (m[i] > 0.02 && m[i] < 0.98 ? m[i] - 0.5 : m[i] > 0.5 ? Math.sqrt(a[i]) - 0.5 : 0.5 - Math.sqrt(b[i])) / SS;
  return d;
}
/** The shape made larger (or smaller) by so much. */
export const grown = (d, by) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = clamp((d[i] + by) * SS + 0.5); return o; };
export function blur(src, r) { // three boxes make a soft bell
  let a = Float32Array.from(src), b = new Float32Array(N); const k = Math.max(1, Math.round(r * SS / 1.7)), w = 2 * k + 1;
  for (let n = 0; n < 3; n++) {
    for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = -k; x <= k; x++) s += a[o + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++) { b[o + x] = s / w; s += a[o + Math.min(W - 1, x + k + 1)] - a[o + Math.max(0, x - k)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -k; y <= k; y++) s += b[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s / w; s += b[Math.min(H - 1, y + k + 1) * W + x] - b[Math.max(0, y - k) * W + x]; } }
  }
  return a;
}
export const moved = (m, dx, dy) => { const o = new Float32Array(N), X = Math.round(dx * SS), Y = Math.round(dy * SS); for (let y = Math.max(0, Y); y < Math.min(H, H + Y); y++) for (let x = Math.max(0, X); x < Math.min(W, W + X); x++) o[y * W + x] = m[(y - Y) * W + x - X]; return o; };
export const both = (...ms) => { const o = Float32Array.from(ms[0]); for (const m of ms.slice(1)) for (let i = 0; i < N; i++) if (m[i] > o[i]) o[i] = m[i]; return o; };
export const without = (a, b) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * (1 - b[i]); return o; };
export const within = (a, b) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * b[i]; return o; };
/** The shape pushed back: { cover, deep }, where `deep` says how far behind the front a point of its side is (0 to 1). */
export function thick(m, dx, dy, length) {
  const n = Math.ceil(length * SS), c = Float32Array.from(m), deep = new Float32Array(N), l = Math.hypot(dx, dy);
  for (let k = 1; k <= n; k++) { const X = Math.round((dx / l) * k), Y = Math.round((dy / l) * k); for (let y = Math.max(0, Y); y < Math.min(H, H + Y); y++) for (let x = Math.max(0, X); x < Math.min(W, W + X); x++) { const i = y * W + x, v = m[(y - Y) * W + x - X]; if (v > c[i]) { if (c[i] < 0.5) deep[i] = k / n; c[i] = v; } } }
  return { cover: c, deep };
}
/** The slope of a bevel along the edge. `round`: like a cushion instead of cut straight. → { x, y, z, edge } */
export function relief(d, width, { round = false, soft = 0.9, high = 1 } = {}) {
  const h = new Float32Array(N); for (let i = 0; i < N; i++) { const t = clamp(d[i] / width); h[i] = width * SS * high * (round ? Math.sqrt(1 - (1 - t) ** 2) : t); }
  const s = blur(h, soft), x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N);
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) { const i = r * W + c, gx = (s[i - 1] - s[i + 1]) / 2, gy = (s[i - W] - s[i + W]) / 2, l = Math.hypot(gx, gy, 1); x[i] = gx / l; y[i] = gy / l; z[i] = 1 / l; }
  for (let i = 0; i < N; i++) if (!z[i]) z[i] = 1;
  return { x, y, z };
}

/* ---------- a picture */
export class Picture {
  constructor() { this.p = new Float32Array(N * 4); }
  /** Lays a colour over it. `m`: where and how much; `colour(i, x, y)` → [r, g, b] or one colour; `k`: how much of all of it. */
  lay(m, colour, k = 1) {
    const { p } = this, fixed = Array.isArray(colour);
    for (let i = 0, o = 0; i < N; i++, o += 4) {
      const a = m[i] * k; if (a < 0.002) continue;
      const c = fixed ? colour : colour(i, (i % W) / SS, Math.floor(i / W) / SS), q = 1 - a;
      p[o] = c[0] * a + p[o] * q; p[o + 1] = c[1] * a + p[o + 1] * q; p[o + 2] = c[2] * a + p[o + 2] * q; p[o + 3] = a + p[o + 3] * q;
    }
    return this;
  }
  /** Light that only makes brighter what is there. */
  shine(m, c, k = 1) { const { p } = this; for (let i = 0, o = 0; i < N; i++, o += 4) { const a = m[i] * k; if (a < 0.002) continue; for (let j = 0; j < 3; j++) p[o + j] = p[o + 3] * (1 - (1 - p[o + j] / Math.max(p[o + 3], 1e-4)) * (1 - c[j] * a)); } return this; }
  /** The same without anything see-through, as a JPEG. */
  async photo(file, quality = 86, size = OUT) {
    const b = Buffer.alloc(N * 3); for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) b[i * 3 + j] = Math.round(clamp(this.p[i * 4 + j]) * 255);
    await sharp(b, { raw: { width: W, height: H, channels: 3 } }).resize(size[0], size[1], { kernel: 'lanczos3' }).jpeg({ quality, mozjpeg: true }).toFile(file);
    return fs.statSync(file).size;
  }
  async save(file, preview) {
    const b = Buffer.alloc(N * 4); for (let o = 0; o < N * 4; o += 4) { const a = this.p[o + 3]; for (let j = 0; j < 3; j++) b[o + j] = Math.round(clamp(a ? this.p[o + j] / a : 0) * 255); b[o + 3] = Math.round(clamp(a) * 255); }
    const img = sharp(b, { raw: { width: W, height: H, channels: 4 } }).resize(OUT[0], OUT[1], { kernel: 'lanczos3' });
    await img.clone().png({ palette: true, quality: 96, colours: 256, dither: 0.9, effort: 10 }).toFile(file);
    if (preview) await sharp({ create: { width: OUT[0], height: OUT[1], channels: 3, background: preview.on } }).composite([{ input: await img.png().toBuffer() }]).jpeg({ quality: 92 }).toFile(preview.file);
    return fs.statSync(file).size;
  }
}

/* ---------- letters */
/** Points of a path moved by `f(x, y)`; straight lines are cut into pieces first, so that they can bend. */
export function bend(d, f, pieces = 10) {
  const n = d.match(/[MLQZ]|-?[\d.]+(?:e-?\d+)?/g), out = []; let i = 0, x = 0, y = 0, c = '';
  const put = (k, a, b) => { const [u, v] = f(a, b); out.push(`${k}${u.toFixed(2)} ${v.toFixed(2)}`); };
  while (i < n.length) {
    if (/[MLQZ]/.test(n[i])) c = n[i++];
    if (c === 'Z') { out.push('Z'); continue; }
    if (c === 'M') { x = +n[i++]; y = +n[i++]; put('M', x, y); c = 'L'; } else if (c === 'L') { const a = +n[i++], b = +n[i++]; for (let k = 1; k <= pieces; k++) put('L', mix(x, a, k / pieces), mix(y, b, k / pieces)); x = a; y = b; } else { const [qx, qy, a, b] = [+n[i++], +n[i++], +n[i++], +n[i++]]; for (let k = 1; k <= pieces; k++) { const t = k / pieces; put('L', (1 - t) ** 2 * x + 2 * t * (1 - t) * qx + t * t * a, (1 - t) ** 2 * y + 2 * t * (1 - t) * qy + t * t * b); } x = a; y = b; }
  }
  return out.join('');
}
/** A word as paths, in the middle of `x`, standing on `y`. `gap`: space between letters, one number or one for each; `wide`: stretched;
 * `shape`: { J: (u, v) → [u, v] } changes one letter. */
export function word(font, text, { size, x, y, gap = 0, wide = 1, bend: f, turn = [], lift = [], shape = {} }) {
  const ls = [...text].map((ch) => LETTERS[font][ch]), space = (i) => (Array.isArray(gap) ? gap[i] ?? 0 : gap) * size;
  const all = ls.reduce((s, l, i) => s + l.w * size * wide + (i < ls.length - 1 ? space(i) : 0), 0); let at = x - all / 2;
  return ls.map((l, i) => {
    const left = at, w = l.w * size * wide; at += w + space(i);
    const cx = left + w / 2, cy = y - size / 2, a = ((turn[i] ?? 0) * Math.PI) / 180, up = lift[i] ?? 0;
    return `<path d="${bend(l.d, (u0, v0) => { const [u, v] = shape[text[i]]?.(u0, v0) ?? [u0, v0]; let px = left + u * size * wide, py = y + v * size; const dx = px - cx, dy = py - cy; px = cx + dx * Math.cos(a) - dy * Math.sin(a); py = cy + dx * Math.sin(a) + dy * Math.cos(a) - up; return f ? f(px, py) : [px, py]; }, f ? 14 : 8)}"/>`;
  });
}

/** Where the middle of one letter of such a word is. */
export function spot(font, text, { size, x, gap = 0, wide = 1 }, i) { const w = (k) => LETTERS[font][text[k]].w * size * wide, g = (k) => (Array.isArray(gap) ? gap[k] ?? 0 : gap) * size; let all = 0, at = 0; for (let k = 0; k < text.length; k++) { if (k === i) at = all + w(k) / 2; all += w(k) + (k < text.length - 1 ? g(k) : 0); } return x - all / 2 + at; }

/* ---------- stuff things are made of */
const norm = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };
const KEY = norm([-0.46, -0.7, 0.55]), RIM = norm([0.6, 0.62, 0.28]);
const GOLD = ramp([[0, '#2a1102'], [0.16, '#5e3005'], [0.34, '#a8660f'], [0.5, '#dc9c28'], [0.64, '#f7c94f'], [0.8, '#ffe58c'], [0.92, '#fff6cf'], [1, '#ffffff']]);
const STEEL = ramp([[0, '#0c0f16'], [0.18, '#2c3442'], [0.36, '#66717f'], [0.52, '#a5b0bd'], [0.68, '#d8dfe7'], [0.84, '#f6f9fc'], [1, '#ffffff']]);
const ICE = ramp([[0, '#04103a'], [0.18, '#0d3f92'], [0.36, '#2f86dc'], [0.52, '#86c8fb'], [0.68, '#d2ecff'], [0.84, '#f7fcff'], [1, '#ffffff']]);
export const METAL = { gold: GOLD, steel: STEEL, ice: ICE };
/**
 * A metal under two lamps. `n`: the slope (relief); `top`, `bottom`: where the shape begins and ends, for the reflection of
 * the horizon that runs across its flat front.
 */
export function metal(tone, n, { top, bottom, horizon = 0.54, bright = 0, rim = [0, 0, 0] }) {
  return (i, x, y) => {
    const nx = n.x[i], ny = n.y[i], nz = n.z[i], v = clamp((y - top) / (bottom - top));
    const wave = v + (noise(x / 60, 3.7) - 0.5) * 0.05;
    const flat = wave < horizon ? mix(0.9, 0.55, (wave / horizon) ** 1.4) : mix(0.36, 0.86, ((wave - horizon) / (1 - horizon)) ** 0.75);
    const lit = nx * KEY[0] + ny * KEY[1] + nz * KEY[2], back = Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2] * 0.2);
    const slope = clamp((1 - nz) * 3.2), side = clamp(0.44 + lit * 0.62);
    const t = clamp(mix(flat, side, slope) + bright + (noise(x * 1.3, y * 1.3) - 0.5) * 0.035);
    const c = [...tone(t)], glint = Math.max(0, nx * -0.3 + ny * -0.5 + nz * 0.81) ** 60 * slope * 0.5;
    for (let j = 0; j < 3; j++) c[j] = c[j] + glint + rim[j] * back * slope;
    return c;
  };
}
/** Coloured glass or stone, polished to a dome. */
export function gem(n, colour) { const deep = colour.map((c) => c * 0.22); return (i) => { const nx = n.x[i], ny = n.y[i], nz = n.z[i], lit = nx * KEY[0] + ny * KEY[1] + nz * KEY[2], thru = Math.max(0, nx * 0.5 + ny * 0.75) * 0.9, g = Math.max(0, nx * -0.34 + ny * -0.56 + nz * 0.755) ** 40; const c = mix3(deep, colour, clamp(0.25 + lit * 0.7)); return [c[0] + colour[0] * thru + g, c[1] + colour[1] * thru + g, c[2] + colour[2] * thru + g]; }; }
/** A small star of light. */
export function sparkle(cx, cy, size) { const m = new Float32Array(N), r = size * SS, X = cx * SS, Y = cy * SS; for (let y = Math.max(0, Math.floor(Y - r)); y < Math.min(H, Y + r); y++) for (let x = Math.max(0, Math.floor(X - r)); x < Math.min(W, X + r); x++) { const dx = Math.abs(x - X) / r, dy = Math.abs(y - Y) / r, d = Math.hypot(dx, dy); m[y * W + x] = clamp(Math.exp(-dx * 30 - dy * 4.6) + Math.exp(-dy * 30 - dx * 4.6) + 1.2 * Math.exp(-d * 15)) * clamp((1 - d) * 2.5); } return m; }
