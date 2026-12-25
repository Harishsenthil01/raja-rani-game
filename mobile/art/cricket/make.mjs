// Draws the pictures of Cricket Cards, point by point, the way a camera would see them: a ground at night and the backs of
// the cards. The look is neon: stumps of blue light, coral and blue powder in the air, navy that turns
// to purple. Everything is worked out here, so nothing belongs to anybody else.
//
//   node make.mjs <path to the sharp package> [ground|wide|back|broad …]      (sharp isn't part of the app)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/* ---------- small tools */
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const add = (a, b, k = 1) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; return a; };
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const chance = (x, y = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return mix(mix(chance(xi, yi), chance(xi + 1, yi), u), mix(chance(xi, yi + 1), chance(xi + 1, yi + 1), u), v);
};
const clouds = (x, y, n = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; } return s / t; };
/** Light adds up without ever getting harder than white. */
const film = (v) => 255 * (1 - Math.exp(-Math.max(0, v) * 1.35)) / (1 - Math.exp(-1.35 * 1.25));

/* ---------- the air: neon, powder and sparks */
const NAVY = [0.012, 0.014, 0.062], INDIGO = [0.03, 0.04, 0.2], PLUM = [0.15, 0.022, 0.085], ELECTRIC = [0.05, 0.42, 1.25], CORAL = [1.15, 0.2, 0.26];
/** Powder thrown into the air: how thick it is here. Billows on billows, and only a little stirring, so it stays soft. */
const billow = (x, y, n) => { let sum = 0, a = 0.5, all = 0; for (let i = 0; i < n; i++) { sum += (1 - Math.abs(noise(x, y) * 2 - 1)) * a; all += a; a *= 0.52; const nx = x * 1.62 + y * 1.21 + 5.3; y = y * 1.62 - x * 1.21 + 2.7; x = nx; } return sum / all; };
const curl = (x, y, k = 0) => {
  const qx = clouds(x * 1.3 + 1.7 + k, y * 1.3 + 9.2, 3) - 0.5, qy = clouds(x * 1.3 + 8.3, y * 1.3 + 2.8 + k, 3) - 0.5, X = x + qx * 1.25, Y = y + qy * 1.25;
  return clouds(X * 1.15 + 3.1, Y * 1.15 + k, 7) * 0.62 + (1 - billow(X * 1.5 + k, Y * 1.5 + 4.4, 6)) * 0.38;
};
/** Lays a cloud over `c`. `puffs`: [x, y, rx, ry, how much]; `hue(x, y, n)`: its colour. All in units of `size`. */
function powder(c, x, y, puffs, hue, k = 0) {
  let env = 0; for (const [px, py, rx, ry, m] of puffs) { const d = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2; if (d < 6) env += m * Math.exp(-d); }
  if (env < 0.02) return 0;
  const f = 3.0, n = curl(x * f, y * f, k), thick = clamp((env * 1.25 - 0.42) + (n - 0.44) * 3.0 * Math.min(1, 0.25 + env), 0, 1.5); if (thick <= 0) return 0;
  const n2 = curl(x * f - 0.16, y * f - 0.22, k), dust = 0.93 + 0.14 * noise(x * 420, y * 420), light = clamp((0.42 + (n - n2) * 3.0 + (n - 0.36) * 2.2) * dust, 0.1, 1.5);
  const a = 1 - Math.exp(-(thick ** 1.35) * 1.5), col = times(hue(x, y, n), light); for (let i = 0; i < 3; i++) c[i] = mix(c[i], col[i] + c[i] * 0.18, a * 0.92);
  return a;
}
/** A tube of light: `d` is the distance to its middle line in units of its width. White inside, colour round it, a glow that reaches far. */
const tube = (c, d, colour, k = 1) => { const core = Math.exp(-((d / 0.42) ** 4)), body = Math.exp(-((d / 0.92) ** 4)); add(c, colour, (body * 1.0 + 0.55 * Math.exp(-d * 0.62) + 0.2 * Math.exp(-d * 0.16)) * k); add(c, [0.95, 1.0, 1.1], core * 1.15 * k); };
function sparks(c, px, py, size, how) {
  for (const [cell, seed] of [[size * 0.075, 3], [size * 0.13, 11]]) {
    const gx = Math.floor(px / cell), gy = Math.floor(py / cell), r = chance(gx + seed * 31, gy + seed * 7); if (r > how) continue;
    const qx = (gx + 0.2 + chance(gx + seed, gy + 3) * 0.6) * cell, qy = (gy + 0.2 + chance(gx + 5, gy + seed) * 0.6) * cell, rr = size * (0.0011 + chance(gx + 2, gy + 8 + seed) * 0.0019), d = Math.hypot(px - qx, py - qy) / rr, t = chance(gx + 1 + seed, gy + 9);
    add(c, t < 0.58 ? [1.35, 0.4, 0.36] : t < 0.85 ? [0.3, 0.75, 1.4] : [1.1, 1.1, 1.2], Math.exp(-d * d * 0.7) * (0.5 + 0.7 * t) + 0.08 * Math.exp(-d * 0.35));
  }
}
/** A photograph in two colours: the dark parts indigo, the light parts electric blue, and coral where the other lamp is. */
function twoTone(c, warm, k) {
  const l = (c[0] * 0.3 + c[1] * 0.52 + c[2] * 0.18) * k;
  const cold = l < 0.16 ? mix3([0.007, 0.009, 0.04], [0.03, 0.055, 0.25], l / 0.16) : l < 0.55 ? mix3([0.03, 0.055, 0.25], [0.12, 0.38, 0.98], (l - 0.16) / 0.39) : mix3([0.12, 0.38, 0.98], [1.0, 1.1, 1.3], clamp((l - 0.55) / 0.9));
  const hot = l < 0.16 ? mix3([0.022, 0.006, 0.026], [0.16, 0.026, 0.11], l / 0.16) : l < 0.55 ? mix3([0.16, 0.026, 0.11], [0.86, 0.2, 0.3], (l - 0.16) / 0.39) : mix3([0.86, 0.2, 0.3], [1.3, 0.95, 0.9], clamp((l - 0.55) / 0.9));
  return mix3(cold, hot, warm);
}

