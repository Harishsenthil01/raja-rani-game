import { audioOut } from '../../lib/rtc';

/** Two games may hand the loudspeaker over to each other: it stays on until the last one lets go. */
let holders = 0;
export const speaker = {
  on: () => { if (++holders === 1) audioOut.start(); },
  off: () => { if (--holders === 0) audioOut.stop(); },
  /** After a phone call, or another app that used the sound: take it back. */
  again: () => { if (holders > 0) { audioOut.stop(true); audioOut.start(); } },
};

/* ---------- is anybody talking? The app's own sounds and music keep quiet meanwhile, so nothing gets into the talking. */
const lines = new Set(); // where somebody can be heard, or has the mic on, just now
const listeners = new Set();
export function setTalking(line, on) {
  const was = lines.size > 0;
  if (on) lines.add(line);
  else lines.delete(line);
  if (was !== lines.size > 0) listeners.forEach((tell) => tell(!was));
}
export const onTalking = (tell) => {
  listeners.add(tell);
  tell(lines.size > 0);
  return () => listeners.delete(tell);
};
