import { tr } from '../platform/language';

export const PALETTE = {
  gold: { main: '#E8B33A', soft: '#FFF1CC', ink: '#7A4E00' },
  rose: { main: '#E0567A', soft: '#FFE1E9', ink: '#8C1D3D' },
  teal: { main: '#1FA39A', soft: '#D6F5F1', ink: '#0B5A55' },
  blue: { main: '#3B7BE0', soft: '#DFEAFE', ink: '#173F86' },
  slate: { main: '#5B6478', soft: '#E6E8EE', ink: '#2B3140' },
  violet: { main: '#8B5CF6', soft: '#ECE4FF', ink: '#4A239E' },
  orange: { main: '#F08A24', soft: '#FFE9D2', ink: '#86430A' },
  green: { main: '#3FAE5A', soft: '#DDF4E2', ink: '#1B5E2C' },
  red: { main: '#D9443B', soft: '#FDE0DE', ink: '#7E1C16' },
  cyan: { main: '#19A7C9', soft: '#D7F3FA', ink: '#0A5466' },
};
export const paletteOf = (role) => PALETTE[role?.color] ?? PALETTE.slate;

/** The roles everybody knows, and the ones that join in a large game against the computer. */
const USUAL = { raja: 'Raja', rani: 'Rani', mandri: 'Mandri', police: 'Police', thief: 'Thief', senapati: 'Senapati', guru: 'Guru', poet: 'Poet', merchant: 'Merchant', soldier: 'Soldier' };
/** A role's name in the language of the app; one that the host has named keeps that name. */
export const roleName = (role) => (role && USUAL[role.id] === role.name ? tr(`raja.role.${role.id}`) : role?.name ?? '?');
/** The same where only the name was kept, as on the scoreboard. */
export const roleCalled = (name) => roleName({ id: Object.keys(USUAL).find((id) => USUAL[id] === name), name });