/* ---------- the ground: seen from low behind the stumps, in metres */
function ground({ W, H, eye, focus, high, near, plume, dim }) {
  const cx = W / 2, y0 = H * eye;
  const far = near + 20.12, mid = near + 10.06; // the two sets of stumps, and the middle of the pitch
  const ROPE = 66;
  const lampRows = [[0.1, 0.17, 1, -0.09], [0.9, 0.17, 1, 0.09], [0.335, 0.262, 0.52, -0.04], [0.665, 0.262, 0.52, 0.04]].map(([x, y, s, lean]) => {
    const size = Math.min(W, H * 0.62) * 0.036 * s;
    return { x: x * W, y: y * H, size, lean, s, bulbs: Array.from({ length: 24 }, (_, i) => { const u = (i % 6) - 2.5, v = Math.floor(i / 6) - 1.5; return [x * W + (u + v * lean) * size, y * H + (v + u * lean) * size * 1.02]; }) };
  });
  const depthAt = (px) => { // how far the rope and the stands are in this direction
    const a = Math.atan((px - cx) / focus), s = Math.sin(a) * 1.25, c = Math.cos(a);
    const t = mid * c + Math.sqrt(Math.max(1, ROPE * ROPE - mid * mid * s * s));
    return { z: t * c * (1 - 0.1 * s * s), turn: a };
  };
  const yAt = (z, h) => y0 + (focus * (high - h)) / z;
  const wickets = [near, far], size = Math.min(W, H * 0.62), foot0 = yAt(near, 0), top0 = yAt(near, 0.72), k0 = focus / near;

  const people = (u, v, bright) => { // one seat: a head and a shirt
    const col = Math.floor(u), row = Math.floor(v), r = chance(col, row);
    if (r < 0.05) return [0.012, 0.018, 0.03];
    const cu = u - col - 0.5 + (chance(col, row + 91) - 0.5) * 0.2, cv = v - row;
    const group = clouds(col * 0.021 + 3, row * 0.05 + 8, 2) + (chance(col + 7, row) - 0.5) * 0.5;
    const shirt = group < 0.4 ? [0.05, 0.2, 0.62] : group < 0.54 ? [0.86, 0.36, 0.06] : group < 0.63 ? [0.9, 0.7, 0.12] : group < 0.76 ? [0.68, 0.72, 0.78] : [0.44, 0.06, 0.09];
    const skin = mix3([0.5, 0.3, 0.19], [0.3, 0.17, 0.1], chance(col, row + 5));
    const head = Math.hypot(cu, (cv - 0.72) * 1.1) < 0.23, body = cv < 0.56 && Math.abs(cu) < 0.4 - (cv > 0.4 ? (cv - 0.4) * 1.2 : 0);
    const c = head ? skin : body ? shirt : [0.014, 0.024, 0.045];
    return times(c, bright * (0.7 + chance(col + 3, row + 3) * 0.6));
  };

  return (px, py) => {
    const c = [0, 0, 0];
    const s = (px - cx) / cx;
    const { z: zr, turn } = depthAt(px);
    const boardFoot = yAt(zr + 2, 0), boardTop = yAt(zr + 2, 1.35);
    const oneLow = yAt(zr + 5, 1.8), oneTop = yAt(zr + 27, 12.5);
    const bandLow = yAt(zr + 24, 13.2), bandTop = yAt(zr + 24, 16.6);
    const twoLow = yAt(zr + 26, 17.2), twoTop = yAt(zr + 52, 36);
    const roofIn = yAt(zr + 20, 41), roofBack = yAt(zr + 54, 38.5);
    const lampLight = (k) => { let g = 0; for (const l of lampRows) { const d = Math.hypot(px - l.x, py - l.y) / (l.size * 7); g += (l.s * k) / (1 + d * d * 1.6); } return g; };

    if (py < Math.max(roofIn, roofBack) || (py < twoTop)) {
      /* the sky, with haze where the light is */
      const t = clamp(py / (H * 0.42));
      add(c, mix3([0.004, 0.012, 0.034], [0.02, 0.085, 0.19], t * t));
      const mist = clouds(px / W * 3.1 + 5, (py / H) * 5.4 + 2, 5);
      add(c, [0.1, 0.17, 0.28], (mist - 0.34) * 0.36 * (0.4 + lampLight(1.3)));
      const cell = 11 * (W / 1080), gx = Math.floor(px / cell), gy = Math.floor(py / cell);
      if (chance(gx, gy) > 0.985) { const d = Math.hypot(px - (gx + 0.2 + chance(gx + 1, gy) * 0.6) * cell, py - (gy + 0.2 + chance(gx, gy + 1) * 0.6) * cell); add(c, [0.8, 0.88, 1], Math.exp(-d * d * 0.9) * (0.12 + chance(gx + 9, gy) * 0.5) * (1 - t * 0.7)); }
      /* masts */
      for (const l of lampRows) {
        const down = py - l.y; if (down < 0) continue;
        const wide = l.size * (0.55 + down / (H * 0.5)), dx = px - l.x;
        if (Math.abs(dx) < wide) {
          const leg = 1 - step(0, l.size * 0.16, Math.abs(Math.abs(dx) - wide * 0.86)), k = (down / (l.size * 1.7)) % 2, brace = Math.abs(Math.abs((k - 1) * 1.72 * wide) - wide * 0.86 + 0) ;
          const cross = 1 - step(0, l.size * 0.1, Math.abs(dx - ((k < 1 ? k : 2 - k) * 1.72 - 0.86) * wide)), cross2 = 1 - step(0, l.size * 0.1, Math.abs(dx + ((k < 1 ? k : 2 - k) * 1.72 - 0.86) * wide));
          void brace;
          const m = clamp(leg + cross * 0.8 + cross2 * 0.8);
          c[0] = mix(c[0], 0.035 + lampLight(0.1), m * 0.85); c[1] = mix(c[1], 0.06 + lampLight(0.13), m * 0.85); c[2] = mix(c[2], 0.1 + lampLight(0.17), m * 0.85);
        }
      }
    }
    /* the roof: a white skin from behind, with a lit edge */
    const ribs = Math.abs(((turn * 34) % 1 + 1) % 1 - 0.5) * 2;
    if (py >= roofIn && py < twoTop + 3) {
      const t = clamp((py - roofIn) / Math.max(1, twoTop - roofIn));
      const under = mix3([0.075, 0.14, 0.24], [0.012, 0.028, 0.06], step(0, 0.9, t));
      add(under, [0.1, 0.17, 0.26], step(0.86, 1, ribs) * (1 - t) * 0.7);
      const a = step(roofIn - 1.4, roofIn + 1.4, py); for (let i = 0; i < 3; i++) c[i] = mix(c[i], under[i], a);
    }
    const edge = Math.abs(py - roofIn);
    add(c, [0.5, 0.82, 1.2], Math.exp(-edge * edge * 0.1) * 0.95 + Math.exp(-edge * 0.085) * 0.16);
    { const u = turn * 58, d = Math.hypot((u - Math.round(u)) * (focus / 58), py - roofIn - 9 * (H / 2200)); add(c, [1.2, 1.12, 0.94], Math.exp(-d * d * 0.07) * 1.1 + 0.05 * Math.exp(-d * 0.09)); }

    /* two tiers of people */
    const across = turn * zr * 2.05;
    const tier = (low, top, rows, from, light) => {
      if (py < top - 1 || py >= low + 1) return;
      const v = (low - py) / (low - top), row = v * rows, seat = across * (1 + v * 0.16) + 400;
      const p = people(seat, row + from, light * mix(1, 0.5, v) * (0.85 + 0.3 * Math.cos(s * 1.4)));
      const isle = Math.abs((((seat + 9) / 34) % 1 + 1) % 1 - 0.5); if (isle > 0.478) { p[0] = 0.05; p[1] = 0.075; p[2] = 0.11; }
      const flash = chance(Math.floor(seat) + 13, Math.floor(row) + from + 77); if (flash > 0.9955) { const d = Math.hypot(seat % 1 - 0.5, row % 1 - 0.6); add(p, [1.6, 1.7, 1.9], Math.exp(-d * d * 9)); }
      const a = step(top - 1, top + 1, py) * (1 - step(low - 1, low + 1, py)); for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], a);
    };
    tier(twoLow, twoTop, 25, 300, 0.62);
    if (py >= bandTop && py < twoLow + 40 && py < oneTop + 2) { // the front of the upper tier, with a ribbon of light
      const t = clamp((py - bandTop) / (oneTop - bandTop)); const p = mix3([0.03, 0.055, 0.1], [0.008, 0.016, 0.034], t); for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], step(bandTop - 1, bandTop + 1, py));
    }
    { const ry = mix(bandTop, bandLow, 0.42), hh = (bandLow - bandTop) * 0.3, d = Math.max(0, Math.abs(py - ry) - hh), run = 0.5 + 0.5 * Math.sin(turn * 46); const hue = mix3([0.05, 0.35, 1.15], [1.25, 0.42, 0.06], step(0.42, 0.58, run)); add(c, hue, (py > bandTop - 40 && py < bandLow + 40 ? Math.exp(-d * d * 0.35) * 0.72 + Math.exp(-d * 0.1) * 0.1 : 0)); }
    tier(oneLow, oneTop, 17, 0, 1.02);

    if (py >= oneLow - 1) {
      const p = mix3([0.03, 0.06, 0.11], [0.012, 0.03, 0.055], clamp((py - oneLow) / 30)); const a = step(oneLow - 1, oneLow + 1, py); for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], a);
    }
    if (py >= boardTop - 30 && py < boardFoot + 60) { // the boards round the rope
      const u = turn * 17 + 40, k = Math.floor(u), f = u - k, pal = [[0.06, 0.34, 1.1], [1.15, 0.38, 0.05], [0.72, 0.86, 1.05], [0.05, 0.62, 0.36], [1.1, 0.72, 0.1]][Math.floor(chance(k, 4) * 5)];
      const gleam = 0.62 + 0.5 * Math.pow(Math.max(0, Math.sin(f * Math.PI)), 0.6) + 0.35 * step(0.44, 0.5, f) * (1 - step(0.5, 0.56, f));
      const inside = step(boardTop - 0.8, boardTop + 0.8, py) * (1 - step(boardFoot - 0.8, boardFoot + 0.8, py)), gap = step(0, 0.02, f) * (1 - step(0.98, 1, f));
      const p = times(pal, gleam * (0.4 + 0.6 * gap)); for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], inside);
      const off = py < boardTop ? boardTop - py : Math.max(0, py - boardFoot); add(c, pal, (1 - inside) * Math.exp(-off * 0.13) * 0.16);
    }

    if (py >= boardFoot - 1) {
      /* the grass */
      const z = (focus * high) / Math.max(1, py - y0), x = ((px - cx) * z) / focus;
      const fine = clamp(1.25 - z / 58), centre = Math.hypot(x, z - mid);
      const strip = Math.sin((x / 3.6) * Math.PI), cut = Math.sin((z / 6.4) * Math.PI);
      const sharp1 = clamp(0.5 + strip * (5 * fine + 1.1)), sharp2 = clamp(0.5 + cut * (4 * fine + 0.9));
      const band = sharp1 * 0.6 + sharp2 * 0.4 - 2 * 0.24 * sharp1 * sharp2;
      const g = mix3([0.022, 0.125, 0.04], [0.072, 0.29, 0.085], clamp(band));
      const tuft = (noise(x * 21, z * 9) - 0.5) * 0.34 * fine + (clouds(x * 0.42, z * 0.3, 3) - 0.5) * 0.34 + (noise(px * 0.82, py * 0.31) - 0.5) * 0.32 * clamp(1.5 - z / 24);
      const pool = 0.5 + 1.0 * Math.exp(-((centre / 40) ** 2)) + 0.16 * Math.exp(-(((z - 78) / 16) ** 2));
      let l = pool * (1 + tuft);
      const p = times(g, l);
      add(p, [0.04, 0.07, 0.06], 0.7 * Math.exp(-(((z - 70) / 26) ** 2)));
      /* the marks of the inner circle */
      const inner = Math.abs(z - mid) < 10.06 ? Math.abs(Math.abs(x) - 27.4) : Math.abs(Math.hypot(x, Math.abs(z - mid) - 10.06) - 27.4);
      if (inner < 0.3) { const turnAt = Math.abs(z - mid) < 10.06 ? z / 4.57 : (Math.atan2(x, z - mid) * 27.4) / 4.57; const d = Math.hypot(inner / 0.27, (turnAt - Math.round(turnAt)) * 4.57 / 0.42); add(p, [0.85, 0.9, 0.88], (1 - step(0.7, 1.1, d)) * 0.8); }
      /* the rope */
      const rope = Math.abs(centre - (ROPE - 3)); { const soft = 0.2 + z * 0.0032; const a = 1 - step(0.2, 0.2 + soft, rope); for (let i = 0; i < 3; i++) p[i] = mix(p[i], [0.92, 0.95, 1][i] * 0.95, a); }
      /* the pitch */
      const edgeX = Math.abs(x) - 1.6, edgeZ = Math.abs(z - mid) - 11.9, soft = z * 0.0011 + 0.02;
      const on = (1 - step(-soft, soft + 0.05, edgeX + (noise(z * 5, 3) - 0.5) * 0.09)) * (1 - step(-0.15, 0.2, edgeZ + (noise(x * 6, 8) - 0.5) * 0.3));
      if (on > 0) {
        const worn = Math.exp(-(((Math.abs(z - mid) - 5.2) / 2.1) ** 2)) * Math.exp(-((x / 0.85) ** 2)), foot = Math.exp(-(((Math.abs(z - mid) - 9.5) / 0.9) ** 2));
        const clay = mix3([0.56, 0.42, 0.235], [0.76, 0.62, 0.38], clouds(x * 2.1 + 4, z * 1.5, 4));
        const dusty = mix3(clay, [0.4, 0.29, 0.16], clamp(worn * 0.62 + foot * 0.42) * (0.6 + 0.6 * noise(x * 9, z * 7)));
        const crack = Math.abs(clouds(x * 5.4 + 20, z * 3.6, 4) - 0.5); const k = 1 - 0.3 * (1 - step(0, 0.012, crack)) * fine * step(6, 11, z);
        const q = times(dusty, pool * k * (0.94 + 0.16 * noise(x * 30, z * 22) * fine)); for (let i = 0; i < 3; i++) p[i] = mix(p[i], q[i], on * 0.97);
      }
      for (const w of wickets) { // the creases, and the four shadows every player has under floodlights
        const out = w === near ? -1 : 1, d = (z - w) * out, line = 0.03 + z * 0.0011;
        const pop = Math.abs(d + 1.22) < line && Math.abs(x) < 1.83, bowl = Math.abs(d) < line && Math.abs(x) < 1.32, back = Math.abs(Math.abs(x) - 1.32) < line * 0.8 && d > -1.22 && d < 1.22;
        if (pop || bowl || back) add(p, [0.9, 0.92, 0.9], 0.78);
        for (const [ax, az] of [[0.8, 0.6], [-0.8, 0.6], [0.7, -0.7], [-0.7, -0.7]]) { const vx = x, vz = z - w, al = vx * ax + vz * az, pe = Math.abs(vx * az - vz * ax); if (al > 0 && al < 1.5) { const a = (1 - step(0.05, 0.17, pe)) * (1 - al / 1.5) * 0.42; for (let i = 0; i < 3; i++) p[i] *= 1 - a; } }
      }
      const a = step(boardFoot - 1, boardFoot + 1, py); for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], a);
    }

    /* stumps with lights in the bails */
    for (const w of [far]) {
      const k = focus / w, foot = yAt(w, 0), top = yAt(w, 0.72), r = 0.023 * k;
      if (px > cx - 0.6 * k && px < cx + 0.6 * k && py > top - 0.5 * k && py < foot + 3) {
        for (const o of [-0.115, 0, 0.115]) {
          const u = (px - cx - o * k) / r; if (Math.abs(u) > 1.25 || py < top || py > foot) continue;
          const n = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), t = (py - top) / (foot - top);
          const paint = t < 0.2 ? [1.0, 0.36, 0.05] : t < 0.25 ? [0.9, 0.95, 1] : t < 0.3 ? [0.05, 0.3, 0.9] : [0.95, 0.86, 0.66];
          const q = times(paint, 0.34 + 0.95 * n * (0.72 - 0.3 * u)), a = 1 - step(0.92, 1.25, Math.abs(u)); for (let i = 0; i < 3; i++) c[i] = mix(c[i], q[i], a);
        }
        const dy = py - (top - 0.012 * k), dx = Math.max(0, Math.abs(px - cx) - 0.122 * k), d = Math.hypot(dx, dy) / k; add(c, [1.7, 0.34, 0.08], Math.exp(-((d / 0.02) ** 2)) * 1.1 + Math.exp(-d / 0.09) * 0.3);
      }
    }

    /* the floodlights: their panels, their bulbs, and the light in the air */
    for (const l of lampRows) {
      const dx = px - l.x, dy = py - l.y;
      if (Math.abs(dx) < l.size * 3.6 && Math.abs(dy) < l.size * 2.7) { const u = dx - dy * l.lean, v = dy - dx * l.lean; if (Math.abs(u) < l.size * 3.2 && Math.abs(v) < l.size * 2.25) { c[0] = 0.05; c[1] = 0.075; c[2] = 0.115; } }
      if (Math.hypot(dx, dy) < l.size * 9) for (const [bx, by] of l.bulbs) { const d2 = ((px - bx) ** 2 + (py - by) ** 2) / (l.size * l.size); add(c, [1.9, 1.86, 1.6], Math.exp(-d2 * 9.5)); add(c, [0.9, 0.95, 1], 0.075 * Math.exp(-d2 * 0.9)); }
      const d = Math.hypot(dx, dy * 1.06) / l.size;
      add(c, [0.52, 0.72, 1.02], 0.62 * l.s / (1 + (d / 4.2) ** 2.1) + 0.1 * l.s * Math.exp(-d / 26));
      add(c, [0.72, 0.86, 1.1], 0.24 * l.s * Math.exp(-Math.abs(dy) / (l.size * 0.34)) * Math.exp(-Math.abs(dx) / (l.size * 11))); // the streak in the lens
      /* beams towards the middle */
      const tx = cx + (l.x - cx) * 0.1, ty = yAt(mid, 0), L = Math.hypot(tx - l.x, ty - l.y), ux = (tx - l.x) / L, uy = (ty - l.y) / L, al = dx * ux + dy * uy, pe = dx * uy - dy * ux;
      if (al > 0) { const w = l.size * 2.1 + al * 0.17, b = Math.exp(-((pe / w) ** 2) * 2.2) * Math.exp(-al / (H * 0.38)) * (0.7 + 0.55 * clouds(px / 190, py / 260, 3)); add(c, [0.32, 0.46, 0.66], b * 0.3 * l.s); }
    }
    /* now the look: two colours, darker, with the powder and the stumps of light in front */
    const warm = clamp(0.62 - (px / W) * 0.95 + (py / H - 0.42) * 0.75 + (clouds(px / size * 1.4 + 3, py / size * 1.4, 3) - 0.5) * 0.5, 0, 0.92);
    const p = twoTone(c, warm, dim * (1 - 0.42 * step(0.72, 1, py / H))); add(p, mix3(INDIGO, PLUM, warm), 0.4);
    const ux = (px - cx) / size, uy = (py - H * plume.at) / size;
    powder(p, ux, uy, plume.puffs, (x, y, n) => { const t = step(plume.turn - 0.2, plume.turn + 0.24, y + (n - 0.5) * 0.9 - x * 0.22); return mix3(mix3([0.03, 0.2, 0.75], [0.06, 0.62, 1.25], clamp(n * 1.5 - 0.3)), mix3([0.5, 0.05, 0.2], [1.12, 0.24, 0.3], clamp(n * 1.5 - 0.25)), t); });
    sparks(p, px, py, size, 0.13 * Math.exp(-(uy * uy) * 1.1 - ux * ux * 1.6) + 0.012);
    const pool = Math.exp(-(((px - cx) / (k0 * 0.42)) ** 2) - (((py - foot0) / (k0 * 0.07)) ** 2)), wave = clouds((px - cx) / (k0 * 0.05), (py - foot0) / (k0 * 0.014), 3);
    add(p, ELECTRIC, pool * (0.35 + 1.25 * step(0.42, 0.62, wave)));
    for (const o of [-0.115, 0, 0.115]) {
      const x = px - cx - o * k0, hw = 0.0185 * k0, hh = (foot0 - top0) / 2, y = py - (foot0 + top0) / 2, r = hw * 0.62, qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r, d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
      if (d < 0) { const t = clamp(-d / hw); const q = mix3([0.05, 0.62, 1.5], [0.02, 0.3, 1.05], t); for (let i = 0; i < 3; i++) p[i] = mix(p[i], q[i], 0.94); }
      const line = Math.abs(d) / (0.0046 * k0); add(p, [0.92, 1.05, 1.25], Math.exp(-((line / 0.8) ** 2)) * 1.25); add(p, ELECTRIC, 0.62 * Math.exp(-Math.max(0, d) / (0.02 * k0)) * (d > 0 ? 1 : 0.25) + 0.13 * Math.exp(-Math.max(0, d) / (0.12 * k0)));
      if (py > foot0) { const m = Math.exp(-(py - foot0) / (k0 * 0.11)) * Math.exp(-((x / (hw * 1.5)) ** 2)) * (0.45 + 0.9 * wave); add(p, ELECTRIC, m * 0.9); }
    }
    for (const o of [-0.0575, 0.0575]) { const x = (px - cx - o * k0) / (0.047 * k0), y = (py - top0 + 0.02 * k0) / (0.0085 * k0), d = Math.hypot(Math.max(0, Math.abs(x) - 0.86) * 5.5, y); tube(p, d, CORAL, 0.9); }
    const v = 1 - 0.4 * step(0.55, 1.3, Math.hypot(s * 0.8, (py / H - 0.46) * 1.7));
    const grain = (chance(px * 3 + 1, py * 5 + 2) - 0.5) * 0.014;
    return [film(p[0] * v + grain), film(p[1] * v + grain), film(p[2] * v + grain), 255];
  };
}

