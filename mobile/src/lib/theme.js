// Palace theme: royal purple glass, gold filigree. One source of truth for colours and type.
import { FONTS, tight } from './type';

export const C = {
  bg: '#0d0520',
  text: '#f7f1ff',
  muted: '#c5b6e8',
  faint: '#9586bb',
  gold: '#e9b949',
  gold2: '#f6d488',
  goldInk: '#2a1600',
  violet: '#a855f7',
  violet2: '#c084fc',
  good: '#46d39a',
  bad: '#ff7a7a',
  info: '#8fb6ff',
  line: 'rgba(196,165,255,0.18)',
  line2: 'rgba(206,178,255,0.32)',
  glass: ['rgba(74,36,140,0.78)', 'rgba(36,14,76,0.86)', 'rgba(20,8,44,0.9)'],
  glassSoft: 'rgba(36,16,76,0.72)',
  well: 'rgba(10,4,26,0.55)',
};
export const GOLD = ['#fff0b8', '#f0c55a', '#c48a22', '#8a5a12'];
export const GOLD_STOPS = [0, 0.38, 0.75, 1];
export const VIOLET_BTN = ['rgba(120,70,200,0.75)', 'rgba(60,26,120,0.85)'];

/** The letters of the whole app (type.js). Numbers and small capitals stand in narrow places here. */
export const F = { ...FONTS, num: tight(FONTS.num, 'M'), numSemi: tight(FONTS.numSemi, 'M') };

export const R = { sm: 12, md: 18, lg: 24 };
export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.45,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 10 },
  elevation: 10,
};
