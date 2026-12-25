/**
 * The typography of the whole app, in one place: Outfit for everything that calls out (titles, games, buttons, scores)
 * and Nunito Sans for everything that is read (names, descriptions, labels). Every game takes its letters from here
 * and has its own character through colour, weight and size.
 *
 *   display    screen titles, names of games, who has won          btn   buttons
 *   displayX   the same, as heavy as it gets                       num   scores and numbers;  numSemi  chips, small counts
 *   ui         sentences;  uiSemi  small labels;  uiBold  names of players;  uiX  the same with more weight
 *
 * Tamil and Hindi letters come from Catamaran and Poppins, which go with these two: see script.js.
 */
export const FONTS = {
  display: 'Outfit_800ExtraBold',
  displayX: 'Outfit_900Black',
  btn: 'Outfit_700Bold',
  num: 'Outfit_700Bold',
  numSemi: 'Outfit_600SemiBold',
  ui: 'NunitoSans_500Medium',
  uiSemi: 'NunitoSans_600SemiBold',
  uiBold: 'NunitoSans_700Bold',
  uiX: 'NunitoSans_800ExtraBold',
};

/** The same letters a little smaller, for places that are laid out for a narrow line: tight('Outfit_700Bold') is 'Outfit_700Bold_S'. */
const SMALLER = { S: 0.8, M: 0.88 };
export const tight = (family, how = 'S') => `${family}_${how}`;
/** 'Outfit_700Bold_S' → ['Outfit_700Bold', 0.8] */
export function real(family = '') {
  const cut = family.lastIndexOf('_');
  const size = SMALLER[family.slice(cut + 1)];
  return size ? [family.slice(0, cut), size] : [family, 1];
}

/** Headings, sentences and labels for a look `k` = { c: colours, f: fonts, caps }. The sizes are the same on every screen. */
const caps = (k) => (k.caps === false ? 'none' : 'uppercase');
const heading = (fontSize, lineHeight) => (k) => ({ fontFamily: k.f.display, fontSize, lineHeight, color: k.c.text, textTransform: caps(k), letterSpacing: k.caps === false ? -0.2 : 0.3 });
export const TYPE = {
  display: heading(34, 40),
  h1: heading(25, 31),
  h2: heading(19, 24),
  body: (k) => ({ fontFamily: k.f.ui, fontSize: 15, lineHeight: 21, color: k.c.text }),
  bold: (k) => ({ fontFamily: k.f.uiBold, fontSize: 15.5, lineHeight: 21, color: k.c.text }),
  muted: (k) => ({ fontFamily: k.f.ui, fontSize: 14.5, lineHeight: 20, color: k.c.muted }),
  small: (k) => ({ fontFamily: k.f.uiSemi, fontSize: 13, lineHeight: 18, color: k.c.muted }),
  num: (k) => ({ fontFamily: k.f.num, fontSize: 21, lineHeight: 27, color: k.c.text, fontVariant: ['tabular-nums'] }),
};

/* ---------- how wide a text is, so that a long name can be made smaller before it has to be cut. Measured from the font files. */
const table = (rows) => new Map(Object.entries(rows).flatMap(([w, letters]) => [...letters].map((ch) => [ch, w / 100])));
const WIDTHS = {
  Outfit: table({ 18: '·', 20: ' ', 26: '\'il’‘í', 28: '!,:;j', 30: '.I|', 32: '()`', 34: '[]{}', 38: '/1\\', 40: 't', 44: 'fr', 46: '"-^s', 48: 'z“”', 50: '*?_c', 52: '7', 54: 'Jekuvxyéúü', 56: '+2358<=>L~–×', 58: '69Sghnoóñö', 60: '$4FZabdpqáäß', 62: 'EP', 64: 'BT', 66: '#0R', 68: '%CY', 70: '&KU', 72: 'AVX', 74: 'HN', 76: '@D', 78: 'Gw', 80: 'O', 82: 'Q', 84: '…', 86: 'M—', 88: 'm', 100: 'W' }),
  NunitoSans: table({ 24: '!\',.:;’‘·', 26: 'ijí', 28: ' I|', 32: '/\\l', 36: '()J[]f', 38: 't', 40: 'r{}', 44: '"-“”', 46: '*?', 48: 'csz', 50: '_`–', 52: 'vy', 54: 'aekxáéä', 56: 'FL', 58: 'hnouóúñüö', 60: '#$+0123456789<=>EZ^bdgpq~₹×', 62: 'TY', 64: 'S', 66: 'KPß', 68: 'BCRX', 72: '&V', 74: 'AGNU…', 76: 'D', 78: 'HOQ', 86: 'Mw', 88: 'm', 94: '%', 96: '@', 100: '—', 112: 'W' }),
};
const HEAVIER = { 5: 0.975, 6: 0.985, 7: 1, 8: 1.018, 9: 1.035 }; // measured at 700
export function latinWidth(ch, family) {
  const [name, size] = real(family);
  const [face, weight = '7'] = name.split('_');
  return (WIDTHS[face]?.get(ch) ?? 0.6) * (HEAVIER[weight[0]] ?? 1) * size;
}
