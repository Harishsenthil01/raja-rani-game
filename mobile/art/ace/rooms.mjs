// The two backgrounds of Ace in Cards: the felt of the table, and the wallpaper of the card room.
import { createRequire } from 'node:module';
import { SUIT_PATHS } from './suits.mjs';
const [, , from, out] = process.argv;
const sharp = createRequire(from + '/package.json')('sharp');
const noise = (id, f, a, seed, rgb = '1 1 1') => { const [r, g, b] = rgb.split(' '); return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="3" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 ${a[0]} ${a[1]}"/></filter>`; };
/* the felt: woven cloth under one lamp, with the four suits stamped into it very faintly */
{
  const W = 1500, H = 1000;
  const order = ['S', 'H', 'C', 'D'];
  let marks = '';
  for (let j = 0; j < 9; j++) for (let i = 0; i < 13; i++) { const s = order[(i + j * 2 + (j % 2)) % 4]; marks += `<path d="${SUIT_PATHS[s]}" transform="translate(${i * 125 + (j % 2 ? 62 : 0) - 20} ${j * 125 - 15}) scale(.34)" fill="#02120c"/>`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <radialGradient id="l" cx="50%" cy="44%" r="72%"><stop offset="0" stop-color="#1b7a58"/><stop offset="0.42" stop-color="#125a41"/><stop offset="0.78" stop-color="#0a3b2b"/><stop offset="1" stop-color="#05241a"/></radialGradient>
    ${noise('a', '0.9 0.75', [1.1, -0.42], 5)}${noise('b', '0.8 0.95', [1.1, -0.42], 21, '0 0 0')}${noise('c', '0.012 0.016', [0.9, -0.36], 8, '0 0.06 0.04')}</defs>
    <rect width="${W}" height="${H}" fill="url(#l)"/><g opacity=".15">${marks}</g><rect width="${W}" height="${H}" filter="url(#c)" opacity=".55"/><rect width="${W}" height="${H}" filter="url(#a)" opacity=".10"/><rect width="${W}" height="${H}" filter="url(#b)" opacity=".34"/></svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 72, mozjpeg: true }).toFile(`${out}/felt.jpg`);
}
/* the wallpaper: art deco fans in dark green, a lamp from above */
{
  const W = 1080, H = 1920, r = 90;
  const line = '#d9a94e';
  const fan = (x, y) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#0a2a20" stroke="${line}" stroke-opacity=".34" stroke-width="2.4"/>${[0.86, 0.5].map((k) => `<circle r="${r * k}" fill="none" stroke="${line}" stroke-opacity=".17" stroke-width="1.6"/>`).join('')}${Array.from({ length: 13 }, (_, i) => { const a = (-90 + (i - 6) * 14) * Math.PI / 180; return `<path d="M${Math.cos(a) * r * 0.5} ${Math.sin(a) * r * 0.5}L${Math.cos(a) * r * 0.86} ${Math.sin(a) * r * 0.86}" stroke="${line}" stroke-opacity=".15" stroke-width="1.6"/>`; }).join('')}<path d="${SUIT_PATHS.S}" transform="translate(-15 -62) scale(.3)" fill="${line}" fill-opacity=".13"/></g>`;
  let body = '';
  for (let j = 0; j * r * 0.5 < H + r * 2; j++) for (let i = -1; i * r * 2 < W + r * 2; i++) body += fan(i * r * 2 + (j % 2 ? r : 0), j * r * 0.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <radialGradient id="l" cx="50%" cy="10%" r="95%"><stop offset="0" stop-color="#1f7a5a" stop-opacity=".62"/><stop offset=".3" stop-color="#0d4030" stop-opacity=".30"/><stop offset=".62" stop-color="#04140f" stop-opacity=".58"/><stop offset="1" stop-color="#020a07" stop-opacity=".88"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="#0a2a20"/>${body}<rect width="${W}" height="${H}" fill="url(#l)"/></svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 74, mozjpeg: true }).toFile(`${out}/hall.jpg`);
}
console.log('rooms');
