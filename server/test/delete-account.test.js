// Deleting an account for good, the pages the app stores ask for, and reports of what went wrong on a phone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';

delete process.env.DATABASE_URL;
let app, base;
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: { revealMs: 20, backMs: 1000 }, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => { closeSockets(); return app.close(); });

const api = async (path, { token, method = 'GET', body } = {}) => {
  const res = await fetch(`${base}/api${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.1.${Math.floor(Math.random() * 250)}`, ...(token && { authorization: `Bearer ${token}` }) },
  });
  return { status: res.status, body: await res.json() };
};
const post = (path, body, token) => api(path, { method: 'POST', body, token });
const until = async (fn, what) => {
  for (const end = Date.now() + 6000; !fn();) { if (Date.now() > end) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 10)); }
};
const PASSWORD = 'secret123';
async function player(name) {
  const { body } = await post('/auth/register', { username: name, password: PASSWORD, email: `${name}@example.com` });
  const socket = connect(base, { auth: { token: body.token }, transports: ['websocket'], forceNew: true, reconnectionDelay: 20 });
  const p = { name, id: body.user.id, token: body.token, socket, state: {}, refused: null };
  for (const [event, key] of [['room:state', 'raja'], ['ace:state', 'ace'], ['wwe:state', 'wwe']]) socket.on(event, (s) => { p.state[key] = s; });
  socket.on('connect_error', (e) => { p.refused = e.message; });
  await new Promise((r) => socket.on('connect', r));
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return p;
}
const close = (...ps) => ps.forEach((p) => p.socket.close());

test('only the password opens the door, and then everything about the person is gone', async () => {
  const p = await player('leaver_a');
  await api('/me/config', { method: 'PUT', token: p.token, body: { config: (await api('/meta')).body.defaultConfig } });
  const set = await post('/wwe/sets', { name: 'My own' }, p.token);
  assert.equal(set.status < 300, true, JSON.stringify(set.body));
  await app.store.sql.query("INSERT INTO wwe_photos (id, owner_id, mime, bytes) VALUES ('del_photo', $1, 'image/jpeg', $2)", [p.id, Buffer.from('x')]);

  assert.deepEqual(await post('/me/delete', { password: 'wrong' }, p.token), { status: 400, body: { error: 'Wrong password.' } });
  assert.equal((await post('/me/delete', { username: p.name }, p.token)).status, 400, 'the name alone is not enough');
  assert.equal((await post('/me/delete', { password: PASSWORD })).status, 401);
  assert.equal((await api('/me', { token: p.token })).status, 200, 'still there');

  assert.deepEqual(await post('/me/delete', { password: PASSWORD }, p.token), { status: 200, body: { ok: true } });
  await until(() => p.refused === 'unauthorized', 'the open app is signed out');
  assert.equal((await api('/me', { token: p.token })).status, 401);
  assert.equal((await post('/auth/login', { username: p.name, password: PASSWORD })).status, 401);
  assert.equal((await post('/auth/login', { username: `#${p.id}`, password: '' })).status, 401, 'the empty row is nobody');
  assert.equal((await post('/auth/login', { username: `${p.name}@example.com`, password: PASSWORD })).status, 401);
  const left = await app.store.sql.one('SELECT * FROM users WHERE id = $1', [p.id]);
  const { id, username, created_at, deleted_at, session, preferences, email_verified, ...rest } = left;
  assert.equal(username, `#${id}`);
  assert.ok(created_at && deleted_at && session > 0 && !email_verified);
  assert.deepEqual(preferences, {});
  assert.deepEqual(Object.values(rest).filter((v) => v !== null), [], 'nothing else is left in the row');
  assert.equal((await app.store.sql.many('SELECT 1 FROM wwe_sets WHERE owner_id = $1', [p.id])).length, 0);
  assert.equal((await app.store.sql.many('SELECT 1 FROM wwe_photos WHERE owner_id = $1', [p.id])).length, 0);

  const again = await post('/auth/register', { username: p.name, password: PASSWORD });
  assert.equal(again.status, 201, 'the name is free for somebody else');
  assert.notEqual(again.body.user.id, p.id);
  close(p);
});

