/**
 * Everything about accounts that the server does: signing in with a name, an email or Google, and changing the account. One place for all games. What happens on the phone after it is in SessionManager.js
 * and state/auth.js.
 */
import { api, ApiError } from '../../lib/api';
import { language, tr } from '../language';
import { askGoogle } from './GoogleAuthService';

const post = (path, body) => api(path, { method: 'POST', body: body ?? {} });

/** `login`: the username or the email of the account. */
export const signIn = (login, password) => post('/auth/login', { username: login, password });
export const signUp = ({ username, password, email }) => post('/auth/register', { username, password, email: email || undefined, language: language() });

/* ---------- Google */

let answer = null; // Google's answer, kept while the app asks which account it belongs to

async function google() {
  const { clientId, nonce } = await post('/auth/google/start');
  try {
    return await askGoogle({ clientId, nonce });
  } catch (e) {
    throw new ApiError(400, tr(`account.google.${e.reason ?? 'failed'}`));
  }
}

/**
 * Into the account that belongs to this Google account, or into a new one. Resolves to null if the person closed
 * Google's window. If an account with the same email exists that nobody has proved, the error has
 * `data.connect`: call this again with its `password`, or with `fresh` for a new account.
 */
export async function continueWithGoogle({ password, fresh } = {}) {
  if (!answer || (password === undefined && !fresh)) answer = await google();
  if (!answer) return null;
  const result = await post('/auth/google', { idToken: answer, password, fresh });
  answer = null;
  return result;
}
export async function connectGoogle() {
  const idToken = await google();
  return idToken && post('/me/google', { idToken });
}
export const disconnectGoogle = () => api('/me/google', { method: 'DELETE' });

/* ---------- password and email */

/** Firebase sends a link for a new password to this address. The page it opens is the server's (server/src/platform/pages.js); from there it goes back to the sign-in page. */
export const askForLink = (email) => post('/auth/forgot', { email, language: language() });
export const changePassword = (current, password) => api('/me/password', { method: 'PUT', body: { current, password } });
/** Saves the email of the account. If it isn't proved yet, Firebase sends a link to it: { user, sent } */
export const setEmail = (email) => post('/me/email', { email, language: language() });
/** For good. `password`, or `username` for an account that only has Google. */
export const deleteAccount = (proof) => post('/me/delete', proof);
export const changeName = (username) => api('/me', { method: 'PUT', body: { username } });
