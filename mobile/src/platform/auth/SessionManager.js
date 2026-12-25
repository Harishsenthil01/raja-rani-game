/**
 * Somebody's session on this phone: the token (in the phone's secure keystore, see lib/storage.js), the saved copy
 * of their account that opens the app without internet, and their settings.
 */
import { setToken } from '../../lib/api';
import * as repo from '../../db/repo';
import { forgetLanguage } from '../language/LanguagePreferenceService';
import { dropSettings } from '../settings/AccountSettings';
import { forgetGoogle } from './GoogleAuthService';

export async function openSession({ token }) {
  await repo.cacheClear().catch(() => {}); // never show one account's saved data to another
  await setToken(token);
}

/** A new token for the same person, after a new name or password. */
export const renewSession = ({ token }) => setToken(token);

export async function closeSession() {
  await setToken(null); // out of the keystore
  await repo.cacheClear().catch(() => {});
  await dropSettings();
  await forgetLanguage();
  await forgetGoogle();
}
