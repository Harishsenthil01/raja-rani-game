// Everything about accounts beyond a name and a password: Google, an email that is confirmed, a link for a forgotten
// password, signing out other phones, and the settings that come along. Google is a stand-in here: tokens are signed with
// a key of our own. So is Firebase (firebase.js in this folder), unless FIREBASE_AUTH_EMULATOR_HOST names its real test tool:
//      firebase emulators:start --only auth --project demo-retro
//      FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node --test server/test/sign-in.test.js
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { firebaseStandIn } from './firebase.js';

delete process.env.DATABASE_URL;
const CLIENT = 'retro-game.apps.googleusercontent.com';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const firebase = firebaseStandIn();
let app;
let plain; // a server without Google and without mail, like one that nobody has set up yet
let base;

before(async () => {
  await firebase.clear?.();
  const listen = async (a) => { await new Promise((r) => a.server.listen(0, r)); return `http://127.0.0.1:${a.server.address().port}`; };
  app = await createApp({
    databaseUrl: process.env.TEST_DATABASE_URL, clientDir: '/nonexistent',
    google: { clientIds: [CLIENT], keyFor: async (kid) => (kid === 'k1' ? publicKey.export({ format: 'jwk' }) : null) },
    firebase: firebase.options,
  });
  base = await listen(app);
  plain = await createApp({ clientDir: '/nonexistent', google: { clientIds: [] }, firebase: { key: '' } });
  plain.base = await listen(plain);
});
after(() => { closeSockets(); return Promise.all([app.close(), plain.close()]); });