/* ---------- the emblem: a ball in front of two bats and stumps of light. A coral lamp on the left, a blue one on the right. In units of the ball's radius. */
const SUN = norm([-0.52, -0.68, 0.72]);
const LAMPS = [[norm([-0.8, -0.42, 0.62]), [1.42, 0.5, 0.42]], [norm([0.84, -0.3, 0.5]), [0.22, 0.66, 1.6]], [norm([-0.1, -0.9, 0.55]), [0.5, 0.46, 0.62]]];
const lit = (n, base, { shine = 0.3, hard = 30, rim = 0.25 } = {}) => {
  const c = [base[0] * 0.17, base[1] * 0.13, base[2] * 0.3];
  for (const [at, col] of LAMPS) { const d = Math.max(0, dot(n, at)), h = norm([at[0], at[1], at[2] + 1]), sp = Math.pow(Math.max(0, dot(n, h)), hard) * shine; for (let i = 0; i < 3; i++) c[i] += col[i] * (base[i] * d * 0.92 + sp); }
  const f = Math.pow(1 - Math.max(0, n[2]), 2.6) * rim, side = n[0]; add(c, side > 0 ? [0.1, 0.62, 1.7] : [1.5, 0.3, 0.32], f * Math.min(1, Math.abs(side) * 1.5));
  return c;
};
function ball(x, y) {
  const r2 = x * x + y * y; if (r2 > 1.0) return null;
  const n = [x, y, Math.sqrt(1 - r2)];
  /* turn it, so the seam runs a little across */
  const a = -0.38, b = 0.36, c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(b), s2 = Math.sin(b);
  const q0 = [n[0] * c1 - n[1] * s1, n[0] * s1 + n[1] * c1, n[2]], q = [q0[0] * c2 - q0[2] * s2, q0[1], q0[0] * s2 + q0[2] * c2];
  const along = Math.atan2(q[1], q[2]), off = Math.abs(q[0]), side = Math.sign(q[0]) || 1;
  const leather = clouds(q[0] * 7 + 20, along * 5 + 9, 4), grain = noise(q[0] * 62 + 40, along * 62 + 40) - 0.5, grain2 = noise(q[0] * 62 + 40.7, along * 62 + 40) - 0.5, grain3 = noise(q[0] * 62 + 40, along * 62 + 40.7) - 0.5;
  let base = mix3([0.5, 0.022, 0.03], [0.76, 0.055, 0.05], leather);
  let bump = [(grain - grain2) * 0.24, (grain - grain3) * 0.24], shine = 0.62, hard = 46;
  const quarter = Math.abs(Math.abs(along) - Math.PI / 2 + 0.55); if (quarter < 0.012 && off > 0.24) { base = times(base, 0.55); }
  /* the seam: three rows of thread on each side of the join */
  if (off < 0.232) {
    base = mix3(base, [0.4, 0.02, 0.026], 1 - step(0.2, 0.232, off)); shine = 0.3;
    for (const [i, row] of [0.046, 0.112, 0.178].entries()) {
      const N = 46, u = (along / Math.PI) * N + i * 0.5 + off * side * 9, d = Math.hypot((off - row) / 0.026, ((u - Math.floor(u) - 0.5) * 2) / 0.74), m = 1 - step(0.72, 1.06, d);
      if (m > 0) { const over = clamp(1 - d); base = mix3(base, mix3([0.6, 0.53, 0.42], [1.0, 0.95, 0.84], over), m); bump = [((off - row) / 0.026) * side * 0.42 * m, ((u - Math.floor(u) - 0.5) * 2) * 0.32 * m]; shine = 0.12; hard = 12; } else if (d < 1.55) base = times(base, 0.7);
    }
    if (off < 0.01) base = [0.13, 0.008, 0.01];
  }
  const m = norm([n[0] + bump[0], n[1] + bump[1], n[2]]);
  const out = lit(m, base, { shine, hard, rim: 1.15 });
  add(out, [1, 0.62, 0.5], 0.13 * Math.pow(Math.max(0, dot(m, SUN)), 5)); // the sheen of polish
  const wx = (n[0] + 0.4) * 1.5 - (n[1] + 0.46) * 0.55, wy = (n[1] + 0.46) * 1.9 + (n[0] + 0.4) * 0.6; add(out, [1, 0.98, 0.95], (1 - step(0.2, 0.33, Math.hypot(wx, wy) + (noise(q[0] * 40, along * 40) - 0.5) * 0.05)) * 0.3);
  const e = step(1, 0.965, Math.sqrt(r2)); return [...times(out, 0.55 + 0.45 * step(1.0, 0.86, Math.sqrt(r2))), e];
}
/** One bat, upright: `v` runs from the top of the handle (-2.75) to the toe (2.55), `u` across. */
function bat(u, v, tone) {
  const TOP = -2.75, SHOULDER = -0.98, TOE = 2.55, HALF = 0.56;
  const inHandle = v > TOP && v < SHOULDER + 0.16 && Math.abs(u) < 0.165;
  const curve = v < SHOULDER + 0.34 ? 0.165 + (HALF - 0.165) * step(SHOULDER - 0.12, SHOULDER + 0.34, v) : HALF;
  const toe = v > TOE - 0.34 ? Math.sqrt(Math.max(0, 1 - ((v - (TOE - 0.34)) / 0.34) ** 2)) * 0.34 + (HALF - 0.34) : HALF;
  const half = Math.min(curve, toe), blade = v > SHOULDER - 0.12 && v < TOE && Math.abs(u) < half;
  if (!inHandle && !blade) return null;
  let base, n, shine = 0.16, hard = 18;
  if (blade && !(inHandle && v < SHOULDER + 0.02)) {
    const e = (half - Math.abs(u)), round = 1 - step(0, 0.13, e), ridge = clamp(Math.abs(u) / HALF);
    n = norm([Math.sign(u) * (0.3 * ridge + round * 1.15), v > TOE - 0.4 ? step(TOE - 0.4, TOE, v) * 0.7 : -0.04, 1]);
    const wave = clouds(u * 2 + 3, v * 0.5, 3) * 1.6, line = Math.sin((u * 13 + wave) * Math.PI) * 0.5 + 0.5, fibre = noise(u * 90, v * 5);
    base = mix3([0.78, 0.55, 0.3], [0.96, 0.8, 0.55], 0.32 + 0.68 * Math.pow(line, 0.6)); base = times(base, 0.9 + 0.17 * fibre);
    const splice = v < 0.02 && Math.abs(u) < 0.165 * (1 - (v - SHOULDER) / 1.05); if (splice) base = times(mix3(base, [0.66, 0.42, 0.2], 0.5), 0.96);
    /* its colours: a broad flash, and a band by the toe */
    const d = v - Math.abs(u) * 0.8;
    if (d > 0.05 && d < 0.62) { base = mix3(tone[0], tone[1], clamp((d - 0.05) / 0.57)); shine = 0.42; hard = 34; } else if (d >= 0.67 && d < 0.77) { base = [0.95, 0.96, 0.98]; shine = 0.4; } else if (d >= 0.82 && d < 1.02) { base = tone[2]; shine = 0.42; hard = 34; }
    if (v > 1.86 && v < 2.0) { base = tone[2]; shine = 0.35; } else if (v > 2.05 && v < 2.1) base = tone[0];
  } else {
    const w = 0.165, k = clamp(Math.abs(u) / w), z = Math.sqrt(Math.max(0, 1 - k * k)), coil = (v * 8.6 + u * 2.4), f = coil - Math.floor(coil), rib = Math.sin(f * Math.PI);
    n = norm([(u / w) * 1.0, (f - 0.5) * 1.15, z + 0.22]); base = mix3(times(tone[3], 0.45), tone[3], Math.pow(rib, 0.6)); shine = 0.26; hard = 16;
    if (v < TOP + 0.13) { base = tone[1]; n = norm([(u / w) * 1.1, -0.7, 0.6]); }
  }
  const edge = blade ? half - Math.abs(u) : 0.165 - Math.abs(u), end = Math.min(edge, v - TOP, TOE - v);
  return [...lit(n, base, { shine, hard, rim: 0.34 }), step(0, 0.03, end)];
}
/** Three tubes of light, with the bails flying off. */
function stumps(c, cover, x, y) {
  const TOP = -2.3, FOOT = 2.3; let glow = 0;
  for (const o of [-0.62, 0, 0.62]) {
    const hw = 0.125, r = 0.085, qx = Math.abs(x - o) - hw + r, qy = Math.abs(y - (TOP + FOOT) / 2) - (FOOT - TOP) / 2 + r, d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
    if (d < 0.01) { const a = 1 - step(-0.01, 0.01, d); const q = mix3([0.05, 0.62, 1.5], [0.02, 0.28, 1.0], clamp(-d / 0.1)); for (let i = 0; i < 3; i++) c[i] = mix(c[i], q[i], a * 0.95); cover = Math.max(cover, a); }
    const l = Math.exp(-((Math.abs(d) / 0.026) ** 2)), g = 0.75 * Math.exp(-Math.max(0, d) / 0.12) * (d > 0 ? 1 : 0.2) + 0.15 * Math.exp(-Math.max(0, d) / 0.5); add(c, [0.92, 1.05, 1.25], l * 1.25); add(c, ELECTRIC, g); glow = Math.max(glow, l, g * 0.95);
  }
  for (const [bx, by, turn] of [[-0.42, -2.86, -0.5], [0.5, -2.98, 0.72]]) { const u = (x - bx) * Math.cos(turn) + (y - by) * Math.sin(turn), v = -(x - bx) * Math.sin(turn) + (y - by) * Math.cos(turn), d = Math.hypot(Math.max(0, Math.abs(u) - 0.27), v) / 0.062; tube(c, d, CORAL, 0.95); glow = Math.max(glow, clamp(Math.exp(-((d / 0.95) ** 4)) + 0.5 * Math.exp(-d * 0.62))); }
  return Math.max(cover, clamp(glow));
}
const BLUE = [[0.05, 0.24, 0.72], [0.1, 0.52, 1.0], [0.98, 0.42, 0.05], [0.06, 0.25, 0.66]], FIRE = [[0.8, 0.12, 0.04], [1.0, 0.52, 0.08], [0.07, 0.3, 0.8], [0.95, 0.4, 0.05]];
const TILT = 0.66; // radians
const turned = (x, y, a) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
/** How much of a soft shadow lies here. */
const shade = (hit, x, y, soft) => { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) if (hit(x + i * soft, y + j * soft)) s += 1 / 9; return s; };
const one = (x, y) => bat(...turned(x, y - 0.12, TILT), BLUE), two = (x, y) => bat(...turned(x, y - 0.12, -TILT), FIRE);
/** The emblem at a point: colour and cover, laid over `c`. */
function emblem(c, cover, x, y) {
  const lay = (p) => { if (!p) return; const a = p[3]; for (let i = 0; i < 3; i++) c[i] = mix(c[i], p[i], a); cover = Math.max(cover, a); };
  const dark = (hit, dx, dy, soft, k) => { const s = shade(hit, x - dx, y - dy, soft) * k; if (s > 0) { for (let i = 0; i < 3; i++) c[i] *= 1 - s; cover = Math.max(cover, s * 0.9); } };
  cover = stumps(c, cover, x, y);
  dark(one, 0.13, 0.17, 0.09, 0.62); lay(one(x, y));
  dark(two, 0.13, 0.17, 0.09, 0.62); lay(two(x, y));
  const d = Math.hypot(x - 0.12, y - 0.17); const s = (1 - step(0.86, 1.3, d)) * 0.72; if (s > 0) { for (let i = 0; i < 3; i++) c[i] *= 1 - s; cover = Math.max(cover, s * 0.9); }
  lay(ball(x, y));
  return cover;
}

