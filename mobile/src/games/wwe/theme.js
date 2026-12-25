/** WWE Cards' own look: a dark arena, crimson lights, steel, and gold only for champions. */
import { FONTS, tight } from '../../lib/type';

export const ARENA = {
  slant: true,
  headerShade: ['rgba(10,9,12,0.96)', 'rgba(10,9,12,0.8)', 'rgba(10,9,12,0)'], // keeps titles readable over the arena lights
  c: {
    bg: '#0a090c', text: '#f6f6f9', muted: '#b9bac7', faint: '#83859a',
    accent: '#e0202e', rim: '#ff8d94', deep: '#b30f1c', accentInk: '#ffffff', accentSoft: 'rgba(224,32,46,0.17)', link: '#ff8089',
    gold: '#f7c948', goldDeep: '#a86f08', goldInk: '#241600', steel: '#8f95a6',
    good: '#49d68f', bad: '#ff7a80',
    line: 'rgba(255,255,255,0.11)', line2: 'rgba(255,255,255,0.22)',
    well: 'rgba(8,8,11,0.72)', panel: 'rgba(23,22,28,0.92)', panel2: 'rgba(38,20,25,0.95)', sheet: '#17161c', footer: '#100f13',
  },
  f: { ...FONTS, display: tight(FONTS.displayX, 'M'), btn: tight(FONTS.display, 'M'), num: tight(FONTS.display), numSemi: tight(FONTS.numSemi, 'M'), card: tight(FONTS.displayX) },
  btn: {
    primary: { colors: ['#f2323f', '#b30f1c'], border: '#ff7d85', ink: '#ffffff', shine: '#ffffff' },
    gold: { colors: ['#ffe08a', '#e0a21b'], border: '#fff0bd', ink: '#241600', shine: '#ffffff' },
    second: { colors: ['#3a3b47', '#262731'], border: 'rgba(255,255,255,0.3)', ink: '#f6f6f9' },
    ghost: { colors: ['rgba(8,8,11,0.6)', 'rgba(8,8,11,0.6)'], border: 'rgba(255,255,255,0.26)', ink: '#f6f6f9' },
    danger: { colors: ['#4a1319', '#360c11'], border: 'rgba(255,122,128,0.5)', ink: '#ffc9cc' },
    off: { colors: ['#25252d', '#25252d'], border: 'rgba(255,255,255,0.12)', ink: 'rgba(246,246,249,0.4)' },
  },
};

/** Colours printed on the cards themselves, after the original playing cards. */
export const PRINT = {
  paper: '#f7f5ef',
  board: '#0b1220', // the scoreboard the stats are on
  stat: ['#25345a', '#121d36'],
  statLive: ['#35497c', '#1a2748'],
  statCalled: ['#f2323f', '#a80d19'],
  label: '#ffffff',
  value: '#ffd84a',
  plate: ['#eef4fb', '#9fb6d3', '#3f5f8c', '#1d2f4e'],
  plateName: '#ff7a1a',
  plateNick: '#f3f7ff',
};
