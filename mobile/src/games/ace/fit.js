/** The sizes at which names and titles fit: see lib/measure.js. */
import { fitIn } from '../../lib/measure';
import { CLUB as look } from './theme';

/** For labels, and for titles. */
export const fitLabel = fitIn(look.f.uiBold);
export const fitTitle = fitIn(look.f.display);