const boxed = (x, y, hw, hh, r) => { const qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };

function back({ W, H, k, puffs }) {
  const cx = W / 2, cy = H / 2, S = Math.min(W, H) / 560; // drawn for a card 560 wide
  const R = 70 * k * S, U = 330 * S; // the ball, and the size the powder is measured in
  return (px, py) => {
    const x = px - cx, y = py - cy, d = Math.hypot(x, y), a = Math.atan2(y, x), warm = clamp(0.5 - x / W * 0.8 + y / H * 0.7);
    const c = mix3(mix3([0.03, 0.05, 0.24], [0.14, 0.024, 0.12], warm), mix3([0.007, 0.01, 0.05], [0.05, 0.008, 0.035], warm), step(0, Math.hypot(cx, cy) * 0.92, d));
    /* a fine net, as on every playing card, only just there */
    const P = 30 * S, u = (x + y * 0.62) / P, v = (x - y * 0.62) / P, du = Math.abs(u - Math.round(u)) * P, dv = Math.abs(v - Math.round(v)) * P;
    add(c, mix3([0.1, 0.32, 0.95], [0.8, 0.14, 0.32], warm), (Math.max(1 - step(0.2 * S, 1.5 * S, du), 1 - step(0.2 * S, 1.5 * S, dv)) * 0.16 + Math.exp(-((Math.hypot(du, dv) / (2.6 * S)) ** 2)) * 0.3) * step(R * 1.4, R * 3.6, d));

    powder(c, x / U, y / U, puffs, (sx, sy, n) => { const t = step(-0.24, 0.26, (sy - sx * 0.62) + (n - 0.5) * 0.85); return mix3(mix3([0.03, 0.2, 0.8], [0.07, 0.68, 1.35], clamp(n * 1.5 - 0.3)), mix3([0.55, 0.05, 0.22], [1.25, 0.26, 0.3], clamp(n * 1.5 - 0.25)), t); }, 4.2);
    sparks(c, px, py, 560 * S, 0.1 * Math.exp(-((d / (300 * S)) ** 2)) + 0.012);

    /* the frame: a tube of blue light, and a coral one inside it that is open in the middle of every side */
    const e = boxed(x, y, cx, cy, 34 * S); tube(c, Math.abs(e + 19 * S) / (3.3 * S), ELECTRIC, 0.92);
    const e2 = boxed(x, y, cx - 37 * S, cy - 37 * S, 17 * S), side = Math.min(Math.abs(x) / (cx - 37 * S), Math.abs(y) / (cy - 37 * S)); { const open = step(0.5, 0.62, side); if (open > 0) tube(c, Math.abs(e2) / (1.9 * S), CORAL, 0.82 * open); }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const bd = Math.hypot(x - sx * (cx - 62 * S), y - sy * (cy - 62 * S)) / (8.5 * S); if (bd < 1.3) { const b = ball(((x - sx * (cx - 62 * S)) / (8.5 * S)), ((y - sy * (cy - 62 * S)) / (8.5 * S))); if (b) for (let i = 0; i < 3; i++) c[i] = mix(c[i], b[i], b[3]); } }

    /* the emblem, in a ring of light */
    const M = R * 2.12; { const gap = Math.abs(Math.sin(a * 1 + 0.02)) > 0.985 ? 0 : 1; tube(c, Math.abs(d - M) / (2.5 * S), mix3(ELECTRIC, CORAL, step(-0.35, 0.35, (y - x * 0.5) / M)), 0.72 * (0.4 + 0.6 * gap)); }
    emblem(c, 1, x / R, y / R);
    const vig = 1 - 0.38 * step(0.7, 1.12, Math.max(Math.abs(x) / cx, Math.abs(y) / cy) * 0.55 + (d / Math.hypot(cx, cy)) * 0.6), grain = (chance(px * 7 + 1, py * 3 + 2) - 0.5) * 0.014;
    return [film(c[0] * vig + grain), film(c[1] * vig + grain), film(c[2] * vig + grain), 255];
  };
}

