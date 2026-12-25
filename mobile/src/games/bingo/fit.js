/** The sizes at which names and titles fit: see lib/measure.js. */
import { fitIn } from '../../lib/measure';
import { PAPER as look } from './theme';

/** For labels, and for titles. */
export const fitLabel = fitIn(look.f.uiBold);
export const fitTitle = fitIn(look.f.display);
/** Whether a name would come out too small beside the five letters of a row. They go under the names then. */
export const crowded = (names, room) => names.some((name) => fitLabel(name, room, 15, 1) < 12.5);
