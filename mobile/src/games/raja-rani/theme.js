/** Raja Rani's own look: a palace at night, violet glass and gold. */
import { C, VIOLET_BTN } from '../../lib/theme';
import { FONTS } from '../../lib/type';

export const PALACE = {
  caps: false,
  round: 18,
  c: {
    bg: C.bg, text: C.text, muted: C.muted, faint: C.faint,
    accent: C.gold, accentInk: C.goldInk, accentSoft: 'rgba(233,185,73,0.13)', link: C.gold2,
    gold: C.gold2, good: C.good, bad: C.bad,
    line: C.line, line2: C.line2,
    well: C.well, panel: 'rgba(38,16,80,0.86)', panel2: '#5a2ba4', sheet: '#241048', footer: 'rgba(22,8,48,0.97)',
  },
  f: FONTS,
  glass: C.glass,
  glassStrong: ['rgba(104,52,186,0.88)', 'rgba(52,20,104,0.92)'],
  footerShade: ['rgba(30,12,64,0.97)', 'rgba(12,5,28,0.99)'],
  sheetShade: ['rgba(70,34,132,0.98)', 'rgba(22,8,48,0.99)'],
  btn: {
    primary: { colors: ['#fff0b8', '#f0c55a', '#c48a22'], border: '#8a5a12', ink: C.goldInk },
    second: { colors: VIOLET_BTN, border: C.line2, ink: C.text },
    ghost: { colors: ['rgba(20,8,44,0.6)', 'rgba(20,8,44,0.6)'], border: C.line2, ink: C.text },
    danger: { colors: ['#7a2036', '#54142a'], border: 'rgba(255,122,122,0.5)', ink: '#ffd9d9' },
    off: { colors: ['rgba(60,26,120,0.7)', 'rgba(60,26,120,0.7)'], border: 'rgba(233,185,73,0.35)', ink: 'rgba(246,212,136,0.5)' },
  },
};
