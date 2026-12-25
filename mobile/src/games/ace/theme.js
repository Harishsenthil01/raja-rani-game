/** Ace in Cards' own look: a private card room at night. Green felt, ivory cards, black and ruby suits, thin brass lines. */
import { FONTS } from '../../lib/type';

export const INK = '#17171c';
export const RUBY = '#c3172b';
export const IVORY = '#fdfaf1';
export const BRASS = '#d9a94e';
export const BRIGHT = '#f3d692'; // brass where the lamp shines on it
export const suitInk = (suit) => (suit === 'H' || suit === 'D' ? RUBY : INK);

export const CLUB = {
  round: 10,
  caps: false,
  headerShade: ['rgba(3,14,10,0.96)', 'rgba(3,14,10,0.78)', 'rgba(3,14,10,0)'],
  panel: { borderRadius: 12, borderWidth: 1.2, boxShadow: '0px 8px 18px rgba(0,0,0,0.34)' },
  c: {
    bg: '#05140e', text: '#f9f2df', muted: '#b9c8bb', faint: '#86998b',
    accent: '#f6ecd0', accentInk: INK, accentSoft: 'rgba(246,236,208,0.12)', link: BRIGHT,
    gold: '#eac475', good: '#66d9a1', bad: '#ff9297',
    line: 'rgba(233,196,117,0.2)', line2: 'rgba(233,196,117,0.46)',
    well: 'rgba(2,13,9,0.66)', panel: 'rgba(6,33,24,0.93)', panel2: '#0d3829', sheet: '#08261c', footer: '#041a12',
  },
  f: { ...FONTS, num: FONTS.display },
  btn: {
    primary: { colors: ['#fffdf6', '#f1e5c6'], border: '#ffffff', width: 1.4, ink: INK, drop: '#a6803a' }, // like a card with a gilded edge
    ruby: { colors: ['#d5283d', '#a81226'], border: '#ffb3b8', width: 1.2, ink: '#ffffff', drop: '#5d0914' },
    second: { colors: ['#175440', '#0f4030'], border: 'rgba(233,196,117,0.62)', width: 1.2, ink: '#f9f2df', drop: '#04170f' },
    ghost: { colors: ['rgba(2,13,9,0.55)', 'rgba(2,13,9,0.55)'], border: 'rgba(233,196,117,0.38)', width: 1.2, ink: '#f9f2df' },
    danger: { colors: ['#6a141f', '#500d17'], border: 'rgba(255,146,151,0.55)', width: 1.2, ink: '#ffd9db', drop: '#22040a' },
    off: { colors: ['#0f3024', '#0f3024'], border: 'rgba(233,196,117,0.16)', width: 1.2, ink: 'rgba(249,242,223,0.4)' },
  },
};
