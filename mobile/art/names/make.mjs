// Draws the names of the games as logos: Raja Rani, WWE Cards, Paper Bingo and Cricket Cards. (Ace in Cards has its own,
// games/ace/Deco.js.) Everything is worked out here, so nothing belongs to anybody else. The letters are taken from
// Cinzel, Barlow Condensed, Fredoka and Kalam, all under the SIL Open Font Licence; letters.json has just their outlines.
//
//   node make.mjs <path to the sharp package> [raja|wwe|bingo|cricket …] [--preview <folder>]      (sharp isn't part of the app)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { METAL, N, Picture, blur, both, clamp, clouds, cover, field, gem, grown, hex, metal, mix, mix3, moved, noise, ramp, relief, sparkle, spot, step, thick, use, within, without, word } from './tools.mjs';

const mirror = (d) => `${d}<g transform="translate(900 0) scale(-1 1)">${d}</g>`;
const LOGOS = {};

/* ---------- Raja Rani: gold letters on violet enamel, under a crown */
LOGOS.raja = async () => {
  const pic = new Picture();
  const half = 'M450 96C468 128 508 138 560 138L704 138C708 164 730 180 764 176C762 220 778 260 812 302C826 320 838 336 856 354C838 372 826 388 812 406C778 448 762 488 764 532C730 528 708 544 704 570L560 570C508 570 468 578 450 596Z';
  const plate = await cover(mirror(`<path d="${half}"/>`)), pd = field(plate), pn = relief(pd, 9, { soft: 0.8 });
  const letters = await cover([...word('cinzel', 'RAJA', { size: 192, x: 450, y: 350, gap: [-0.1, 0.0, -0.05], wide: 1.02, shape: { J: (u, v) => [u, v > -0.5 ? -0.5 + (v + 0.5) * 0.69 : v] } }), ...word('cinzel', 'RANI', { size: 192, x: 450, y: 567, gap: [-0.1, 0.0, 0.02], wide: 0.98 })].join(''));
  const ld = field(letters), body = thick(letters, 0, 1, 15), bd = field(body.cover);
  // the crown
  const crown = await cover('<path d="M322 152L296 72Q340 118 366 108Q384 84 380 46Q412 98 430 92Q448 74 450 20Q452 74 470 92Q488 98 520 46Q516 84 534 108Q560 118 604 72L578 152Q450 178 322 152Z"/>'.replaceAll('450', '450')), cd = field(crown);
  const tips = [[296, 66, 11], [380, 40, 11], [450, 14, 13], [520, 40, 11], [604, 66, 11]];
  const balls = await cover(tips.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')), balld = field(balls);
  const band = await cover('<path d="M318 134Q450 162 582 134L577 160Q450 188 323 160Z"/>'), bandd = field(band);

  pic.lay(moved(blur(both(plate, body.cover, crown), 13), 0, 12), [0.02, 0, 0.06], 0.62);
  // the plate: a dark rim, a gold frame, enamel with a pattern, a fine gold line
  pic.lay(grown(pd, 7), hex('#1b0836'));
  pic.lay(plate, metal(METAL.gold, pn, { top: 96, bottom: 596 }));
  const enamel = grown(pd, -13);
  pic.lay(enamel, (i, x, y) => {
    const r = Math.hypot((x - 450) / 420, (y - 330) / 300), c = mix3(hex('#7a37d8'), hex('#2a0c5e'), step(0.1, 1.05, r)), u = (x + y) / 17, v = (x - y) / 17, lace = Math.abs(Math.sin(u) * Math.sin(v)), dot = step(0.86, 0.98, Math.cos(u * 2) * Math.cos(v * 2));
    const k = (lace < 0.1 ? 0.13 : 0) + dot * 0.16, edge = step(14, 3, pd[i] - 13) * 0.45; return [c[0] * (1 - edge) + k * 0.8, c[1] * (1 - edge) + k * 0.5, c[2] * (1 - edge) + k];
  });
  pic.lay(within(grown(pd, -20), without(grown(pd, -20), grown(pd, -23))), hex('#e9b949'), 0.8);
  // the letters: a dark edge, their thickness, and the front
  pic.lay(moved(blur(grown(bd, 5), 7), 0, 7), [0.05, 0, 0.12], 0.75);
  pic.lay(grown(bd, 8), hex('#1c0638'));
  pic.lay(body.cover, (i) => mix3(hex('#a8620f'), hex('#4a2204'), body.deep[i]));
  const ln = relief(ld, 13, { soft: 0.9, high: 1.05 });
  const gold = [metal(METAL.gold, ln, { top: 158, bottom: 352 }), metal(METAL.gold, ln, { top: 375, bottom: 569 })];
  pic.lay(letters, (i, x, y) => gold[y < 362 ? 0 : 1](i, x, y));
  // the crown over all of it
  pic.lay(moved(blur(crown, 6), 0, 7), [0.05, 0, 0.12], 0.6);
  pic.lay(both(grown(cd, 6), grown(balld, 5)), hex('#1c0638'));
  pic.lay(crown, metal(METAL.gold, relief(cd, 12, { round: true }), { top: 20, bottom: 176, horizon: 0.66 }));
  pic.lay(band, metal(METAL.gold, relief(bandd, 7, { round: true, high: 1.3 }), { top: 134, bottom: 188, bright: 0.06 }));
  pic.lay(balls, metal(METAL.gold, relief(balld, 12, { round: true }), { top: 0, bottom: 80, bright: 0.08 }));
  for (const [x, y, rx, ry, c] of [[450, 160, 17, 11, '#ff2e55'], [388, 155, 10, 8, '#19d38a'], [512, 155, 10, 8, '#19d38a'], [345, 148, 6, 6, '#fff3f8'], [555, 148, 6, 6, '#fff3f8'], [450, 96, 11, 15, '#ff2e55'], [384, 112, 7, 9, '#3aa0ff'], [516, 112, 7, 9, '#3aa0ff']]) {
    const g = await cover(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`), gd = field(g);
    pic.lay(grown(gd, 2.6), hex('#5c2e05')); pic.lay(g, gem(relief(gd, Math.min(rx, ry), { round: true }), hex(c)));
  }
  for (const [x, y, r] of [[164, 176, 46], [724, 398, 40], [450, 16, 34], [604, 64, 22]]) pic.shine(sparkle(x, y, r), [1, 0.97, 0.85]).lay(sparkle(x, y, r), [1, 0.98, 0.9], 0.55);
  return pic;
};

/* ---------- WWE Cards: steel letters in front of a champion's belt, a red ribbon below */
LOGOS.wwe = async () => {
  const pic = new Picture(), cx = 450, cy = 232;
  const disc = await cover(`<circle cx="${cx}" cy="${cy}" r="216"/>`), dd = field(disc), dn = relief(dd, 13, { soft: 0.9 });
  // the arms of the belt left and right of its plate
  const arms = await cover('<path d="M40 176Q250 132 450 132Q650 132 860 176L880 296Q650 262 450 262Q250 262 20 296Z"/>'), ad = field(arms), an = relief(ad, 9, { soft: 0.9 });
  const arch = (x, y) => [cx + (x - cx) * 1.0, y < 402 ? 402 - (402 - y) * (1 + 0.36 * ((x - cx) / 400) ** 2) : y];
  const letters = await cover(word('barlow', 'WWE', { size: 232, x: 440, y: 402, gap: [0.015, 0.05], wide: 1.33, bend: arch }).join('')), ld = field(letters), body = thick(letters, 0.12, 1, 20), bd = field(body.cover);
  const slant = (x, y) => [x - (y - 487) * 0.17, y];
  const pts = (list) => `<path d="M${list.map(([x, y]) => slant(x, y).map((v) => v.toFixed(1)).join(' ')).join('L')}Z"/>`;
  const tails = await cover(pts([[92, 462], [250, 462], [250, 568], [92, 568], [130, 515]]) + pts([[650, 462], [808, 462], [770, 515], [808, 568], [650, 568]])), td = field(tails);
  const strip = await cover(pts([[170, 432], [730, 432], [730, 544], [170, 544]])), sd = field(strip), sn = relief(sd, 7, { soft: 0.8 });
  const cards = await cover(word('barlow', 'CARDS', { size: 80, x: 452, y: 528, gap: 0.16, wide: 1.28 }).join('')), cd = field(cards);

  pic.lay(moved(blur(both(disc, body.cover, strip, tails, arms), 13), 0, 12), [0, 0, 0], 0.66);
  pic.lay(grown(ad, 6), hex('#0b0608'));
  pic.lay(arms, (i, x, y) => { const c = mix3(hex('#3a1a12'), hex('#170a07'), clamp((y - 130) / 160)), k = 0.75 + 0.5 * clouds(x / 9, y / 9, 3), l = an.x[i] * -0.4 + an.y[i] * -0.8; return c.map((v) => v * k + l * 0.16); });
  const stitch = await cover('<path d="M52 190Q252 146 450 146Q648 146 848 190M32 282Q252 248 450 248Q648 248 868 282" fill="none" stroke="#fff" stroke-width="3.4" stroke-dasharray="13 9" stroke-linecap="round"/>'); pic.lay(stitch, hex('#e0a63a'), 0.9);
  pic.lay(grown(dd, 7), hex('#0b0608'));
  pic.lay(disc, metal(METAL.gold, dn, { top: 16, bottom: 448, horizon: 0.5 }));
  const beads = await cover(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return `<circle cx="${(cx + Math.cos(a) * 201).toFixed(1)}" cy="${(cy + Math.sin(a) * 201).toFixed(1)}" r="6.4"/>`; }).join('')), bdd = field(beads);
  pic.lay(grown(bdd, 2), hex('#5c2e05'), 0.8); pic.lay(beads, metal(METAL.gold, relief(bdd, 6, { round: true }), { top: 0, bottom: 1, bright: 0.12 }));
  const inner = await cover(`<circle cx="${cx}" cy="${cy}" r="186"/>`), ind = field(inner);
  pic.lay(grown(ind, 3), hex('#4a2204'));
  pic.lay(inner, (i, x, y) => { const a = Math.atan2(y - cy, x - cx), r = Math.hypot(x - cx, y - cy) / 186, ray = step(-0.12, 0.12, Math.sin(a * 16)); const c = mix3(mix3(hex('#ff3b3f'), hex('#d3122a'), ray), hex('#4a0410'), step(0.15, 1.05, r)); const e = step(14, 0, ind[i]) * 0.55; return c.map((v) => v * (1 - e)); });
  const star = (x, y, r, t = 0) => `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = t - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.43 : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L')}Z"/>`;
  const stars = await cover(star(450, 88, 36) + star(361, 111, 25, -0.32) + star(539, 111, 25, 0.32)), std = field(stars);
  pic.lay(moved(blur(stars, 4), 0, 5), [0.15, 0, 0.02], 0.7); pic.lay(grown(std, 3), hex('#4a1204')); pic.lay(stars, metal(METAL.gold, relief(std, 26, { soft: 0.7, high: 0.8 }), { top: 50, bottom: 140, horizon: 0.6 }));

  // the letters
  pic.lay(moved(blur(grown(bd, 6), 8), 0, 8), [0, 0, 0], 0.8);
  pic.lay(grown(bd, 11), hex('#0a0507'));
  pic.lay(without(grown(bd, 8.5), grown(bd, 5)), hex('#ff2b3a'), 0.95);
  pic.lay(body.cover, (i) => mix3(hex('#b3121f'), hex('#3c040b'), body.deep[i]));
  pic.lay(letters, metal(METAL.steel, relief(ld, 11, { soft: 0.8, high: 1.1 }), { top: 112, bottom: 404, horizon: 0.57, bright: -0.035, rim: [0.6, 0.06, 0.08] }));

  // the ribbon
  pic.lay(moved(blur(both(strip, tails), 7), 0, 8), [0, 0, 0], 0.65);
  pic.lay(grown(td, 5), hex('#0b0608')); pic.lay(tails, (i, x, y) => mix3(hex('#a3101f'), hex('#4d050e'), clamp((y - 462) / 106) * 0.7 + step(60, 0, Math.min(Math.abs(x - 170), Math.abs(x - 730))) * 0.3));
  pic.lay(grown(sd, 6), hex('#0b0608'));
  pic.lay(strip, metal(METAL.gold, sn, { top: 432, bottom: 544, horizon: 0.5 }));
  const cloth = grown(sd, -8); pic.lay(cloth, (i, x, y) => { const v = clamp((y - 440) / 96), c = mix3(hex('#ff4450'), hex('#a80a1c'), v ** 0.8); return c.map((q) => q * (0.96 + 0.07 * noise(x / 1.4, y / 30))); });
  pic.lay(within(cloth, blur(moved(grown(cd, 3), 0, 5), 3)), hex('#3c040b'), 0.75);
  pic.lay(cards, metal(METAL.steel, relief(cd, 5, { soft: 0.7 }), { top: 446, bottom: 530, horizon: 0.99, bright: 0.18 }));
  for (const [x, y, r] of [[118, 112, 50], [772, 126, 40], [450, 62, 30]]) pic.lay(sparkle(x, y, r), [1, 0.99, 0.96], 0.9);
  return pic;
};

/* ---------- Paper Bingo: letters in crayon, cut out like stickers, on a strip of tape and over a pencil */
LOGOS.bingo = async () => {
  const pic = new Picture(), ink = hex('#1f2352');
  const CRAYON = ['#ef3f4a', '#f58a1f', '#22a35a', '#2f6fe0', '#8d3fc0'].map(hex);
  // the pencil, along x from the tip to the rubber, tilted a little
  const tilt = -0.045, P = (x, y) => { const u = x - 450, v = y - 536; return [(450 + u * Math.cos(tilt) - v * Math.sin(tilt)).toFixed(1), (536 + u * Math.sin(tilt) + v * Math.cos(tilt)).toFixed(1)].join(' '); }, poly = (l) => `<path d="M${l.map(([x, y]) => P(x, y)).join('L')}Z"/>`;
  const at = (x, y) => { const u = x - 450, v = y - 536; return [450 + u * Math.cos(-tilt) - v * Math.sin(-tilt), 536 + u * Math.sin(-tilt) + v * Math.cos(-tilt)]; };
  const pencil = await cover(poly([[118, 536], [206, 508], [752, 508], [786, 508], [786, 564], [206, 564]])), pcd = field(pencil);
  const letters = await Promise.all(word('fredoka', 'BINGO', { size: 224, x: 450, y: 446, gap: [-0.012, -0.0, -0.03, -0.03], wide: 0.86, turn: [-7, 4, -4, 5, -6], lift: [4, 22, 0, 20, 4] }).map((d) => cover(d)));
  const fields = letters.map(field), sticker = fields.map((d) => grown(d, 17)), all = both(...sticker);
  const tape = await cover('<g transform="rotate(-6 286 138)"><path d="M104 90L116 98L104 106L116 114L104 122L116 130L104 138L116 146L104 154L116 162L104 170L116 178L104 186L468 186L456 178L468 170L456 162L468 154L456 146L468 138L456 130L468 122L456 114L468 106L456 98L468 90Z"/></g>'), tpd = field(tape);
  const paper = await cover(`<g transform="rotate(-6 286 138)">${word('kalam', 'Paper', { size: 68, x: 284, y: 165, gap: 0.01, wide: 1.1 }).join('')}</g>`), ppd = field(paper);

  pic.lay(moved(blur(both(all, pencil), 10), 3, 11), [0.12, 0.08, 0.2], 0.42);
  pic.lay(grown(pcd, 4), ink);
  pic.lay(pencil, (i, x, y) => {
    const [u, v] = at(x, y), t = (v - 508) / 56, facet = t < 0.3 ? 1.12 : t < 0.7 ? 1.0 : 0.74; let c;
    const wood = 206 + 16 * Math.abs(Math.sin(t * Math.PI * 3)); if (u < 150) c = hex('#33364f'); else if (u < wood) c = hex('#f3cf9b'); else if (u < 700) c = hex('#ffc526'); else if (u < 746) c = u % 11 < 5 ? hex('#cfd6df') : hex('#8e99a8'); else c = hex('#ff8fa3');
    const grain = u < wood ? 0.94 + 0.1 * noise(u / 14, v / 2) : 1; return c.map((q) => Math.min(1, q * facet * grain + (t > 0.1 && t < 0.2 && u > wood ? 0.22 : 0)));
  });
  // cut out of white paper, one over the other
  letters.forEach((m, k) => {
    const d = fields[k], stick = sticker[k];
    pic.lay(within(moved(blur(stick, 6), 2, 6), k ? both(...sticker.slice(0, k)) : new Float32Array(N)), [0.1, 0.08, 0.25], 0.32);
    pic.lay(grown(d, 21), ink); pic.lay(stick, (i, x, y) => { const s = 0.985 - 0.05 * clouds(x / 40, y / 40, 3) + step(19, 14, -d[i]) * 0; return [s, s, s * 0.985]; });
    const n = relief(d, 20, { round: true, soft: 1.6 }), base = CRAYON[k], dark = base.map((c) => c * 0.62), light = base.map((c) => mix(c, 1, 0.42));
    pic.lay(m, (i, x, y) => {
      const lit = n.x[i] * -0.46 + n.y[i] * -0.7 + n.z[i] * 0.55, stroke = noise((x + y * 0.82) / 3.1, (x - y) / 46) * 0.7 + noise((x + y * 0.8) / 1.5, (x - y) / 30) * 0.3, wax = noise(x * 1.15, y * 1.15);
      const c = lit > 0.55 ? mix3(base, light, clamp((lit - 0.55) * 1.7)) : mix3(dark, base, clamp(lit / 0.55 + 0.1)); const g = clamp(1 - (0.62 - stroke) * 0.32) * (0.97 + 0.06 * wax), w = Math.max(0, stroke - 0.72) * 0.9; return c.map((q) => mix(q * g, 1, w));
    });
    // a shine along the upper edge, as on a drop of glue
    const shine = within(without(grown(d, -9), moved(grown(d, -9), 2.5, 9)), grown(d, -9)); pic.lay(blur(shine, 1), [1, 1, 1], 0.5);
  });
  // the tape over the corner of the first letters
  pic.lay(moved(blur(tape, 5), 1, 6), [0.15, 0.1, 0.2], 0.35);
  pic.lay(grown(tpd, 3.4), ink); pic.lay(tape, (i, x, y) => { const c = mix3(hex('#ffe46b'), hex('#ffcb2e'), clamp((y - 80) / 120)), k = 0.95 + 0.09 * noise(x / 2.2, y / 90) + 0.05 * noise(x / 30, y / 30); return c.map((q) => Math.min(1, q * k)); });
  pic.lay(grown(ppd, 1.2), ink);
  // a number that has been called
  const cross = await cover('<g transform="translate(-4 20) rotate(8 790 122)"><path d="M742 74L838 170M838 74L742 170" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/></g>'), note = await cover('<g transform="translate(-4 20) rotate(8 790 122)"><rect x="726" y="58" width="128" height="128" rx="13"/></g>'), nd = field(note), seven = await cover(`<g transform="translate(-4 20) rotate(8 790 122)">${'<path d="M764 90L818 90L784 158" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>'}</g>`);
  pic.lay(moved(blur(note, 7), 2, 8), [0.12, 0.08, 0.2], 0.4); pic.lay(grown(nd, 4), ink); pic.lay(note, (i, x, y) => { const s = 0.99 - 0.04 * clouds(x / 30, y / 30, 3); return [s, s, s * 0.97]; }); pic.lay(seven, ink); pic.lay(cross, (i, x, y) => { const g = 0.9 + 0.2 * noise((x + y) / 2.2, (x - y) / 26); return [0.94 * g, 0.24 * g, 0.29 * g].map((q) => Math.min(1, q)); }, 0.88);
  return pic;
};

/* ---------- Cricket Cards: ice-blue letters in neon, a bat for the I, and a ball that has just been hit */
LOGOS.cricket = async () => {
  const pic = new Picture();
  const CORAL = hex('#ff4d63'), BLUE = hex('#35b2ff');
  const up = 0.085, rise = (x, y) => [x, y - (x - 450) * up];
  const opts = { size: 190, x: 446, y: 402, gap: [0.03, 0.055, 0.115, 0.03, 0.03, 0.01], wide: 0.96, bend: rise };
  const parts = word('barlow', 'CRICKET', opts), letters = await cover(parts.filter((_, i) => i !== 2).join('')), ld = field(letters), body = thick(letters, 0.25, 1, 16), bd = field(body.cover);
  // the bat stands where the I was, as tall as the letters and leaning like them
  const bx = spot('barlow', 'CRICKET', opts, 2) + 6, by = 402 - (bx - 450) * up - 92, lean = 0.2, B = (u, v) => `${(bx + u + -v * lean).toFixed(1)} ${(by + v).toFixed(1)}`, blade = await cover(`<path d="M${B(-23, -66)}Q${B(-23, -84)} ${B(-8, -90)}L${B(8, -90)}Q${B(23, -84)} ${B(23, -66)}L${B(27, 82)}Q${B(27, 106)} ${B(0, 108)}Q${B(-27, 106)} ${B(-27, 82)}Z"/>`), bld = field(blade);
  const grip = await cover(`<path d="M${B(-8.5, -86)}L${B(-8.5, -196)}Q${B(-8.5, -206)} ${B(0, -206)}Q${B(8.5, -206)} ${B(8.5, -196)}L${B(8.5, -86)}Z"/>`), gd = field(grip);
  // the ball
  const [ox, oy, or] = [742, 98, 74], ball = await cover(`<circle cx="${ox}" cy="${oy}" r="${or}"/>`), od = field(ball);
  const slant = (x, y) => [x - (y - 487) * 0.17, y - (x - 450) * up], pts = (list) => `<path d="M${list.map(([x, y]) => slant(x, y).map((v) => v.toFixed(1)).join(' ')).join('L')}Z"/>`;
  const strip = await cover(pts([[214, 438], [706, 438], [706, 540], [214, 540]])), sd = field(strip), cards = await cover(word('barlow', 'CARDS', { size: 72, x: 458, y: 524, gap: 0.2, wide: 1.28, bend: rise }).join('')), cd = field(cards);

  const whole = both(body.cover, blade, grip, ball, strip);
  pic.lay(moved(blur(whole, 13), 0, 11), [0, 0, 0.06], 0.66);
  // the powder it was hit through: thick behind the ball, thinner and darker the longer ago
  const trail = new Float32Array(N), wide = Math.round(Math.sqrt(N * 1.5)), k = wide / 900, dust = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = (i % wide) / k, y = Math.floor(i / wide) / k, t = (ox - x) / 640; if (t < -0.06 || t > 1) continue;
    const q = Math.max(0, t), mid = oy + 6 + q ** 1.5 * 250, half = mix(or * 0.86, 58, q ** 0.6), d = (y - mid) / half, n = clouds(x / 58 + 3, y / 34 + x / 200, 5), fine = clouds(x / 17, y / 12, 4);
    trail[i] = clamp((Math.exp(-d * d * 1.15) * (1 - q) ** 0.42 * 1.3 - 0.3 + (n - 0.5) * 1.0 + (fine - 0.5) * 0.35) * 1.9) * step(1, 0.7, q) * step(-0.06, 0.02, t);
    if (Math.abs(d) < 2.1 && noise(x * 0.33 + 9, y * 0.33) > 0.86) dust[i] = clamp((noise(x * 0.33 + 9, y * 0.33) - 0.86) * 22) * Math.exp(-d * d * 0.45) * (1 - q);
  }
  pic.lay(blur(trail, 0.7), (i, x, y) => { const t = clamp((ox - x) / 640), n = clouds(x / 44, y / 26, 4) - clouds(x / 44 - 0.14, y / 26 - 0.2, 4), c = mix3(mix3(hex('#ff9a6b'), hex('#ff4060'), step(0, 0.3, t)), hex('#7d1a8f'), step(0.3, 1, t)); return c.map((v) => clamp(v * (0.86 + n * 3.4))); }, 0.96);
  pic.lay(dust, hex('#ffb199'), 0.9);
  // the ribbon under the letters
  pic.lay(grown(sd, 6), hex('#070a26')); pic.lay(blur(grown(sd, 5), 9), CORAL, 0.35);
  pic.lay(strip, metal(METAL.ice, relief(sd, 5, { soft: 0.7 }), { top: 400, bottom: 580, horizon: 0.99, bright: 0.1 }));
  pic.lay(grown(sd, -6), (i, x, y) => { const c = mix3(mix3(hex('#ff5a6e'), hex('#d81b7a'), clamp((x - 200) / 520)), hex('#7a0f56'), clamp((y - 440 + (x - 450) * up) / 100) ** 1.4 * 0.55); return c; });
  pic.lay(within(grown(sd, -6), blur(moved(grown(cd, 3), 0, 5), 3)), hex('#4a0636'), 0.7);
  pic.lay(cards, metal(METAL.ice, relief(cd, 4.5, { soft: 0.7 }), { top: 380, bottom: 560, horizon: 0.99, bright: 0.2 }));
  // the letters: neon round a dark edge
  pic.lay(blur(grown(bd, 9), 12), BLUE, 0.75);
  pic.lay(grown(bd, 9), hex('#060a2a')); pic.lay(without(grown(bd, 9.5), grown(bd, 6.4)), hex('#6fd0ff'));
  pic.lay(body.cover, (i) => mix3(hex('#1668d6'), hex('#08154f'), body.deep[i]));
  pic.lay(letters, metal(METAL.ice, relief(ld, 10, { soft: 0.8, high: 1.1 }), { top: 190, bottom: 424, horizon: 0.55, bright: 0.02, rim: [0.45, 0.1, 0.2] }));
  // the bat
  const bat = both(blade, grip), batd = field(bat); pic.lay(moved(blur(grown(batd, 4), 7), 3, 8), [0, 0, 0.08], 0.75); pic.lay(blur(grown(batd, 8), 9), CORAL, 0.6); pic.lay(grown(batd, 8), hex('#060a2a')); pic.lay(without(grown(batd, 8.5), grown(batd, 5.6)), hex('#ff8b97'));
  const bn = relief(bld, 20, { round: true, soft: 1.2, high: 0.8 });
  pic.lay(blade, (i, x, y) => { const u = x - bx + (y - by) * lean, k = noise(u / 3.4, y / 120) * 0.7 + noise(u / 1.4, y / 60) * 0.3, lit = clamp(0.38 + (bn.x[i] * -0.5 + bn.y[i] * -0.5 + bn.z[i] * 0.55) * 0.78), c = mix3(hex('#a5672b'), hex('#ffe9bd'), lit); return c.map((q) => q * (0.86 + 0.2 * k)); });
  const label = within(blade, await cover(`<path d="M${B(-30, -30)}L${B(30, -42)}L${B(30, 14)}L${B(-30, 26)}Z"/>`)); pic.lay(label, (i, x, y) => mix3(hex('#ff5a6e'), hex('#b3125e'), clamp((y - by + 40) / 70)), 0.93);
  const gn = relief(gd, 9, { round: true }); pic.lay(grip, (i, x, y) => { const s = Math.sin((y + (x - bx) * 0.5) / 3.3) > 0.2 ? 1 : 0.62, lit = clamp(0.35 + (gn.x[i] * -0.55 + gn.z[i] * 0.55) * 0.9); return mix3(hex('#101b52'), hex('#5cc3ff'), lit).map((q) => q * s); });
  // the ball: leather, and the seam round it
  pic.lay(blur(grown(od, 9), 10), CORAL, 0.75); pic.lay(grown(od, 6), hex('#1d0412'));
  pic.lay(ball, (i, x, y) => {
    const u = (x - ox) / or, v = (y - oy) / or, r2 = Math.min(1, u * u + v * v), z = Math.sqrt(1 - r2), lit = Math.max(0, u * -0.5 + v * -0.62 + z * 0.6), back = Math.max(0, u * 0.7 + v * 0.55 - z * 0.05), g = Math.max(0, u * -0.33 + v * -0.45 + z * 0.83) ** 26;
    const p = u * 0.8 - v * 0.6, q = u * 0.6 + v * 0.8, s = p + 0.16 * (1 - q * q) * 0; const bandw = Math.abs(p * 1.0 - 0.18 * z); let c = mix3(hex('#4a0312'), hex('#ff3a45'), clamp(0.12 + lit)); c = c.map((k) => k * (0.92 + 0.14 * clouds(x / 5, y / 5, 3)));
    const seam = step(0.16, 0.13, bandw), thread = Math.min(Math.abs(bandw - 0.045), Math.abs(bandw - 0.105)) < 0.022 && Math.sin(q * 46) > -0.15; if (seam) c = c.map((k) => k * 0.72); if (thread) c = mix3(c, [1, 0.93, 0.84], 0.95 * clamp(0.45 + lit * 0.8)); void s;
    return [c[0] + g * 0.75 + back * 0.25, c[1] + g * 0.7 + back * 0.2, c[2] + g * 0.7 + back * 0.55];
  });
  for (const [x, y, r] of [[78, 262, 42], [ox - 27, oy - 36, 40], [846, 190, 34]]) pic.lay(sparkle(x, y, r), [0.95, 0.99, 1], 0.9);
  return pic;
};

/* ---------- */
const [lib, ...rest] = process.argv.slice(2), p = rest.indexOf('--preview'), folder = p < 0 ? null : rest[p + 1], want = (p < 0 ? rest : rest.slice(0, p));
use(lib);
const FILES = { raja: ['raja-rani', '#26104f'], wwe: ['wwe', '#17090c'], bingo: ['bingo', '#fdf6e0'], cricket: ['cricket', '#0d1036'] };
const to = fileURLToPath(new URL('../../assets/names/', import.meta.url)); fs.mkdirSync(to, { recursive: true });
for (const [name, draw] of Object.entries(LOGOS)) {
  if (want.length && !want.includes(name)) continue;
  const t = Date.now(), pic = await draw(), [file, on] = FILES[name], size = await pic.save(`${to}${file}.png`, folder && { file: `${folder}/${file}.jpg`, on });
  console.log(`${file}.png`, Math.round(size / 1024), 'KB,', ((Date.now() - t) / 1000).toFixed(1), 's');
}