const PLUME = { turn: 0.03, puffs: [[-0.05, -0.27, 0.3, 0.24, 1.0], [0.16, -0.13, 0.24, 0.19, 0.75], [-0.24, 0.13, 0.25, 0.17, 0.85], [0.22, 0.15, 0.25, 0.17, 0.85], [0.0, 0.27, 0.28, 0.13, 0.6], [-0.4, 0.0, 0.17, 0.18, 0.42], [0.42, 0.0, 0.17, 0.16, 0.42]] };

const PICTURES = {
  ground: { file: 'cricket-ground.jpg', shader: ground, W: 1080, H: 2200, eye: 0.6, focus: 1270, high: 1.05, near: 2.45, dim: 0.62, plume: { at: 0.36, ...PLUME }, fine: 1, quality: 80 },
  wide: { file: 'cricket-ground-wide.jpg', shader: ground, W: 1680, H: 860, eye: 0.6, focus: 860, high: 1.05, near: 3.1, dim: 0.62, plume: { at: 0.4, ...PLUME, puffs: [...PLUME.puffs, [-0.78, -0.06, 0.34, 0.26, 0.62], [0.8, 0.02, 0.34, 0.26, 0.62], [-1.2, 0.2, 0.3, 0.2, 0.4], [1.22, -0.18, 0.3, 0.22, 0.4]] }, fine: 1, quality: 80 },
  back: { file: 'cricket-back.jpg', shader: back, W: 560, H: 818, k: 0.98, puffs: [[0.12, -0.46, 0.44, 0.36, 1.0], [-0.14, 0.44, 0.44, 0.36, 1.0], [0.38, -0.02, 0.26, 0.3, 0.55], [-0.4, 0.04, 0.26, 0.3, 0.55]], fine: 2, quality: 86 },
  broad: { file: 'cricket-back-wide.jpg', shader: back, W: 1000, H: 794, k: 0.86, puffs: [[0.42, -0.34, 0.48, 0.36, 1.0], [-0.42, 0.34, 0.48, 0.36, 1.0], [0.1, -0.3, 0.36, 0.3, 0.6], [-0.1, 0.32, 0.36, 0.3, 0.6]], fine: 2, quality: 86 },
};

