/**
 * Keeps the settings (language, level, speed, sounds, music, vibration) with the account, so they come back on
 * another phone. A change counts on this phone at once and is sent to the account. Without internet it waits here,
 * also while the app is closed, and is sent the next time.
 */
import { api, getToken } from '../../lib/api';
import { getSetting, setSetting } from '../../db/repo';
import { language } from '../language';
import { applyLanguage, deviceLanguage, onLanguageChoice, prepareLanguage } from '../language/LanguagePreferenceService';
import { onPrefChange, takePrefs } from './preferences';

const KEY = 'preferences.waiting';
let waiting = {};
let loaded = null;
const load = () => (loaded ??= getSetting(KEY).then((kept) => { waiting = { ...kept, ...waiting }; }).catch(() => {}));
const keep = () => setSetting(KEY, waiting).catch(() => {});

async function send() {
  await load();
  const sent = waiting;
  if (!getToken() || !Object.keys(sent).length) return;
  try {
    await api('/me/preferences', { method: 'PUT', body: sent });
  } catch {
    return; // the next change or the next start tries again
  }
  waiting = Object.fromEntries(Object.entries(waiting).filter(([key, v]) => sent[key] !== v)); // what was chosen meanwhile still waits
  await keep();
}

function note(change) {
  waiting = { ...waiting, ...change };
  keep();
  send();
}
onPrefChange(note);
onLanguageChoice((id) => note({ language: id }));

/**
 * When somebody signs in: their settings, and the language the app speaks from the next screen on (it is returned,
 * because the sign-in page itself stays in English). `kept` comes with the answer to signing in.
 */
export async function settingsOnEntering(kept) {
  await load();
  const { language: theirs, ...rest } = { ...kept, ...waiting };
  takePrefs(rest);
  const next = theirs ?? deviceLanguage();
  if (kept && !theirs) waiting = { ...waiting, language: next }; // the first time: remember it with the account
  await prepareLanguage(next);
  send();
  return next;
}

/** Whenever the account is loaded. Anything that was changed on this phone and couldn't be sent yet wins. */
export async function takeSettings(kept) {
  if (!kept) return; // a server from before there were settings
  await load();
  const { language: theirs, ...rest } = { ...kept, ...waiting };
  takePrefs(rest);
  if (theirs) await applyLanguage(theirs, { tell: false });
  else waiting = { ...waiting, language: language() }; // signed in since before there were languages: remember the one in use
  await send();
}

/** After signing out: what waits belongs to that account. The settings themselves stay on the phone. */
export async function dropSettings() {
  await load();
  waiting = {};
  await keep();
}
