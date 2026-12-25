/** Cricket Cards' own look: a night match in neon. Navy that turns to purple, stumps of blue light, coral powder in the air. */
import { FONTS, tight } from '../../lib/type';

export const NEON = '#35b2ff';
export const CORAL = '#ff5570';

export const GROUND = {
  round: 12,
  caps: false,
  headerShade: ['rgba(9,9,32,0.95)', 'rgba(9,9,32,0.74)', 'rgba(9,9,32,0)'],
  panel: { borderRadius: 14, borderWidth: 1.2, boxShadow: '0px 0px 16px rgba(40,130,255,0.16)' },
  c: {
    bg: '#0b0b26', text: '#f5f7ff', muted: '#bcc4ea', faint: '#929bca',
    accent: '#d5274a', rim: '#ff9aab', deep: '#8c1230', accentInk: '#ffffff', accentSoft: 'rgba(255,85,112,0.17)', link: '#76d2ff',
    gold: '#ffce47', goldDeep: '#a8740a', goldInk: '#271a00', steel: '#98a5dc',
    good: '#4fe0a0', bad: '#ff8f9c',
    line: 'rgba(120,170,255,0.18)', line2: 'rgba(110,190,255,0.44)',
    well: 'rgba(6,6,26,0.66)', panel: 'rgba(20,20,64,0.9)', panel2: 'rgba(32,28,92,0.95)', sheet: '#15153f', footer: '#0d0d2d',
  },
  f: { ...FONTS, display: tight(FONTS.displayX, 'M'), btn: tight(FONTS.display, 'M'), num: tight(FONTS.display), numSemi: tight(FONTS.numSemi, 'M'), card: tight(FONTS.displayX) },
  btn: {
    primary: { colors: ['#2492fb', '#1360da'], border: '#a9deff', width: 1.4, ink: '#ffffff', drop: '#0a2a72' }, // a tube of blue light
    gold: { colors: ['#ffe08a', '#e8a91f'], border: '#fff0bd', width: 1.3, ink: '#271a00', drop: '#8a5a05' },
    second: { colors: ['#2b3182', '#1e2264'], border: 'rgba(118,200,255,0.6)', width: 1.2, ink: '#f5f7ff', drop: '#0b0d33' },
    ghost: { colors: ['rgba(6,6,26,0.55)', 'rgba(6,6,26,0.55)'], border: 'rgba(118,200,255,0.4)', width: 1.2, ink: '#f5f7ff' },
    danger: { colors: ['#6b1632', '#4e0f26'], border: 'rgba(255,143,156,0.6)', width: 1.2, ink: '#ffdfe4', drop: '#250610' },
    off: { colors: ['#1b1b4a', '#1b1b4a'], border: 'rgba(120,170,255,0.16)', width: 1.2, ink: 'rgba(245,247,255,0.42)' },
  },
};
