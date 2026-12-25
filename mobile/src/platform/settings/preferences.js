/**
 * What a player has chosen in the settings, for every game at once. It is kept on this phone, and with the
 * account when somebody is signed in (state/auth.js connects the two), so it comes back on another phone.
 * The language is kept in the same place in the account; see platform/language/LanguagePreferenceService.js.
 */
import { useSyncExternalStore } from 'react';
import { getSetting, setSetting } from '../../db/repo';
import { DEFAULT_LEVEL, DEFAULT_SPEED, SPEEDS, isLevel } from '../computer/AIDifficultyManager.js';

const KEY = 'preferences';
const yesNo = (v) => typeof v === 'boolean';
/** Every setting: what it is until somebody changes it, and which values it can have. */
const KNOWN = {
  level: { usual: DEFAULT_LEVEL, ok: isLevel }, // how good the computers are, unless a match says otherwise
  speed: { usual: DEFAULT_SPEED, ok: (v) => SPEEDS.some((s) => s.id === v) }, // how quickly they play
  sound: { usual: true, ok: yesNo },
  music: { usual: false, ok: yesNo },
  vibration: { usual: true, ok: yesNo },
};
const USUAL = Object.fromEntries(Object.entries(KNOWN).map(([key, { usual }]) => [key, usual]));
const clean = (raw) => Object.fromEntries(Object.entries(raw ?? {}).filter(([key, v]) => KNOWN[key]?.ok(v)));

let current = USUAL;
let changed = () => {}; // tells the account about it
const listeners = new Set();
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function use(next) {
  current = next;
  listeners.forEach((l) => l());
}

export const prefs = () => current;
export const usePrefs = () => useSyncExternalStore(subscribe, prefs, prefs);
/** Called for every change, also outside React (sounds stop at once when they are switched off). */
export const onPrefs = subscribe;

/** At the start of the app: what this phone has kept. */
export async function loadPrefs() {
  use({ ...USUAL, ...clean(await getSetting(KEY).catch(() => null)) });
}

/** A choice of the player. */
export function setPref(key, value) {
  if (!KNOWN[key]?.ok(value) || current[key] === value) return;
  use({ ...current, [key]: value });
  setSetting(KEY, current).catch(() => {});
  changed({ [key]: value });
}

/** After signing in: what the account has kept wins over what is on this phone. */
export function takePrefs(kept) {
  const known = clean(kept);
  if (!Object.keys(known).length) return;
  use({ ...current, ...known });
  setSetting(KEY, current).catch(() => {});
}

export const onPrefChange = (tell) => { changed = tell; };
