/** Retro Game's own look, for the sign-in, dashboard and profile: petrol, cream and 70s stripes. */
import { FONTS } from '../lib/type';

export const RETRO = {
  c: {
    bg: '#081b1f', text: '#fff1d6', muted: '#b4cbc8', faint: '#82a09e',
    accent: '#ff9a2e', accentInk: '#2b1300', accentSoft: 'rgba(255,154,46,0.14)', link: '#ffb866',
    good: '#4fe0a2', bad: '#ff8d7f',
    line: 'rgba(255,241,214,0.13)', line2: 'rgba(255,241,214,0.26)',
    well: 'rgba(3,13,15,0.62)', panel: '#0f2c32', panel2: '#143940', sheet: '#10303a', footer: '#0b2328',
    stripes: ['#0fa3a3', '#ff4f45', '#ff9a2e', '#fff1d6'],
  },
  f: FONTS,
  caps: false,
  btn: {
    primary: { colors: ['#ffb04a', '#ff8430'], border: '#ffcf93', ink: '#2b1300', shine: '#ffffff' },
    second: { colors: ['#1d4d55', '#163e46'], border: 'rgba(255,241,214,0.3)', ink: '#fff1d6' },
    ghost: { colors: ['rgba(3,13,15,0.5)', 'rgba(3,13,15,0.5)'], border: 'rgba(255,241,214,0.28)', ink: '#fff1d6' },
    danger: { colors: ['#7c2620', '#5f1b17'], border: 'rgba(255,141,127,0.55)', ink: '#ffe3de' },
    off: { colors: ['#173a41', '#173a41'], border: 'rgba(255,241,214,0.16)', ink: 'rgba(255,241,214,0.42)' },
  },
};
