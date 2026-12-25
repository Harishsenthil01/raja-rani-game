// Deleted accounts and database trouble must never block a table or crash the server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { defaultConfig } from '../src/game/config.js';

delete process.env.DATABASE_URL;
let app, base;
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: { revealMs: 20, backMs: 1000 }, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => { closeSockets(); return app.close(); });

const api = async (path, { token, method = 'GET', body } = {}) => {
  const res = await fetch(base + '/api' + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const until = async (fn, what = 'condition', ms = 6000) => {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};
async function player(name) {
  const { body } = await api('/auth/register', { method: 'POST', body: { username: name, password: 'secret123' } });
  const socket = connect(base, { auth: { token: body.token }, transports: ['websocket'], forceNew: true, reconnectionDelay: 20 });
  const p = { name, id: body.user.id, token: body.token, socket, state: null, refused: null };
  socket.on('room:state', (s) => { p.state = s; });
  socket.on('room:none', () => { p.state = null; });
  socket.on('connect_error', (e) => { p.refused = e.message; });
  await new Promise((r) => socket.on('connect', r));
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return p;
}
async function table(prefix, n, config = {}) {
  const ps = await Promise.all(Array.from({ length: n }, (_, i) => player(`${prefix}_${i}`)));
  const { code } = await ps[0].emit('room:create', { config: { ...defaultConfig(), rounds: 1, turnSeconds: 0, ...config } });
  for (const p of ps.slice(1)) assert.ok((await p.emit('room:join', { code })).ok);
  await until(() => ps[0].state?.players.length === n, 'everyone seated');
  return ps;
}
const autoplay = (ps) => ps.forEach((p) => p.socket.on('room:state', (s) => {
  if (s.round?.phase === 'seeking' && s.round.seekerId === p.id && s.round.candidates.length > 0) p.socket.emit('game:guess', { accusedId: s.round.candidates[0] }, () => {});
}));
const close = (ps) => ps.forEach((p) => p.socket.close());

test('starting a game with a deleted account in the lobby: they are removed, the host is told, then it starts', async () => {
  const ps = await table('gone', 4);
  await app.store.deleteUser(ps[2].id);
  const first = await ps[0].emit('game:start');
  assert.equal(first.ok, false);
  assert.match(first.error, /gone_2/);
  await until(() => ps[0].state.players.length === 3, 'ghost removed');
  await until(() => ps[2].refused === 'unauthorized', 'deleted player signed out');
  assert.ok((await ps[0].emit('game:start')).ok);
  await until(() => ps[0].state.status === 'playing', 'game running');
  close(ps);
});

test('a deleted account is signed out everywhere', async () => {
  const p = await player('ghost_api');
  await app.store.deleteUser(p.id);
  for (const path of ['/me', '/profile', '/history']) assert.equal((await api(path, { token: p.token })).status, 401, path);
  assert.equal((await api('/me', { token: p.token, method: 'PUT', body: { username: 'ghost_new' } })).status, 401);
  assert.equal((await p.emit('room:create', { config: defaultConfig() })).ok, false);
  const s = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  assert.equal((await new Promise((r) => s.on('connect_error', r))).message, 'unauthorized');
  s.close();
  close([p]);
});

test('an account deleted in the middle of a round does not freeze the table', async () => {
  const ps = await table('midway', 4);
  assert.ok((await ps[0].emit('game:start')).ok);
  await until(() => ps[0].state.round?.phase === 'seeking', 'first turn');
  await app.store.deleteUser(ps[3].id);
  autoplay(ps);
  for (const p of ps) app.io.to(`user:${p.id}`).emit('room:state', app.rooms.stateFor(app.rooms.roomOf(p.id), p.id));
  await until(() => ps[0].state.status === 'finished', 'game finished', 8000);
  const { stats } = (await api('/profile', { token: ps[0].token })).body;
  assert.deepEqual([stats.games, stats.finished, stats.rounds], [1, 1, 1], 'the others’ game counts');
  close(ps);
});

test('a database hiccup while the result is saved does not freeze the table', async () => {
  const ps = await table('hiccup', 3);
  const { add } = app.rooms.totals;
  app.rooms.totals.add = async () => { throw new Error('Connection terminated unexpectedly'); };
  try {
    autoplay(ps);
    assert.ok((await ps[0].emit('game:start')).ok);
    await until(() => ps[0].state.status === 'finished', 'game finished');
    assert.equal(ps[0].state.game.standings.length, 3);
  } finally {
    app.rooms.totals.add = add;
  }
  close(ps);
});

test('every table size and every wrong-guess rule plays to the end, and the profile counts it', async () => {
  const { WRONG_GUESS_RULES } = await import('../src/game/config.js');
  await Promise.all(Object.keys(WRONG_GUESS_RULES).flatMap((rule, r) => [3, 4, 5].map(async (n) => {
    const ps = await table(`t${r}${n}`, n, { wrongGuessRule: rule, rounds: 2 });
    autoplay(ps);
    assert.ok((await ps[0].emit('game:start')).ok);
    await until(() => ps[0].state.status === 'round_end', `${rule}/${n} round 1`, 15000);
    assert.ok((await ps[0].emit('game:next')).ok);
    await until(() => ps[0].state.status === 'finished', `${rule}/${n} finish`, 15000);
    for (const p of ps) {
      const prof = await api('/profile', { token: p.token });
      const { stats } = prof.body;
      assert.deepEqual([stats.games, stats.rounds, stats.earned], [1, 2, ps[0].state.game.totals[p.id]]);
      assert.equal(stats.wins, ps[0].state.game.standings.find((s) => s.userId === p.id).rank === 1 ? 1 : 0);
      assert.equal(stats.roles.reduce((n, r) => n + r.times, 0), 2);
      assert.deepEqual((await api('/history', { token: p.token })).body, { games: [] }, 'games themselves aren’t kept; app 2.0.0 still asks');
      assert.equal(prof.body.user.username, p.name);
    }
    // Same room again, straight from the results.
    assert.ok((await ps[0].emit('game:again')).ok);
    assert.ok((await ps[0].emit('game:start')).ok);
    close(ps);
  })));
});