if (isMainThread) {
  const [where = 'sharp', ...only] = process.argv.slice(2);
  const sharp = createRequire(import.meta.url)(where);
  const at = (name) => fileURLToPath(new URL(`../../assets/${name}`, import.meta.url));
  for (const [name, p] of Object.entries(PICTURES)) {
    if (only.length && !only.includes(name)) continue;
    const began = Date.now(), n = 6, pixels = Buffer.alloc(p.W * p.H * 4);
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, failed) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { name, i, n } });
      worker.on('message', ({ y, row }) => Buffer.from(row).copy(pixels, y * p.W * 4));
      worker.on('error', failed); worker.on('exit', done);
    })));
    const image = sharp(pixels, { raw: { width: p.W, height: p.H, channels: 4 } });
    const info = await (p.file.endsWith('.png') ? image.png({ compressionLevel: 9, palette: true, quality: 95, dither: 1 }) : image.flatten({ background: '#0b0b26' }).jpeg({ quality: p.quality, mozjpeg: true })).toFile(at(p.file));
    console.log(p.file, `${p.W}x${p.H}`, `${Math.round(info.size / 1024)} KB`, `${((Date.now() - began) / 1000).toFixed(1)} s`);
  }
} else {
  const { name, i, n } = workerData, p = PICTURES[name], colour = p.shader(p), k = p.fine;
  for (let y = i; y < p.H; y += n) {
    const row = new Uint8Array(p.W * 4);
    for (let x = 0; x < p.W; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < k; sy++) for (let sx = 0; sx < k; sx++) { const q = colour(x + (sx + 0.5) / k, y + (sy + 0.5) / k); const a = q[3] / 255; sum[0] += q[0] * a; sum[1] += q[1] * a; sum[2] += q[2] * a; sum[3] += a; }
      const a = sum[3] || 1; row[x * 4] = clamp(sum[0] / a, 0, 255); row[x * 4 + 1] = clamp(sum[1] / a, 0, 255); row[x * 4 + 2] = clamp(sum[2] / a, 0, 255); row[x * 4 + 3] = (sum[3] / (k * k)) * 255;
    }
    parentPort.postMessage({ y, row }, [row.buffer]);
  }
}