test('an account that only has Google is deleted by typing its name', async () => {
  const p = await player('leaver_g');
  await app.store.updateUser(p.id, { password_hash: null, google_sub: 'g-1' });
  assert.equal((await post('/me/delete', { username: 'someone' }, p.token)).body.error, 'Type your username to delete the account.');
  assert.equal((await post('/me/delete', { username: 'Leaver_G ' }, p.token)).status, 200);
  assert.equal(await app.store.findUserByGoogle('g-1'), null);
  close(p);
});

test('matches from the time when they were kept: others keep theirs, without the name; one nobody is left of goes', async () => {
  const [a, b] = [await player('stay_a'), await player('gone_b')];
  const match = async (ids, names) => {
    const m = await app.store.sql.one("INSERT INTO matches (game, room_code, host_id, settings, winner_id, rounds, ended_at) VALUES ('ace', 'ABCDEF', $1, '{}', $1, 1, now()) RETURNING id", [ids[1]]);
    for (const [i, id] of ids.entries()) await app.store.sql.query('INSERT INTO match_players (match_id, user_id, username, seat, score, rank) VALUES ($1, $2, $3, $4, 0, $5)', [m.id, id, names[i], i, 2 - i]);
    return m.id;
  };
  const shared = await match([a.id, b.id], ['stay_a', 'gone_b']);
  assert.equal((await post('/me/delete', { password: PASSWORD }, b.token)).status, 200);
  const names = await app.store.sql.many('SELECT username FROM match_players WHERE match_id = $1', [shared]);
  assert.deepEqual(names.map((p) => p.username).sort(), ['Deleted player', 'stay_a']);
  assert.equal((await post('/me/delete', { password: PASSWORD }, a.token)).status, 200);
  assert.equal(await app.store.sql.one('SELECT id FROM matches WHERE id = $1', [shared]), null);
  close(a, b);
});

test('somebody who deletes the account in the middle of a match leaves the table, and the others go on', async () => {
  const ps = [await player('mid_a'), await player('mid_b'), await player('mid_c')];
  const { code } = await ps[0].emit('ace:create', { config: {} });
  for (const p of ps.slice(1)) assert.ok((await p.emit('ace:join', { code })).ok);
  for (const p of ps) await p.emit('ace:ready', { ready: true });
  const started = await ps[0].emit('ace:start');
  assert.ok(started.ok, started.error);
  await until(() => ps[1].state.ace?.match, 'the match');
  assert.equal((await post('/me/delete', { password: PASSWORD }, ps[0].token)).status, 200);
  await until(() => ps[1].state.ace?.hostId === ps[1].id || ps[1].state.ace?.hostId === ps[2].id, 'a new host');
  assert.ok(!app.games.ace.rooms.roomOf(ps[0].id));
  close(...ps);
});

test('the pages for the app stores: true, safe, and without the server’s details', async () => {
  for (const path of ['/privacy', '/delete-account']) {
    const res = await fetch(base + path);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(html, /Retro Game/);
    assert.doesNotMatch(html, /onrender|neon\.tech|undefined|null/);
  }
  assert.match(await (await fetch(`${base}/privacy`)).text(), /never recorded/);
});

test('a phone can say what went wrong; nothing endless is kept', async () => {
  const report = { app: '2.1.0', system: 'android 36', screen: '/ace/room/…', message: 'TypeError: x is undefined', stack: 'y'.repeat(9000), username: 'somebody' };
  assert.equal((await post('/crash', report)).status, 200);
  const kept = await app.store.sql.one('SELECT * FROM crash_reports ORDER BY id DESC LIMIT 1');
  assert.equal(kept.message, report.message);
  assert.equal(kept.stack.length, 3000);
  assert.doesNotMatch(JSON.stringify(kept), /somebody/);
  assert.equal((await post('/crash', {})).status, 200, 'an empty one is ignored');
  assert.equal((await app.store.sql.one('SELECT count(*)::int AS n FROM crash_reports')).n, 1);
});
