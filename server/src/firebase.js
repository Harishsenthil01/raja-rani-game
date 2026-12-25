/**
 * Firebase Authentication, Google's service for signing in, sends the emails of this server: the link for a new password,
 * and the link that proves an address. It makes the secret in each link, knows where it went, and lets it work once. None
 * of that is kept here. The accounts themselves stay in our own database.
 *
 * It needs one setting, FIREBASE_API_KEY: the "Web API Key" of a Firebase project on the free plan (150 password emails
 * and 1,000 confirmations a day). That key names the project; it is no secret. And three things in the Firebase console:
 *
 *   Authentication → Sign-in method → Email/Password → on
 *   Authentication → Templates → pencil → customize action URL → https://<this server>/auth/action   (platform/pages.js)
 *   Project settings → Public-facing name → Retro Game   (the emails say it)
 *
 * Firebase only writes to people it knows. So an address gets an entry there when its first email is due, with a password
 * made from our own secret, which nobody knows or needs. What people type as their password never goes to Firebase.
 */
import crypto from 'node:crypto';

const EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST; // Firebase's own test tool, for trying things out: firebase emulators:start --only auth

export function createFirebase({ secret, key = process.env.FIREBASE_API_KEY || (EMULATOR ? 'emulator' : ''), fetch: ask = fetch } = {}) {
  const base = `${EMULATOR ? `http://${EMULATOR}/` : 'https://'}identitytoolkit.googleapis.com/v1/accounts`;

  async function call(method, body, language) {
    const res = await ask(`${base}:${method}?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(language && { 'X-Firebase-Locale': language }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
    });
    const answer = await res.json().catch(() => ({}));
    if (res.ok) return answer;
    const said = String(answer.error?.message ?? `HTTP ${res.status}`);
    throw Object.assign(new Error(`Firebase says ${said}`), { reason: said.split(/[ :]/)[0] });
  }
  /** `reasons`: refusals that are an answer and not a fault. They become null. */
  const unless = (reasons, asking) => asking.catch((e) => { if (reasons.includes(e.reason)) return null; throw e; });
  const GONE = ['INVALID_OOB_CODE', 'EXPIRED_OOB_CODE', 'EMAIL_NOT_FOUND', 'USER_DISABLED'];
  const passwordFor = (email) => crypto.createHmac('sha256', secret).update(`firebase:${email}`).digest('base64url');
  const signedIn = (email) => unless(['INVALID_LOGIN_CREDENTIALS', 'INVALID_PASSWORD', 'EMAIL_NOT_FOUND'], call('signInWithPassword', { email, password: passwordFor(email), returnSecureToken: true }));
  /** Makes the entry of an address if it has none. */
  const entry = (email) => unless(['EMAIL_EXISTS'], call('signUp', { email, password: passwordFor(email), returnSecureToken: true }));

  return {
    on: !!key,
    /** Sends the link for a new password. */
    async reset(email, language) {
      await entry(email);
      await call('sendOobCode', { requestType: 'PASSWORD_RESET', email }, language);
    },
    /** Sends the link that proves an address. */
    async confirm(email, language) {
      const { idToken } = (await entry(email)) ?? (await signedIn(email)) ?? {};
      if (!idToken) throw new Error('Firebase has an entry for this address that isn’t ours');
      await call('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken }, language);
    },
    /** What a link is for, and whose mailbox it went to: { kind: 'reset' | 'confirm', email }. null if it doesn't work any more. */
    async look(code) {
      const found = code && (await unless(GONE, call('resetPassword', { oobCode: code })));
      const kind = { PASSWORD_RESET: 'reset', VERIFY_EMAIL: 'confirm' }[found?.requestType];
      return kind ? { kind, email: found.email.toLowerCase() } : null;
    },
    /** Uses a link up. Only one of two who try at the same moment gets true. */
    async use(code, { kind, email }) {
      return !!(await unless(GONE, kind === 'reset' ? call('resetPassword', { oobCode: code, newPassword: passwordFor(email) }) : call('update', { oobCode: code })));
    },
    /** An account is gone for good, and its entry at Firebase with it. */
    async forget(email) {
      const idToken = (await signedIn(email))?.idToken;
      if (idToken) await call('delete', { idToken });
    },
  };
}
