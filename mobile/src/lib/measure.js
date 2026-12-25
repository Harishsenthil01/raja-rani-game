/** How wide a text comes out, in parts of its font size, and the size at which it fits. One way for every screen and game. */
import { letterWidth } from './script';
import { latinWidth } from './type';

export const widthOf = (text, family) => [...String(text)].reduce((n, ch) => n + (letterWidth(ch, family) ?? latinWidth(ch, family)), 0);

/**
 * The largest size between `least` and `most` at which `text` fits in `room`. A little room is spared, because Android
 * rounds every letter up to whole pixels.
 */
export const fitIn = (family) => (text, room, most, least = 0) => Math.max(least, Math.min(most, (room * 0.95) / Math.max(0.5, widthOf(text, family))));