let people = 0;
const api = async (path, { token, method = 'GET', body, from = `10.1.${Math.floor(people / 200)}.${people++ % 200}`, at = base } = {}) => {
  const res = await fetch(`${at}/api${path}`, {
    method, headers: { 'content-type': 'application/json', 'x-forwarded-for': from, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const post = (path, body, more) => api(path, { method: 'POST', body, ...more });
const register = async (username, more = {}) => (await post('/auth/register', { username, password: 'secret123', ...more })).body;

/** What Google would send for somebody who has picked their account. */
async function googleToken(person, { key = privateKey, kid = 'k1', nonce, ...claims } = {}) {
  nonce ??= (await post('/auth/google/start')).body.nonce;
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ iss: 'https://accounts.google.com', aud: CLIENT, iat: now, exp: now + 3600, email_verified: true, nonce, ...person, ...claims }, key, { algorithm: 'RS256', keyid: kid });
}
const asha = { sub: '1001', email: 'Asha.Kumar@gmail.com', name: 'Asha Kumar', picture: 'https://lh3.googleusercontent.com/a/asha=s96-c' };
const google = async (person, body = {}, claims) => post('/auth/google', { idToken: await googleToken(person, claims), ...body });
/** The secret in the next email of a kind to somebody. They go out after the answer, so that its time gives nothing away. */
async function mailTo(email, mode = 'resetPassword', ms = 3000) {
  for (const until = Date.now() + ms; Date.now() < until; await new Promise((r) => setTimeout(r, 20))) {
    const found = (await firebase.mails()).find((m) => m.email === email && m.mode === mode && !firebase.read.has(m.code));
    if (found) { firebase.read.add(found.code); return found; }
  }
  return null;
}

test('Google: somebody new gets an account of their own, and the same one the next time', async () => {
  const first = await google(asha);
  assert.equal(first.status, 200);
  assert.equal(first.body.isNew, true);
  const { user } = first.body;
  assert.equal(user.username, 'Asha_Kumar');
  assert.deepEqual([user.email, user.emailVerified, user.fullName, user.photo, user.providers], ['asha.kumar@gmail.com', true, 'Asha Kumar', asha.picture, ['google']]);
  assert.ok(user.createdAt && user.lastLogin);
  const again = await google({ ...asha, name: 'Asha K' });
  assert.equal(again.body.user.id, user.id);
  assert.equal(again.body.isNew, undefined);
  assert.equal(again.body.user.username, 'Asha_Kumar', 'the player name stays as it is');
  assert.equal(again.body.user.fullName, 'Asha K');
  assert.equal((await api('/me', { token: again.body.token })).body.user.id, user.id);
});

test('Google: names in other scripts, short ones and taken ones still make a good player name', async () => {
  const names = [];
  for (const [i, name] of ['ஆஷா', 'Jo', 'Asha Kumar', 'A Very Long Name That Never Ends', ''].entries()) {
    const { status, body } = await google({ sub: `20${i}`, email: `person${i}@gmail.com`, name });
    assert.equal(status, 200);
    assert.match(body.user.username, /^[A-Za-z0-9_]{3,20}$/);
    names.push(body.user.username);
  }
  assert.equal(new Set(names).size, 5);
  assert.equal(names[0], 'person0');
});

test('Google: a token that is not right is refused, whatever is wrong with it', async () => {
  const wrong = {
    'signed by somebody else': { key: stranger.privateKey },
    'a key Google does not have': { kid: 'k9' },
    'made for another app': { aud: 'other.apps.googleusercontent.com' },
    'not from Google': { iss: 'https://evil.example.com' },
    'too old': { iat: 1_000_000, exp: 1_003_600 },
    'an answer to nothing we asked': { nonce: 'made-up' },
    'an email Google has not verified': { email_verified: false },
  };
  for (const [what, claims] of Object.entries(wrong)) {
    const { status, body } = await google({ ...asha, sub: '666' }, {}, claims);
    assert.equal(status, 401, what);
    assert.equal(body.error, 'Google sign-in didn’t work. Please try again.', what);
  }
  for (const idToken of [undefined, '', 'x', 'a.b.c', jwt.sign({ sub: '1001', aud: CLIENT, iss: 'accounts.google.com' }, 'guess', { algorithm: 'HS256', keyid: 'k1' })]) {
    assert.equal((await post('/auth/google', { idToken })).status, 401);
  }
  const idToken = await googleToken(asha);
  assert.equal((await post('/auth/google', { idToken })).status, 200);
  assert.equal((await post('/auth/google', { idToken })).status, 401, 'a token works once');
});

test('Google: an account that has proved the same email is the same person', async () => {
  const mine = await register('proved_one', { email: 'proved@example.com' });
  await post('/auth/link/use', { code: (await mailTo('proved@example.com', 'verifyEmail')).code });
  const { status, body } = await google({ sub: '3001', email: 'Proved@example.com', name: 'Somebody' });
  assert.equal(status, 200);
  assert.equal(body.user.id, mine.user.id);
  assert.deepEqual(body.user.providers, ['password', 'google']);
  const other = await google({ sub: '3002', email: 'proved@example.com', name: 'Another' });
  assert.equal(other.status, 409, 'a second Google account can’t take it over');
});

test('Google: an email nobody has proved doesn’t open the account; its password does, once', async () => {
  const mine = await register('unproved', { email: 'maybe@example.com' });
  const person = { sub: '4001', email: 'maybe@example.com', name: 'Real Owner' };
  const idToken = await googleToken(person);
  const asked = await post('/auth/google', { idToken });
  assert.equal(asked.status, 409);
  assert.deepEqual(asked.body.connect, { username: 'unproved', email: 'maybe@example.com' });
  assert.equal(asked.body.token, undefined);
  assert.equal((await post('/auth/google', { idToken, password: 'nope' })).body.error, 'Wrong password.');
  const joined = await post('/auth/google', { idToken, password: 'secret123' });
  assert.equal(joined.body.user.id, mine.user.id);
  assert.equal(joined.body.user.emailVerified, true);
  assert.equal((await google(person)).body.user.id, mine.user.id);

  // Somebody else had simply written that address into their account: the real owner starts afresh and it leaves the other account.
  const squatter = await register('squatter', { email: 'mine@example.com' });
  const real = await google({ sub: '4002', email: 'mine@example.com', name: 'The Owner' }, { fresh: true });
  assert.equal(real.body.isNew, true);
  assert.notEqual(real.body.user.id, squatter.user.id);
  assert.equal((await api('/me', { token: squatter.token })).body.user.email, null);
});

test('Google: two taps at once make one account', async () => {
  const both = await Promise.all([1, 2, 3].map(() => google({ sub: '5001', email: 'twice@example.com', name: 'Twice' })));
  assert.ok(both.every((r) => r.status === 200), JSON.stringify(both.map((r) => r.body.error)));
  assert.equal(new Set(both.map((r) => r.body.user.id)).size, 1);
});

test('Google in the settings: connect, disconnect, and never lock somebody out', async () => {
  const mine = await register('connector');
  const person = { sub: '6001', email: 'connector@gmail.com', name: 'Con Nector' };
  const on = await post('/me/google', { idToken: await googleToken(person) }, { token: mine.token });
  assert.deepEqual([on.body.user.providers, on.body.user.email, on.body.user.emailVerified], [['password', 'google'], 'connector@gmail.com', true]);
  assert.equal((await google(person)).body.user.id, mine.user.id);
  const second = await register('connector2');
  assert.equal((await post('/me/google', { idToken: await googleToken(person) }, { token: second.token })).status, 409);
  assert.deepEqual((await api('/me/google', { method: 'DELETE', token: mine.token })).body.user.providers, ['password']);

  const only = (await google({ sub: '6002', email: 'only@gmail.com', name: 'Only Google' })).body;
  const locked = await api('/me/google', { method: 'DELETE', token: only.token });
  assert.equal(locked.status, 400);
  assert.match(locked.body.error, /Set a password first/);
  const withPassword = await api('/me/password', { method: 'PUT', body: { password: 'brandnew1' }, token: only.token });
  assert.deepEqual(withPassword.body.user.providers, ['password', 'google']);
  assert.equal((await api('/me/google', { method: 'DELETE', token: withPassword.body.token })).status, 200);
  assert.equal((await post('/auth/login', { username: 'only@gmail.com', password: 'brandnew1' })).status, 200);
});

test('signing in with a name still works as before, and an email does as well', async () => {
  const old = await register('Old_Player');
  assert.deepEqual([old.user.email, old.user.providers], [null, ['password']]);
  assert.equal((await post('/auth/login', { username: ' old_player ', password: 'secret123' })).body.user.id, old.user.id);
  const mine = await register('mailer', { email: ' Mailer@Example.com ' });
  assert.equal(mine.verifySent, true);
  assert.equal((await post('/auth/login', { username: 'MAILER@example.com', password: 'secret123' })).body.user.id, mine.user.id);
  assert.equal((await post('/auth/login', { username: 'mailer@example.com', password: 'wrong' })).status, 401);
  assert.equal((await post('/auth/login', { username: 'Asha_Kumar', password: 'secret123' })).body.error, 'This account signs in with Google. Tap “Continue with Google”.');
  assert.equal((await post('/auth/register', { username: 'bad_mail', password: 'secret123', email: 'nonsense' })).status, 400);
  assert.equal((await post('/auth/register', { username: 'mailer3', password: 'secret123', email: 'proved@example.com' })).status, 409);
});

test('an email is saved at once, and a link proves it', async () => {
  const mail = 'proof@example.com';
  const mine = await register('prover', { email: 'Proof@Example.com' });
  assert.deepEqual([mine.user.email, mine.user.emailVerified, mine.verifySent], [mail, false, true]);
  const { code } = await mailTo(mail, 'verifyEmail');
  assert.deepEqual((await post('/auth/link', { code })).body, { kind: 'confirm', email: mail, usernames: ['prover'] });
  assert.deepEqual((await post('/auth/link/use', { code })).body, { kind: 'confirm', username: 'prover' });
  assert.equal((await api('/me', { token: mine.token })).body.user.emailVerified, true, 'and nobody is signed out by it');
  assert.equal((await post('/auth/link/use', { code })).body.error, 'This link is too old or was used already.');

  // Nobody else can have it now. Another address is saved, and isn't proved yet.
  const other = await register('second_prover');
  assert.equal((await post('/me/email', { email: mail }, { token: other.token })).status, 409);
  const changed = await post('/me/email', { email: 'new.proof@example.com', language: 'ta' }, { token: mine.token });
  assert.deepEqual([changed.body.user.email, changed.body.user.emailVerified, changed.body.sent], ['new.proof@example.com', false, true]);
  assert.ok(await mailTo('new.proof@example.com', 'verifyEmail'));
  // Asking again within a minute sends nothing more, and isn't a mistake.
  assert.equal((await post('/me/email', { email: 'new.proof@example.com' }, { token: mine.token })).status, 200);
  assert.equal(await mailTo('new.proof@example.com', 'verifyEmail', 200), null);
  assert.equal((await post('/me/email', { email: 'not an address' }, { token: mine.token })).status, 400);
});

test('an address that several accounts name: whoever reads the mailbox says which one keeps it', async () => {
  const [a, b] = [await register('claims_one', { email: 'claimed@example.com' }), await register('claims_two', { email: 'claimed@example.com' })];
  const { code } = await mailTo('claimed@example.com', 'verifyEmail');
  assert.deepEqual((await post('/auth/link', { code })).body.usernames, ['claims_one', 'claims_two']);
  assert.equal((await post('/auth/link/use', { code })).status, 400, 'without saying which');
  assert.equal((await post('/auth/link/use', { code, username: 'prover' })).status, 400, 'or somebody else’s');
  assert.equal((await post('/auth/link/use', { code, username: 'claims_two' })).status, 200);
  assert.deepEqual([(await app.store.getUser(a.user.id)).email, (await app.store.getUser(b.user.id)).email_verified], [null, true]);
});

test('a forgotten password: a link by email, a new password, and every phone is signed out', async () => {
  const mine = await register('forgetful', { email: 'forgetful@example.com' });
  const socket = connect(base, { auth: { token: mine.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  await new Promise((r) => socket.on('connect', r));
  const dropped = new Promise((r) => socket.on('disconnect', r));

  const known = await post('/auth/forgot', { email: ' Forgetful@Example.com ' });
  const unknown = await post('/auth/forgot', { email: 'nobody@example.com' });
  assert.deepEqual([known.status, known.body], [200, { ok: true }]);
  assert.deepEqual([unknown.status, unknown.body], [known.status, known.body], 'nobody can find out who has an account');
  const { code } = await mailTo('forgetful@example.com');
  assert.equal(await mailTo('nobody@example.com', 'resetPassword', 200), null, 'no email to somebody without an account');

  assert.deepEqual((await post('/auth/link', { code })).body, { kind: 'reset', email: 'forgetful@example.com', usernames: ['forgetful'] });
  for (const bad of [undefined, null, '', 'nonsense', 7, {}, [code]]) assert.equal((await post('/auth/link/use', { code: bad, password: 'newsecret1' })).body.error, 'This link is too old or was used already.', `${JSON.stringify(bad)}`);
  assert.equal((await post('/auth/link/use', { code, password: 'short' })).body.error, 'Password must be at least 6 characters.');
  assert.equal((await post('/auth/link', { code })).status, 200, 'a password that is too short doesn’t use the link up');
  const both = await Promise.all([1, 2].map((n) => post('/auth/link/use', { code, password: `newsecret${n}` })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400], 'a link works once, also for two at the same time');
  const won = both[0].status === 200 ? 'newsecret1' : 'newsecret2';
  assert.deepEqual(both.find((r) => r.status === 200).body, { kind: 'reset', username: 'forgetful' }, 'the page isn’t signed in by it');
  assert.equal((await post('/auth/link', { code })).status, 400);

  assert.equal((await api('/me', { token: mine.token })).status, 401, 'the old sign-in is over');
  await dropped;
  assert.equal((await post('/auth/login', { username: 'forgetful', password: 'secret123' })).status, 401);
  const again = await post('/auth/login', { username: 'forgetful', password: won });
  assert.equal(again.status, 200);
  assert.equal(again.body.user.emailVerified, true, 'whoever reads the mailbox has proved it');
  assert.ok(!firebase.heard.some((x) => /secret123|newsecret/.test(x)), 'what people type as their password never goes to Firebase');
});

test('a link for a new password: what else can happen to it', async () => {
  const mail = 'linked@example.com';
  const user = await register('linked', { email: mail });
  const ask = async (more = {}) => { app.auth.forgetPause(mail); assert.equal((await post('/auth/forgot', { email: mail, ...more })).status, 200); return mailTo(mail); };
  const first = await ask();
  await post('/auth/forgot', { email: mail });
  assert.equal(await mailTo(mail, 'resetPassword', 200), null, 'a second tap within a minute sends nothing');
  assert.equal((await post('/auth/link', { code: first.code })).status, 200, 'and the first link still works');

  await app.store.updateUser(user.user.id, { email: 'elsewhere@example.com' });
  assert.equal((await post('/auth/link', { code: first.code })).status, 400, 'the account has another address by now');
  await app.store.updateUser(user.user.id, { email: mail });

  // Two accounts with one address that nobody has proved: the page asks which one, and neither loses the address.
  const twin = await register('linked_twin', { email: mail });
  const { code } = await ask();
  assert.deepEqual((await post('/auth/link', { code })).body.usernames, ['linked', 'linked_twin']);
  assert.equal((await post('/auth/link/use', { code, password: 'newsecret3' })).status, 400);
  assert.equal((await post('/auth/link/use', { code, password: 'newsecret3', username: 'linked_twin' })).status, 200);
  assert.equal((await post('/auth/login', { username: 'linked_twin', password: 'newsecret3' })).status, 200);
  assert.equal((await post('/auth/login', { username: 'linked', password: 'secret123' })).status, 200, 'the other one is untouched');
  for (const u of [user, twin]) assert.equal((await app.store.getUser(u.user.id)).email, mail);

  // The email speaks the language of the account, or of the phone that asked.
  assert.equal((await ask({ language: 'hi' })).language ?? 'hi', 'hi');
  await app.store.savePreferences(user.user.id, { language: 'ta' });
  assert.equal((await ask({ language: 'en' })).language ?? 'ta', 'ta');
  assert.equal((await post('/auth/forgot', { email: 'linked' })).body.error, 'That doesn’t look like an email address.');
});

test('Firebase is down for a moment: the next try isn’t held up', { skip: !firebase.break }, async () => {
  const user = await register('unlucky', { email: 'broken@example.com' });
  app.auth.forgetPause('broken@example.com');
  firebase.break(true);
  assert.equal((await post('/auth/forgot', { email: 'broken@example.com' })).status, 200);
  assert.equal((await post('/me/email', { email: 'broken@example.com' }, { token: user.token })).body.error, 'The email couldn’t be sent. Please try again later.');
  await new Promise((r) => setTimeout(r, 80));
  firebase.break(false);
  assert.equal((await post('/auth/forgot', { email: 'broken@example.com' })).status, 200);
  assert.ok(await mailTo('broken@example.com'));
});

test('somebody who only uses Google gets no password by email', async () => {
  const person = { sub: '7007', email: 'only.google@gmail.com', name: 'Only Google' };
  const { user, token } = (await google(person)).body;
  assert.deepEqual((await post('/auth/forgot', { email: person.email })).body, { ok: true }, 'the same answer as for everybody');
  assert.equal(await mailTo(person.email, 'resetPassword', 250), null);
  assert.equal((await app.store.getUser(user.id)).password_hash, null);
  // A password of their own is their own decision, in the settings. From then on a link works for them too.
  assert.equal((await api('/me/password', { method: 'PUT', body: { password: 'mychoice1' }, token })).status, 200);
  await post('/auth/forgot', { email: person.email });
  assert.ok(await mailTo(person.email));
});

test('an account that is deleted: Firebase forgets the address as well', async () => {
  const mail = 'leaving@example.com';
  const { token } = await register('leaving', { email: mail });
  assert.ok(await mailTo(mail, 'verifyEmail'));
  assert.equal(await firebase.knows(mail), true);
  assert.equal((await post('/me/delete', { password: 'secret123' }, { token })).status, 200);
  for (let i = 0; i < 60 && (await firebase.knows(mail)); i++) await new Promise((r) => setTimeout(r, 30));
  assert.equal(await firebase.knows(mail), false);
});

test('the page behind the links: it is closed to everybody else and asks for the password twice', async () => {
  const res = await fetch(`${base}/auth/action?mode=resetPassword&oobCode=x`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer', 'the address with the secret isn’t passed on');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'.*frame-ancestors 'none'/);
  assert.equal(html.match(/type="password"/g).length, 2);
  assert.equal(html.match(/aria-label="Show password"/g).length, 2);
  assert.equal((await fetch(`${base}/wordmark.png`)).headers.get('content-type'), 'image/png');
});

test('a new password in the settings: the current one is asked for, and only this phone stays signed in', async () => {
  const phone = await register('changer');
  const tablet = (await post('/auth/login', { username: 'changer', password: 'secret123' })).body;
  assert.equal((await api('/me/password', { method: 'PUT', body: { current: 'wrong', password: 'changed11' }, token: phone.token })).body.error, 'The current password is wrong.');
  const sockets = [phone, tablet].map(({ token }) => connect(base, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false }));
  await Promise.all(sockets.map((s) => new Promise((r) => s.on('connect', r))));
  const changed = await api('/me/password', { method: 'PUT', body: { current: 'secret123', password: 'changed11' }, token: phone.token });
  assert.equal(changed.status, 200);
  const fresh = connect(base, { auth: { token: changed.body.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  await new Promise((r) => fresh.on('connect', r));
  await Promise.all(sockets.map((s) => new Promise((r) => (s.connected ? s.on('disconnect', r) : r()))));
  assert.equal(fresh.connected, true, 'the connection with the new token stays');
  fresh.close();
  assert.equal((await api('/me', { token: tablet.token })).status, 401);
  const renamed = await api('/me', { method: 'PUT', body: { username: 'changer_2' }, token: changed.body.token });
  assert.equal((await api('/me', { token: renamed.body.token })).body.user.username, 'changer_2', 'a new name keeps the session');
});

test('settings come along with the account, and only the ones the app knows', async () => {
  const { token } = await register('settler');
  assert.deepEqual((await api('/me', { token })).body.preferences, {});
  await api('/me/preferences', { method: 'PUT', body: { language: 'ta', level: 'hard', music: true, theme: 'x', sound: 'loud', __proto__: { a: 1 } }, token });
  await api('/me/preferences', { method: 'PUT', body: { language: 'hi', speed: 'quick', level: 'impossible' }, token });
  const elsewhere = (await post('/auth/login', { username: 'settler', password: 'secret123' })).body;
  const kept = { language: 'hi', level: 'hard', music: true, speed: 'quick' };
  assert.deepEqual(elsewhere.preferences, kept, 'they come with the sign-in, so the first screen is right at once');
  assert.deepEqual((await api('/me', { token: elsewhere.token })).body.preferences, kept);
});

test('other players never see an email, a real name or a photo', async () => {
  const people = await Promise.all(['private_a', 'private_b', 'private_c'].map((n) => register(n, { email: `${n}@example.com` })));
  const sockets = people.map(({ token }) => connect(base, { auth: { token }, transports: ['websocket'], forceNew: true }));
  const heard = [];
  sockets.forEach((s) => s.onAny((...args) => heard.push(JSON.stringify(args))));
  await Promise.all(sockets.map((s) => new Promise((r) => s.on('connect', r))));
  const emit = (s, event, payload = {}) => new Promise((r) => s.emit(event, payload, r));
  const { code } = await emit(sockets[0], 'room:create', {});
  heard.push(JSON.stringify([await emit(sockets[1], 'room:join', { code }), await emit(sockets[2], 'room:join', { code })]));
  await new Promise((r) => setTimeout(r, 200));
  heard.push(JSON.stringify((await api(`/rooms/${code}/players`, { token: people[1].token })).body));
  assert.ok(heard.join().includes('private_a'));
  assert.ok(!/@example\.com|fullName|emailVerified|photo"/.test(heard.join()));
  sockets.forEach((s) => s.close());
});

test('a server where neither Google nor Firebase is set up says so, and signing in with a name works', async () => {
  const at = plain.base;
  const wasDeveloper = process.env.NODE_ENV;
  assert.equal((await api('/meta', { at })).body.signIn.google, false);
  assert.equal((await post('/auth/google/start', {}, { at })).body.error, 'Google sign-in isn’t switched on yet.');
  assert.equal((await post('/auth/google', { idToken: 'x' }, { at })).status, 503);
  assert.equal((await post('/auth/register', { username: 'plain_one', password: 'secret123' }, { at })).status, 201);
  assert.deepEqual([(await api('/meta', { at })).body.signIn, (await api('/meta')).body.signIn], [{ google: false, email: false }, { google: true, email: true }]);
  assert.equal((await post('/auth/forgot', { email: 'plain@example.com' }, { at })).body.error, 'Email isn’t available yet. Please try again later.');
  // An email can be added all the same: it is there when Firebase comes.
  const { token } = (await post('/auth/login', { username: 'plain_one', password: 'secret123' }, { at })).body;
  const saved = (await post('/me/email', { email: 'plain@example.com' }, { at, token })).body;
  assert.deepEqual([saved.user.email, saved.user.emailVerified, saved.sent], ['plain@example.com', false, false]);
  assert.equal(process.env.NODE_ENV, wasDeveloper);
});

test('accounts from before all this keep working: the database is brought up to date and nothing is lost', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'old-server-'));
  const old = new PGlite(join(dir, 'data'));
  await old.exec(`
    CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE users (id SERIAL PRIMARY KEY, username TEXT NOT NULL, password_hash TEXT NOT NULL, saved_config JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE UNIQUE INDEX users_username_lower ON users (lower(username));
    INSERT INTO app_meta VALUES ('jwt_secret', 'kept');`);
  await old.query('INSERT INTO users (username, password_hash, saved_config, created_at) VALUES ($1, $2, $3, $4)', ['Grandma', await bcrypt.hash('secret123', 4), '{"rounds":7}', '2026-12-20T10:00:00Z']);
  await old.close();
  // Phones that are signed in since then carry a token without a session number.
  const token = jwt.sign({ sub: 1, name: 'Grandma' }, 'kept', { expiresIn: '30d' });
  for (let start = 0; start < 2; start++) { // and once more, as after every restart
    const server = await createApp({ dataDir: join(dir, 'data'), clientDir: '/nonexistent', google: { clientIds: [] } });
    await new Promise((r) => server.server.listen(0, r));
    const at = `http://127.0.0.1:${server.server.address().port}`;
    const me = await api('/me', { token, at });
    assert.equal(me.status, 200, 'still signed in');
    assert.deepEqual([me.body.user.username, me.body.user.providers, me.body.user.email, me.body.preferences, me.body.savedConfig], ['Grandma', ['password'], null, {}, { rounds: 7 }]);
    assert.equal((await post('/auth/login', { username: 'grandma', password: 'secret123' }, { at })).status, 200);
    await server.close();
  }
  rmSync(dir, { recursive: true, force: true });
});

test('guessing is slowed down', async () => {
  const from = '10.9.9.9';
  let last;
  for (let i = 0; i < 12; i++) last = await post('/auth/forgot', { email: `whoever${i}@example.com` }, { from });
  assert.equal(last.status, 429, 'from one place');
  for (let i = 0; i < 6; i++) last = await post('/auth/forgot', { email: 'target@example.com' });
  assert.equal(last.status, 429, 'to one address, from many places');
});
