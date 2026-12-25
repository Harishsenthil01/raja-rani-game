/**
 * Which language the app speaks. The sign-in page is always in English, as the user decided. After signing in it is
 * the language of the account or, the first time, that of the phone if the app speaks it. It is remembered on this
 * phone for as long as somebody is signed in, so that the app opens in it without internet too, and with the account
 * (platform/settings/AccountSettings.js), so that it comes back on another phone.
 */
import { I18nManager } from 'react-native';
import { getSetting, setSetting } from '../../db/repo';
import { loadLetters } from '../../lib/letters';
import { isLanguage, setLanguage } from './LanguageManager';

const KEY = 'language';

/** The phone's own language if the app speaks it, else English. */
export function deviceLanguage() {
  let tag = '';
  try { tag = globalThis.navigator?.language || I18nManager.getConstants?.().localeIdentifier || Intl.DateTimeFormat().resolvedOptions().locale; } catch { /* very old phones */ }
  const id = String(tag ?? '').toLowerCase().split(/[-_]/)[0];
  return isLanguage(id) ? id : 'en';
}

/** When the app starts. `signedIn`: somebody still is, from last time. */
export async function firstLanguage(signedIn) {
  if (!signedIn) return 'en';
  const saved = await getSetting(KEY).catch(() => null);
  return isLanguage(saved) ? saved : deviceLanguage();
}

let chosen = () => {};
/** Tells the account about a language that somebody has picked. */
export const onLanguageChoice = (tell) => { chosen = tell; };

/** Switch the app to another language and remember it. `tell: false` when it comes from the account itself. */
export async function applyLanguage(id, { tell = true } = {}) {
  if (!isLanguage(id)) return;
  if (tell) chosen(id);
  await loadLetters(id).catch(() => {});
  setLanguage(id);
  await setSetting(KEY, id).catch(() => {});
}

/** The same without switching yet: loads the letters and remembers the choice, so that the switch itself takes no time. */
export async function prepareLanguage(id) {
  await loadLetters(id).catch(() => {});
  await setSetting(KEY, id).catch(() => {});
}

/** After signing out: English for the sign-in page, and nothing of that person's choice stays on the phone. */
export async function forgetLanguage() {
  setLanguage('en');
  await setSetting(KEY, null).catch(() => {});
}
