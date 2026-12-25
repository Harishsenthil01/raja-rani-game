// End-to-end: a real server, real sockets, five bot players.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { defaultConfig } from '../src/game/config.js';

delete process.env.DATABASE_URL;
let app, base;

before(async () => {
  // TEST_DATABASE_URL runs this suite against a real PostgreSQL server instead of the embedded one.
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: { revealMs: 30, backMs: 400 }, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => { closeSockets(); return app.close(); });

const api = async (path, { token, method = 'GET', body } = {}) => {
  const res = await fetch(base + '/api' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

async function player(name) {
  const { body } = await api('/auth/register', { method: 'POST', body: { username: name, password: 'secret123' } });
  const socket = connect(base, { auth: { token: body.token }, transports: ['websocket'], forceNew: true });
  const p = { name, id: body.user.id, token: body.token, socket, state: null, states: [] };
  socket.on('room:state', (s) => { p.state = s; p.states.push(s); });
  await new Promise((r) => socket.on('connect', r));
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return p;
}

const until = async (fn, ms = 5000) => {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
};

let players;

test('register / login rules', async () => {
  assert.equal((await api('/auth/register', { method: 'POST', body: { username: 'a', password: 'secret123' } })).status, 400);
  assert.equal((await api('/auth/register', { method: 'POST', body: { username: 'valid_name', password: '123' } })).status, 400);
  assert.equal((await api('/auth/register', { method: 'POST', body: { username: 'valid_name', password: 'secret123' } })).status, 201);
  assert.equal((await api('/auth/register', { method: 'POST', body: { username: 'VALID_NAME', password: 'secret123' } })).status, 409);
  assert.equal((await api('/auth/login', { method: 'POST', body: { username: 'valid_name', password: 'nope' } })).status, 401);
  assert.equal((await api('/auth/login', { method: 'POST', body: { username: 'Valid_Name', password: 'secret123' } })).status, 200);
  assert.equal((await api('/me')).status, 401);
});

test('room creation, joining and host-only controls', async () => {
  players = await Promise.all(['asha', 'bala', 'chitra', 'dev', 'esha'].map(player));
  const [host, ...rest] = players;
  const config = { ...defaultConfig(), rounds: 3, turnSeconds: 0 };
  const created = await host.emit('room:create', { config });
  assert.ok(created.ok);
  assert.match(created.code, /^[A-Z2-9]{6}$/);

  const info = await api(`/rooms/${created.code.toLowerCase()}`, { token: rest[0].token });
  assert.equal(info.body.joinable, true);
  assert.equal(info.body.hostName, 'asha');

  assert.equal((await rest[0].emit('room:join', { code: 'ZZZZZZ' })).ok, false);
  for (const p of rest) assert.ok((await p.emit('room:join', { code: created.code })).ok);
  await until(() => host.state?.players.length === 5);
  assert.ok(host.state.players.every((p) => p.online));

  // Non-hosts cannot change settings or start.
  assert.equal((await rest[0].emit('game:start')).ok, false);
  assert.equal((await rest[0].emit('room:config', { config })).ok, false);

  // Room is full at 5.
  const extra = await player('fiona');
  const full = await extra.emit('room:join', { code: created.code });
  assert.equal(full.ok, false);
  assert.match(full.error, /full/);
  extra.socket.close();
});

test('a full 3-round game: privacy, turns, scoring, totals', async () => {
  const [host] = players;
  const leaks = [];
  // Bots: whoever is seeker picks a random candidate; everyone checks they never see hidden cards.
  const bots = players.map((p) => {
    const play = (s) => {
      const r = s.round;
      if (!r) return;
      if (r.phase !== 'done') {
        for (const [uid, idx] of Object.entries(r.revealed)) if (idx > r.step) leaks.push({ viewer: p.name, uid, idx });
        if (r.secret && r.seekerId !== null && r.seekerId !== p.id) leaks.push({ viewer: p.name, secret: r.seekerId });
        if (r.seekerId !== p.id && r.candidates.length) leaks.push({ viewer: p.name, candidates: true });
      }
      if (r.phase === 'seeking' && r.seekerId === p.id && r.candidates.length) {
        const pick = r.candidates[Math.floor(Math.random() * r.candidates.length)];
        setTimeout(() => p.socket.emit('game:guess', { accusedId: pick }, () => {}), 5);
      }
    };
    p.socket.on('room:state', play);
    return () => p.socket.off('room:state', play);
  });

  assert.ok((await host.emit('game:start')).ok);
  for (let round = 1; round <= 3; round++) {
    await until(() => ['round_end', 'finished'].includes(host.state.status) && host.state.game.roundsPlayed === round, 8000);
    // Each player saw their own card during the round.
    for (const p of players) assert.notEqual(p.states.findLast((s) => s.round?.number === round)?.round.myRole, null);
    if (round < 3) {
      assert.equal((await players[1].emit('game:next')).ok, false, 'only the host advances');
      assert.ok((await host.emit('game:next')).ok);
    }
  }
  await until(() => players.every((p) => p.state.status === 'finished'));
  for (const stop of bots) stop(); // or they would play the next test's game to its end
  assert.deepEqual(leaks, []);

  const game = host.state.game;
  assert.equal(game.history.length, 3);
  // Server totals equal the sum of each round's earnings, using configured amounts.
  for (const p of players) {
    const sum = game.history.reduce((acc, h) => acc + h.results.find((r) => r.userId === p.id).earned, 0);
    assert.equal(game.totals[p.id], sum);
  }
  for (const h of game.history) {
    assert.deepEqual(h.results.map((r) => r.roleAmount).sort((a, b) => b - a), [1000, 500, 300, 100, 0]);
  }
  assert.equal(game.standings[0].rank, 1);

  const prof = await api('/profile', { token: players[2].token });
  assert.equal(prof.body.stats.rounds, 3);
  assert.equal(prof.body.stats.games, 1);
});

test('late join is refused unless allowed; reconnect restores state', async () => {
  const [host, p2] = players;
  assert.ok((await host.emit('game:again')).ok);
  await until(() => host.state.status === 'lobby');
  assert.ok((await host.emit('room:config', { config: { ...host.state.config, maxPlayers: 5, rounds: 1 } })).ok);
  // Drop one player so a seat is free, start with 4.
  assert.ok((await host.emit('room:kick', { userId: players[4].id })).ok);
  assert.equal((await players[4].emit('room:join', { code: host.state.code })).ok, false, 'kicked players stay out');
  assert.ok((await host.emit('game:start')).ok);
  await until(() => host.state.round?.deck.length === 4);
  assert.deepEqual(host.state.round.deck.map((r) => r.name), ['Raja', 'Rani', 'Mandri', 'Thief']);

  const late = await player('gopal');
  const refused = await late.emit('room:join', { code: host.state.code });
  assert.equal(refused.ok, false);
  assert.match(refused.error, /already started/);

  // Reconnect: a fresh socket for p2 gets the current room state straight away.
  p2.socket.close();
  await until(() => host.state.players.find((p) => p.userId === p2.id).online === false);
  const again = connect(base, { auth: { token: p2.token }, transports: ['websocket'], forceNew: true });
  const restored = await new Promise((r) => again.on('room:state', r));
  assert.equal(restored.code, host.state.code);
  assert.equal(restored.round.myRole !== null, true);
  await until(() => host.state.players.find((p) => p.userId === p2.id).online === true);
  again.close();
  late.socket.close();
});

test('players who don’t come back are taken out, nobody plays for them, and with too few left the game ends', async () => {
  const [host] = players;
  for (const p of players.slice(1, 4)) p.socket.close();
  await until(() => host.state.status !== 'playing', 15000);
  assert.ok(['finished', 'lobby'].includes(host.state.status));
  assert.deepEqual(host.state.news.kind, 'too_few');
  assert.equal(host.state.news.need, 3);
  for (const p of players) p.socket.close();
});

test('bad socket token is rejected', async () => {
  const s = connect(base, { auth: { token: 'nope' }, transports: ['websocket'], forceNew: true });
  const err = await new Promise((r) => s.on('connect_error', r));
  assert.equal(err.message, 'unauthorized');
  s.close();
});

test('rename and table stats', async () => {
  const p = await player('renamer');
  const other = await player('taken_name');
  assert.equal((await api('/me', { token: p.token, method: 'PUT', body: { username: 'taken_name' } })).status, 409);
  assert.equal((await api('/me', { token: p.token, method: 'PUT', body: { username: 'x' } })).status, 400);
  const ok = await api('/me', { token: p.token, method: 'PUT', body: { username: 'Renamed_1' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.username, 'Renamed_1');
  assert.equal((await api('/auth/login', { method: 'POST', body: { username: 'renamed_1', password: 'secret123' } })).status, 200);
  const me = await api('/me', { token: ok.body.token });
  assert.equal(me.body.user.username, 'Renamed_1');
  // Table stats are for members of the room only.
  const created = await p.emit('room:create', { config: defaultConfig() });
  assert.equal((await api(`/rooms/${created.code}/players`, { token: other.token })).status, 404);
  const stats = await api(`/rooms/${created.code}/players`, { token: p.token });
  assert.equal(stats.body.players[0].username, 'Renamed_1');
  assert.ok('winRate' in stats.body.players[0]);
  p.socket.close();
  other.socket.close();
});

test('voice: relay stays inside the room, private talk is private, mic drops when the listener leaves', async () => {
  const [hari, mani, ravi, outsider] = await Promise.all(['v_hari', 'v_mani', 'v_ravi', 'v_out'].map(player));
  for (const p of [hari, mani, ravi, outsider]) {
    p.voice = null;
    p.signals = [];
    p.socket.on('voice:state', (s) => { p.voice = s; });
    p.socket.on('voice:signal', (s) => p.signals.push(s));
  }
  const { code } = await hari.emit('room:create', { config: defaultConfig() });
  for (const p of [mani, ravi]) assert.ok((await p.emit('room:join', { code })).ok);
  await outsider.emit('room:create', { config: defaultConfig() });

  // Connection setup is relayed only between players of the same room.
  assert.ok((await hari.emit('voice:signal', { to: mani.id, data: { type: 'offer', sdp: 'x' } })).ok);
  await until(() => mani.signals.length === 1);
  assert.deepEqual(mani.signals[0], { from: hari.id, data: { type: 'offer', sdp: 'x' } });
  assert.equal((await hari.emit('voice:signal', { to: outsider.id, data: { type: 'offer', sdp: 'x' } })).ok, false);
  assert.equal((await hari.emit('voice:signal', { to: hari.id, data: {} })).ok, false);
  assert.equal(outsider.signals.length, 0);

  // Talking to everyone: everyone in the room sees it, the other room doesn't.
  assert.ok((await mani.emit('voice:status', { live: true })).ok);
  await until(() => ravi.voice?.speakers.length === 1);
  assert.deepEqual(ravi.voice.speakers[0], { userId: mani.id, private: false, toMe: false });
  assert.equal(outsider.voice?.speakers.length ?? 0, 0);

  // Private talk to Hari: Hari sees "to you", Ravi only sees "private" without the listener.
  assert.ok((await mani.emit('voice:status', { live: true, to: hari.id })).ok);
  await until(() => hari.voice?.speakers[0]?.toMe === true);
  await until(() => ravi.voice?.speakers[0]?.private === true);
  assert.equal(ravi.voice.speakers[0].toMe, false);
  assert.equal(ravi.voice.speakers[0].to, undefined, 'others never learn who the private listener is');
  assert.equal((await mani.emit('voice:status', { live: true, to: outsider.id })).ok, false);

  // When the listener leaves, the private talk stops (it never falls back to everyone).
  await hari.emit('room:leave');
  await until(() => ravi.voice?.speakers.length === 0);
  assert.equal(mani.voice.speakers.length, 0);

  for (const p of [hari, mani, ravi, outsider]) p.socket.close();
});

/** A room of `n` new players that has just been started. The first one is the host. */
async function table(n, prefix, config = {}) {
  const people = await Promise.all(Array.from({ length: n }, (_, i) => player(`${prefix}_${i + 1}`)));
  for (const p of people) p.socket.on('room:none', () => { p.state = null; });
  const { code } = await people[0].emit('room:create', { config: { ...defaultConfig(), turnSeconds: 0, ...config } });
  for (const p of people.slice(1)) assert.ok((await p.emit('room:join', { code })).ok);
  assert.ok((await people[0].emit('game:start')).ok);
  await until(() => people.every((p) => p.state?.round?.phase === 'seeking'));
  return { people, code, room: app.rooms.rooms.get(code) };
}
/** Every hunter finds the right player at once, until the round is over. */
async function playRound({ people, room }) {
  const n = room.round.number;
  while (room.status === 'playing' && room.round.number === n) {
    const { seekerId, step, turn, phase } = room.round;
    const p = people.find((x) => x.id === seekerId);
    const target = room.round.seats.find((id) => room.round.hands[id] === step + 1);
    if (phase === 'seeking' && p.state.round.turn === turn && p.state.round.candidates.length) await p.emit('game:guess', { accusedId: target, turn });
    await new Promise((r) => setTimeout(r, 2));
  }
}

test('someone leaves on the results screen: with too few left the game ends there, and says why', async () => {
  const t = await table(3, 'few', { rounds: 5 });
  const [host, second, third] = t.people;
  await playRound(t);
  await until(() => host.state.status === 'round_end');
  assert.ok((await third.emit('room:leave')).ok);
  await until(() => host.state.status === 'finished' && second.state.status === 'finished');
  assert.equal(host.state.players.length, 2);
  assert.deepEqual([host.state.news.kind, host.state.news.need], ['too_few', 3]);
  assert.match(host.state.game.endReason, /Not enough players/);
  assert.equal(host.state.game.standings.length, 3, 'whoever left keeps their money on the board');
  assert.equal(host.state.game.standings.find((s) => s.userId === third.id).username, third.name);
  const { stats } = (await api('/profile', { token: third.token })).body;
  assert.deepEqual([stats.games, stats.rounds], [1, 1], 'and it counts for them as well');
  for (const p of t.people) p.socket.close();
});

test('two taps in the same moment are one guess', async () => {
  const t = await table(4, 'twice', { wrongGuessRule: 'reshuffle', maxMissesPerTurn: 0 });
  const { round } = t.room;
  const p = t.people.find((x) => x.id === round.seekerId);
  const wrong = p.state.round.candidates.filter((id) => round.hands[id] !== 1);
  const { turn } = p.state.round;
  const [a, b] = await Promise.all([p.emit('game:guess', { accusedId: wrong[0], turn }), p.emit('game:guess', { accusedId: wrong[1], turn })]);
  assert.ok(a.ok);
  assert.equal(b.ok, false);
  assert.match(b.error, /already over/);
  assert.equal(round.misses, 1);
  for (const x of t.people) x.socket.close();
});

test('if the host disappears, someone stands in, and the host gets the room back', async () => {
  const people = await Promise.all(['gone_1', 'gone_2', 'gone_3'].map(player));
  const [host, second, third] = people;
  const { code } = await host.emit('room:create', { config: { ...defaultConfig(), turnSeconds: 0 } });
  for (const p of [second, third]) await p.emit('room:join', { code });
  app.rooms.timing.hostAwayMs = 60;
  host.socket.close();
  await until(() => second.state.hostId === second.id && third.state.hostId === second.id);
  assert.ok((await second.emit('game:start')).ok, 'the lobby is not stuck without the host');
  const back = connect(base, { auth: { token: host.token }, transports: ['websocket'], forceNew: true });
  back.on('room:state', (s) => { host.state = s; });
  await until(() => second.state.hostId === host.id && host.state.hostId === host.id);
  assert.equal((await second.emit('game:end')).ok, false, 'the stand-in is a guest again');
  // Somebody who leaves is not waited for.
  await new Promise((r) => back.emit('room:leave', {}, r));
  await until(() => second.state.hostId !== host.id);
  app.rooms.timing.hostAwayMs = 45_000;
  back.close();
  for (const p of people) p.socket.close();
});
