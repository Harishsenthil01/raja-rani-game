// Draws the Retro Game logo into every file the app needs. Run it from mobile/: node art/logo/make.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Art } from './pixels.mjs';
import * as P from './parts.mjs';

const assets = fileURLToPath(new URL('../../assets/', import.meta.url));
const save = (name, art, solid) => writeFileSync(assets + name, art.png(solid));
mkdirSync(assets + 'logo', { recursive: true });

const logo = P.logo(), box = logo.box();
/** The logo in the middle of a square of `side` real pixels, each of its own pixels `n` real ones wide. */
const centred = (art, side, n, behind) => {
  const out = new Art(side, side), grid = Math.ceil(side / n) + (Math.ceil(side / n) % 2);
  if (behind) out.draw(P.backdrop(grid, grid, { cy: grid / 2 + 6 }).up(n), Math.round((side - grid * n) / 2), Math.round((side - grid * n) / 2));
  return art ? out.draw(art.crop(box).up(n), Math.round((side - box.w * n) / 2), Math.round((side - box.h * n) / 2)) : out;
};

// iPhone, the shops and the browser
const icon = centred(logo, 1024, 7, true);
save('icon.png', icon, true);
const tab = P.handheld().draw(P.screen()), tabBox = tab.box();
save('favicon.png', new Art(120, 120).draw(tab.crop(tabBox), Math.round((120 - tabBox.w) / 2), Math.round((120 - tabBox.h) / 2)).up(4).down(96));
// Android cuts its own shape out of a front and a back. All of the logo lies in the middle that is never cut (66 of 108).
save('adaptive-icon.png', centred(logo, 1150, 5));
save('adaptive-back.png', centred(null, 1150, 5, true), true);
save('adaptive-plain.png', centred(P.plain(), 1150, 5));

// The still picture while the app starts: the console, switched off. platform/Splash.js takes over from exactly here.
const off = P.handheld(), at = off.box();
const START = 128;
const still = new Art(START, START).draw(off.crop(at), Math.round((START - at.w) / 2), Math.round((START - at.h) / 2));
save('splash-icon.png', still.up(8));

// Inside the app
save('logo/logo.png', logo.crop(box).up(8));
save('logo/wordmark.png', P.wordmark().up(6));
save('logo/night.png', P.backdrop(108, 234, { cy: 94, reach: 150, from: 3.1, most: 3 }).up(8), true);

// The parts that move on the splash screen, and where each belongs in the logo
const parts = { console: off, screen: P.screen() };
P.discs().forEach((d, n) => { parts[`arch${n}`] = d; });
[...'RETRO'].forEach((_, n) => { parts[`letter${n}`] = P.retro()[n]; });
parts.die = new Art(P.SIZE, P.SIZE).draw(P.die(), P.DIE.x, P.DIE.y);
parts.card = new Art(P.SIZE, P.SIZE).draw(P.card(), P.CARD.x, P.CARD.y);
const lines = Object.entries(parts).map(([name, art]) => {
  const b = art.box();
  save(`logo/${name}.png`, art.crop(b).up(8));
  return `  ${name}: { src: require('../../assets/logo/${name}.png'), x: ${b.x - box.x}, y: ${b.y - box.y}, w: ${b.w}, h: ${b.h} },`;
});
const word = P.wordmark();
writeFileSync(fileURLToPath(new URL('../../src/platform/logo.js', import.meta.url)), `// Made by art/logo/make.mjs: don't change it by hand. Sizes and places are in the logo's own pixels.
export const LOGO = { src: require('../../assets/logo/logo.png'), w: ${box.w}, h: ${box.h} };
export const WORDMARK = { src: require('../../assets/logo/wordmark.png'), w: ${word.w}, h: ${word.h} };
export const NIGHT = require('../../assets/logo/night.png');
/** The phone's own start picture shows the console this wide a square around it; app.json gives the square's size. */
export const START = ${START};
export const PARTS = {
${lines.join('\n')}
};
`);
console.log('logo', box);
