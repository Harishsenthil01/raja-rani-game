/** Cricket's figures at the table it shares with WWE Cards: how they are written (113*, 5/32, 40.41) and what they are called. */
import { STATS } from '../wwe/labels';
import { WRITERS } from '../wwe/format';
import { tr } from '../../platform/language';
import { FORMATS, writeStat } from './local/formats';

for (const format of ['decimal', 'score', 'bowling']) WRITERS[format] = (value) => writeStat({ format }, value);
for (const a of FORMATS[0].attributes) STATS[a.name] = `cricket.stat.${a.key}`;

/** What a figure is called on a card, where there is little room. */
export const shortName = ({ key, name }) => tr(`cricket.short.${key}`, undefined, name);
/** The same in cricket's own short forms, for the strip at the bottom of the table. */
export const tinyName = ({ key, name }) => tr(`cricket.tiny.${key}`, undefined, name);
/**
 * What a player is called for short, on a small card: the last name, with a little word before it (de Villiers). Singh,
 * Khan and Kumar don't tell anybody apart, so there it is the first name.
 */
export function calledFor(name) {
  const words = name.split(' ');
  if (words.length < 2) return name;
  if (/^(singh|khan|kumar)$/i.test(words.at(-1))) return words[0];
  return words.slice(words.length > 2 && /^(de|du|al|van|der|el|ul)$/i.test(words.at(-2)) ? -2 : -1).join(' ');
}
export const roleName = (role) => tr(`cricket.role.${role}`, undefined, role);
/** 'ipl' or 'odi' of a room's rules (config.setId). Without one it is the IPL. */
export const formatKey = (setId) => (FORMATS.find((f) => f.id === Number(setId)) ?? FORMATS[0]).key;
export const formatName = (key, short) => tr(short && key === 'odi' ? 'cricket.format.odi.short' : `cricket.format.${key}`);
