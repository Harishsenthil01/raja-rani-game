/** Paper Bingo's own look: a school maths notebook, ballpoint ink and a box of crayons. */
import { FONTS, tight } from '../../lib/type';

export const INK = '#2b2a5a';

/** One crayon for each letter. The line that crosses it out is coloured in with the same one. */
export const CRAYONS = ['#e5383b', '#f08a00', '#2a9d4a', '#2374d6', '#8e44ad'];
export const crayon = (i) => CRAYONS[i % CRAYONS.length];
export const RED = CRAYONS[0]; // what called numbers are crossed out with
export const NOTE = '#ffe066'; // sticky notes, and whoever's turn it is

export const PAPER = {
  round: 13,
  caps: false,
  // Cut out by hand, so no corner is like the other.
  panel: { borderRadius: 13, borderTopRightRadius: 6, borderBottomLeftRadius: 8, borderWidth: 2, borderColor: INK, boxShadow: '3px 4px 0px rgba(43,42,90,0.16)' },
  c: {
    bg: '#fbf6e6', text: INK, muted: '#5a587e', faint: '#8482a0',
    accent: '#2f6fde', accentInk: '#ffffff', accentSoft: 'rgba(47,111,222,0.11)', link: '#1d5bc9',
    gold: '#a86400', good: '#178048', bad: '#c92a2a',
    line: 'rgba(43,42,90,0.17)', line2: 'rgba(43,42,90,0.62)',
    well: '#ffffff', panel: '#fffdf6', panel2: '#fff0b3', sheet: '#fffdf6', footer: '#f5ebcd',
  },
  f: { ...FONTS, display: tight(FONTS.displayX, 'M'), pen: FONTS.num /* the numbers on a sheet */ },
  btn: {
    primary: { colors: ['#4483ee', '#2f6fde'], border: INK, width: 2, ink: '#ffffff', drop: INK },
    note: { colors: ['#ffe98f', '#ffd84d'], border: INK, width: 2, ink: INK, drop: INK },
    second: { colors: ['#ffffff', '#ffffff'], border: INK, width: 2, ink: INK, drop: '#bdbace' },
    ghost: { colors: ['#fbf6e6', '#fbf6e6'], border: 'rgba(43,42,90,0.45)', width: 1.5, ink: INK },
    danger: { colors: ['#ffe4e1', '#ffd2ce'], border: '#a3231c', width: 2, ink: '#a3231c', drop: '#dc9d98' },
    off: { colors: ['#ebe5d3', '#ebe5d3'], border: 'rgba(43,42,90,0.28)', width: 2, ink: 'rgba(43,42,90,0.46)' },
  },
};
