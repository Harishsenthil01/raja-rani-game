// Draws the back of a WWE card, upright and lying: a champion's plate with a star of steel and gold on quilted leather.
// It is made in the same workshop as the logos (../names/tools.mjs).
//
//   node back.mjs <path to the sharp package> [folder to write to instead of ../../assets]      (sharp isn't part of the app)
import { fileURLToPath } from 'node:url';

const [lib, folder = fileURLToPath(new URL('../../assets', import.meta.url))] = process.argv.slice(2);

async function back(size, file, shown) {
  const T = await import(`../names/tools.mjs?${size}`);
  const { METAL, N, OUT: [w, h], Picture, blur, both, clamp, clouds, cover, field, grown, hex, metal, mix3, moved, noise, relief, sparkle, step, thick, use, within, without, word } = T;
  use(lib);
  const pic = new Picture(), cx = w / 2, cy = h / 2, all = new Float32Array(N).fill(1), P = Math.round(Math.sqrt(N / (w * h))) * w; // points in a row
  const px = (i) => [(i % P) / (P / w), Math.floor(i / P) / (P / w)];

  // ---- quilted leather: diamonds, a seam between them, a stud of gold where seams meet
  const A = 78, height = (x, y) => { const u = ((x - cx) / A + (y - cy) / (A * 1.28)), v = ((x - cx) / A - (y - cy) / (A * 1.28)), a = Math.abs(Math.sin(u * Math.PI)), b = Math.abs(Math.sin(v * Math.PI)); return (a * b) ** 0.42; };
  const lamp = (x, y) => { const far = Math.hypot((x - cx) / (w * 0.62), (y - cy) / (h * 0.62)); return 1.12 - 0.78 * step(0.15, 1.15, far) + 0.22 * Math.exp(-(((x - cx * 0.55) / (w * 0.3)) ** 2 + ((y - h * 0.12) / (h * 0.2)) ** 2)); };
  pic.lay(all, (i) => {
    const [x, y] = px(i), e = 1.2, q = height(x, y), gx = (height(x + e, y) - height(x - e, y)) / (2 * e) * 26, gy = (height(x, y + e) - height(x, y - e)) / (2 * e) * 26;
    const l = Math.hypot(gx, gy, 1), lit = (gx * 0.5 + gy * 0.72 + 0.55) / l, grain = 0.9 + 0.2 * clouds(x / 3.2, y / 3.2, 3) * 1.0, seam = step(0.36, 0.1, q), k = clamp(0.32 + lit * 0.72) * lamp(x, y) * grain * (1 - seam * 0.62);
    const c = mix3(hex('#6d0713'), hex('#f0293a'), clamp(k)); return [c[0] * (0.5 + k * 0.62), c[1] * (0.45 + k * 0.6), c[2] * (0.45 + k * 0.6)];
  });
  const studs = [], span = (n) => Array.from({ length: n * 2 + 1 }, (_, i) => i - n);
  for (const a of span(9)) for (const b of span(9)) { const x = cx + ((a + b) / 2) * A, y = cy + ((a - b) / 2) * A * 1.28; if (x > 58 && x < w - 58 && y > 58 && y < h - 58) studs.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.4"/>`); }
  const st = await cover(studs.join('')), sd = field(st);
  pic.lay(moved(blur(grown(sd, 2), 3), 0, 3), [0.12, 0, 0.01], 0.8); pic.lay(grown(sd, 1.8), hex('#3f0208')); pic.lay(st, metal(METAL.gold, relief(sd, 7.4, { round: true }), { top: 0, bottom: 1, bright: 0.06 }));

  // ---- the frame: a band of gold with a line of black in it
  const frame = async (inset, r, width) => without(await cover(`<rect x="${inset}" y="${inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="${r}"/>`), await cover(`<rect x="${inset + width}" y="${inset + width}" width="${w - (inset + width) * 2}" height="${h - (inset + width) * 2}" rx="${Math.max(4, r - width)}"/>`));
  const outer = await frame(16, 26, 13), od = field(outer), line = await frame(37, 14, 3);
  pic.lay(moved(blur(outer, 6), 0, 5), [0.08, 0, 0.01], 0.75); pic.lay(grown(od, 2.4), hex('#2a0106')); pic.lay(outer, metal(METAL.gold, relief(od, 6.5, { round: true }), { top: 0, bottom: h, horizon: 0.5 })); pic.lay(line, hex('#f3c04b'), 0.85);

  // ---- the plate: wings of a belt, a round plate in front
  // (as large as the card allows: the wings on its narrow side are a little shorter)
  const R = Math.min(w, h) * 0.364, s = R / 200, near = 0.915, [sx, sy] = w < h ? [near, 1] : [1, near], at = (list, k) => `<path d="${list}" transform="translate(${cx} ${cy}) scale(${(s * k).toFixed(4)} ${s.toFixed(4)})"/>`, pair = (k) => `${at(wing, k)}<g transform="translate(${cx * 2} 0) scale(-1 1)">${at(wing, k)}</g>`;
  const wing = 'M-140 -112C-190 -128 -232 -106 -258 -66L-246 0L-258 66C-232 106 -190 128 -140 112Z', wings = await cover(`${pair(sx)}<g transform="rotate(90 ${cx} ${cy})">${pair(sy)}</g>`), wd = field(wings);
  const disc = await cover(`<circle cx="${cx}" cy="${cy}" r="${R}"/>`), dd = field(disc);
  pic.lay(moved(blur(both(wings, disc), 13), 0, 13), [0.05, 0, 0], 0.85);
  pic.lay(grown(wd, 5), hex('#1c0104')); pic.lay(wings, metal(METAL.gold, relief(wd, 11, { soft: 0.9 }), { top: cy - R * 1.3, bottom: cy + R * 1.3, horizon: 0.5 }));
  const small = [[-1, 0, sx], [1, 0, sx], [0, -1, sy], [0, 1, sy]].map(([x, y, k]) => star(cx + x * s * (k < 1 ? 221.5 : 227), cy + y * s * (k < 1 ? 221.5 : 227), (k < 1 ? 12 : 15.5) * s, 0)).join(''), sm = await cover(small), smd = field(sm);
  pic.lay(grown(smd, 2.5), hex('#5e0a10')); pic.lay(sm, metal(METAL.steel, relief(smd, 12 * s, { soft: 0.6, high: 0.8 }), { top: 0, bottom: h, horizon: 0.99, bright: 0.1 }));
  pic.lay(grown(dd, 6), hex('#1c0104')); pic.lay(disc, metal(METAL.gold, relief(dd, 13 * s, { soft: 0.9 }), { top: cy - R, bottom: cy + R, horizon: 0.5 }));
  const beads = await cover(Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * Math.PI * 2; return `<circle cx="${(cx + Math.cos(a) * R * 0.925).toFixed(1)}" cy="${(cy + Math.sin(a) * R * 0.925).toFixed(1)}" r="${(5.4 * s).toFixed(1)}"/>`; }).join('')), bd = field(beads);
  pic.lay(grown(bd, 1.8), hex('#5c2e05'), 0.8); pic.lay(beads, metal(METAL.gold, relief(bd, 5 * s, { round: true }), { top: 0, bottom: 1, bright: 0.12 }));
  // black enamel with rays, and a ring round it
  const r1 = R * 0.855, inner = await cover(`<circle cx="${cx}" cy="${cy}" r="${r1}"/>`), id = field(inner);
  pic.lay(grown(id, 2.6), hex('#4a2204'));
  pic.lay(inner, (i, x, y) => { const a = Math.atan2(y - cy, x - cx), r = Math.hypot(x - cx, y - cy) / r1, ray = step(-0.1, 0.1, Math.sin(a * 20)), c = mix3(mix3(hex('#4b505e'), hex('#23262f'), ray), hex('#07080b'), step(0.1, 1.0, r)), e = step(15 * s, 0, id[i]) * 0.6; return c.map((v) => v * (1 - e)); });
  const ring = without(grown(id, -13 * s), grown(id, -17.5 * s)); pic.lay(ring, hex('#ef2f3f'), 0.95);
  // ---- the star: steel with a rim of gold, five sharp edges, and light on it
  const big = await cover(star(cx, cy + R * 0.045, R * 0.83)), gd = field(big), rim = grown(gd, 9 * s), rd = field(rim), deep = thick(rim, 0, 1, 11 * s);
  pic.lay(blur(grown(rd, 8), 20), hex('#ff3546'), 0.55); pic.lay(moved(blur(grown(rd, 3), 8), 0, 10), [0, 0, 0], 0.85);
  pic.lay(grown(field(deep.cover), 3.4), hex('#170203')); pic.lay(deep.cover, (i) => mix3(hex('#a8620f'), hex('#3d1b03'), deep.deep[i]));
  pic.lay(rim, metal(METAL.gold, relief(rd, 9 * s, { soft: 0.7 }), { top: cy - R * 0.8, bottom: cy + R * 0.8, horizon: 0.5 }));
  pic.lay(big, facets(cx, cy + R * 0.045, R * 0.83));
  for (const [x, y, z] of [[cx, cy - R * 0.74, 0.3], [cx - R * 0.66, cy - R * 0.68, 0.22], [w - 30, 30, 0.12], [30, h - 30, 0.12]]) pic.lay(sparkle(x, y, R * z), [1, 0.98, 0.94], 0.92);
  console.log(file, Math.round((await pic.photo(`${folder}/${file}`, 86, shown)) / 1024), 'KB');

  function star(x, y, r, t = 0) { return `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = t - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.44 : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L')}Z"/>`; }
  /** A star cut like a stone: every arm has a light and a dark side. */
  function facets(x0, y0, r) {
    return (i, x, y) => {
      const a = Math.atan2(y - y0, x - x0) + Math.PI / 2, k = ((a / (Math.PI * 2 / 5)) % 1 + 1) % 1, arm = Math.round(a / ((Math.PI * 2) / 5)), left = k > 0.5, base = (arm * 2 * Math.PI) / 5 - Math.PI / 2, nx = Math.cos(base + (left ? -1.15 : 1.15)), ny = Math.sin(base + (left ? -1.15 : 1.15));
      const lit = clamp(0.5 - nx * 0.3 - ny * 0.36), d = Math.hypot(x - x0, y - y0) / r, brushed = (noise(x / 1.1, y / 42) - 0.5) * 0.08, t = clamp(lit * 0.78 + 0.24 + (0.5 - d) * 0.12 + brushed);
      return METAL.steel(t);
    };
  }
}
await back('600x876', 'card-back.jpg', [480, 701]);
await back('900x715', 'card-back-wide.jpg');
