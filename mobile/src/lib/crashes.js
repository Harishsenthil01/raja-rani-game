import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as repo from '../db/repo';
import { api } from './api';

/**
 * Tells the server what went wrong on a phone, so that it can be repaired: the error, the screen, and the version of
 * the app and of the phone's system. Never who it was (see "When something goes wrong" in the privacy text).
 * A report is kept on the phone first, because the app may be about to close, and sent when the server answers.
 * Crashes below JavaScript are collected by Google Play and the App Store themselves.
 */
const KEY = 'crashes';
const MOST = 5;
let screen = '/';

/** Room codes and match numbers don't belong in a report. */
export const onScreen = (path) => { screen = String(path ?? '/').replace(/\/(\d+|[A-Z0-9]{6})(?=\/|$)/g, '/…'); };

const plain = (text) => String(text ?? '')
  .replace(/\bhttps?:\/\/[^\s)]+/g, 'address')
  .replace(/[^\s@]+@[^\s@]+\.[a-z]+/gi, 'email')
  .replace(/\b[\w-]{16,}\.[\w-]{16,}\.[\w-]{16,}\b/g, 'token');

/** Keeps a report. Resolves when it is safe on the phone. */
export async function noteCrash(error) {
  if (__DEV__ || Platform.OS === 'web') return;
  try {
    const report = {
      app: Constants.expoConfig?.version ?? '?', system: `${Platform.OS} ${Platform.Version}`, screen,
      message: plain(`${error?.name ?? 'Error'}: ${error?.message ?? error}`).slice(0, 300), stack: plain(error?.stack).slice(0, 3000),
    };
    const kept = await repo.getSetting(KEY, []);
    if (!kept.some((r) => r.message === report.message && r.screen === report.screen)) await repo.setSetting(KEY, [...kept, report].slice(-MOST));
  } catch { /* the database may be what is broken */ }
}

let sending = false;
export async function sendCrashes() {
  if (sending || __DEV__ || Platform.OS === 'web') return;
  sending = true;
  try {
    const kept = await repo.getSetting(KEY, []);
    for (const report of kept) await api('/crash', { method: 'POST', body: report, timeout: 12000 });
    if (kept.length) await repo.setSetting(KEY, []);
  } catch { /* next time */ } finally {
    sending = false;
  }
}

/** An error nothing has caught closes the app. It is written down first, for at most a second. */
export function watchCrashes() {
  const before = globalThis.ErrorUtils?.getGlobalHandler?.();
  if (!before || __DEV__ || Platform.OS === 'web') return;
  globalThis.ErrorUtils.setGlobalHandler((error, fatal) => {
    if (!fatal) return before(error, fatal);
    return Promise.race([noteCrash(error), new Promise((done) => setTimeout(done, 1000))]).then(() => before(error, fatal));
  });
}
