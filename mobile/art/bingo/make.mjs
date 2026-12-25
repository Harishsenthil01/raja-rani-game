// Draws Paper Bingo's artwork. node make.mjs <sharp's folder> <out>
import { createRequire } from 'node:module';
const [, , from, out] = process.argv;
const sharp = createRequire(from + '/package.json')('sharp');
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + rnd() * (b - a);

/* ---------- the desk: planks with grain, and what generations of pupils carved into them */
{
  const W = 1800, H = 1200;
  const tones = ['#d9a466', '#d39c5d', '#dfab6e', '#cf9757', '#d8a263', '#d6a060'];
  const ph = H / tones.length;
  let planks = '', grain = '', seams = '';
  tones.forEach((t, i) => {
    planks += `<rect x="0" y="${i * ph}" width="${W}" height="${ph + 1}" fill="${t}"/>`;
    for (let k = 0; k < 17; k++) {
      const y = i * ph + between(6, ph - 6), a = between(-9, 9), b = between(-9, 9), x0 = between(-200, W * 0.6), x1 = x0 + between(260, 1300);
      grain += `<path d="M${x0} ${y}C${x0 + (x1 - x0) * 0.3} ${y + a} ${x0 + (x1 - x0) * 0.7} ${y + b} ${x1} ${y + (a + b) / 3}" stroke="${rnd() > 0.35 ? '#a8712f' : '#f0c890'}" stroke-width="${between(0.8, 3.2)}" stroke-opacity="${between(0.12, 0.34)}" fill="none" stroke-linecap="round"/>`;
    }
    if (i % 2 === 0) { // a knot in the wood
      const x = between(150, W - 150), y = i * ph + ph * between(0.35, 0.65);
      for (let r = 1; r < 6; r++) grain += `<ellipse cx="${x}" cy="${y}" rx="${r * 9 + 3}" ry="${r * 3.4 + 1.5}" fill="${r === 1 ? '#94602a' : 'none'}" fill-opacity="0.45" stroke="#94602a" stroke-opacity="${0.42 - r * 0.055}" stroke-width="2"/>`;
    }
    if (i) seams += `<rect x="0" y="${i * ph - 2}" width="${W}" height="3.4" fill="#7d4f1f" fill-opacity="0.6"/><rect x="0" y="${i * ph + 1.4}" width="${W}" height="1.6" fill="#ffe2b4" fill-opacity="0.4"/>`;
  });
  const carve = (d, x, y, s, turn) => ['#ffe5bd', '#7a4c1d'].map((c, i) => `<g transform="translate(${x + (i ? 0 : 1.6)} ${y + (i ? 0 : 2)}) rotate(${turn}) scale(${s})"><path d="${d}" fill="none" stroke="${c}" stroke-opacity="${i ? 0.5 : 0.55}" stroke-width="${4.6 / s}" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('');
  const heart = 'M0 14C-26 -8 -14 -30 0 -14C14 -30 26 -8 0 14';
  const star = 'M0 -24L7 -8L24 -7L11 4L15 21L0 12L-15 21L-11 4L-24 -7L-7 -8Z';
  const smile = 'M0 -22A22 22 0 1 1 -0.1 -22M-8 -6V-4M8 -6V-4M-11 5Q0 17 11 5';
  const toe = 'M-10 -26V26M10 -26V26M-28 -9H28M-28 9H28M-24 -23L-15 -14M-15 -23L-24 -14M-4 0A5 5 0 1 0 5 0A5 5 0 1 0 -4 0M16 14L25 23M25 14L16 23';
  const tally = 'M-24 -16V16M-12 -17V15M0 -16V17M12 -17V16M-32 8L20 -9';
  const plane = 'M-28 4L30 -20L6 24L-3 8ZM-3 8L30 -20';
  const bolt = 'M4 -26L-13 3H0L-5 26L14 -5H1Z';
  const ab = 'M-44 18L-32 -18L-20 18M-40 6H-24M-6 0H10M2 -8V8M26 -18V18M26 -18C48 -18 46 0 26 0C52 0 50 18 26 18';
  const marks = [[heart, 150, 170, 1.5, -12], [star, 1640, 150, 1.35, 9], [smile, 1500, 1040, 1.5, 10], [toe, 210, 1010, 1.4, -8], [tally, 900, 96, 1.2, 3], [plane, 1130, 1100, 1.35, 6], [bolt, 620, 1080, 1.2, 14], [ab, 1330, 330, 1.1, -7], [star, 420, 520, 0.9, 21], [heart, 1700, 640, 1.05, 15], [smile, 90, 610, 0.95, -14], [plane, 560, 250, 1.0, -18]];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0035 0.21" numOctaves="4" seed="11"/><feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.25  0 0 0 0 0.08  0 0 0 1.25 -0.42"/></filter>
    <radialGradient id="v" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#fff3d8" stop-opacity="0.30"/><stop offset="0.55" stop-color="#fff3d8" stop-opacity="0"/><stop offset="1" stop-color="#4a2b0c" stop-opacity="0.42"/></radialGradient></defs>
    ${planks}<rect width="${W}" height="${H}" filter="url(#g)" opacity="0.5"/>${grain}${seams}${marks.map((m) => carve(...m)).join('')}<rect width="${W}" height="${H}" fill="url(#v)"/></svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 74, mozjpeg: true }).toFile(`${out}/desk.jpg`);
}

/* ---------- strokes: white shapes with a rough edge and grain, coloured in the app with tintColor */
const stroke = async (file, w, h, body, { rough, grain, freq, cut }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><filter id="r" x="-10%" y="-40%" width="120%" height="180%">
    <feTurbulence type="fractalNoise" baseFrequency="${rough[0]}" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${rough[1]}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="9" result="g"/><feColorMatrix in="g" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${grain} ${cut}" result="m"/><feComposite in="d" in2="m" operator="in"/></filter></defs>
    <g filter="url(#r)" stroke="#fff" fill="none" stroke-linecap="round">${body}</g></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: false }).toFile(`${out}/${file}`);
};
// One crayon line, pressed harder at the start.
await stroke('crayon.png', 420, 72, '<path d="M24 40C110 27 200 47 292 34S376 36 397 33" stroke-width="33"/><path d="M24 37C130 31 250 42 330 34" stroke-width="22"/>', { rough: [0.045, 11], grain: 7, freq: '0.30 0.40', cut: -1.85 });
// One pull of a highlighter: flat, with streaks along it.
await stroke('marker.png', 700, 120, '<path d="M50 62C230 54 420 66 650 58" stroke-width="88" stroke-linecap="butt"/><path d="M34 44C240 38 440 50 664 40" stroke-width="34" stroke-linecap="butt"/><path d="M38 82C240 76 430 86 660 78" stroke-width="34" stroke-linecap="butt"/>', { rough: [0.02, 9], grain: 3.4, freq: '0.004 0.16', cut: -0.62 });
console.log('done');
