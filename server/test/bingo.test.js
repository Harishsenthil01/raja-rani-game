// Paper Bingo end to end: a real server and real sockets. Rooms, whole matches with 2 to 8 players,
// private sheets, cheating, timers, leaving, reconnecting, a server restart, and the profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { MODES } from '../src/games/bingo/config.js';
import { fullLines, gridFrom, isSheet } from '../src/games/bingo/grid.js';

delete process.env.DATABASE_URL;
const TIMING = { bingo: { startMs: 20, callMs: 8, lineMs: 2, winMs: 10, graceMs: 0, hostAwayMs: 150 } };
const ALL = Array.from({ length: 25 }, (_, i) => i + 1);
let app, base;

const listen = async (a) => {
  await new Promise((r) => a.server.listen(0, r));
  return `http://127.0.0.1:${a.server.address().port}`;
};
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  base = await listen(app);
});
const sockets = [];
after(() => {
  for (const s of sockets) s.close(); // a failed test may have left some open
  return app.close();
});

const api = async (url, { token, method = 'GET', body } = {}) => {
  const res = await fetch(base + '/api' + url, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.9`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
let serial = 0;
async function account(name) {
  const username = `${name}_${(++serial).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const { body, status } = await api('/auth/register', { method: 'POST', body: { username, password: 'secret123' } });
  assert.equal(status, 201);
  return { username, id: body.user.id, token: body.token };
}
function online(p) {
  const socket = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  Object.assign(p, { socket, state: null, none: 0, kicked: null, seen: p.seen ?? [] });
  socket.on('bingo:state', (s) => { p.state = s; p.seen.push(s); });
  socket.on('bingo:none', () => { p.state = null; p.none++; });
  socket.on('bingo:kicked', (k) => { p.state = null; p.kicked = k; });
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return new Promise((r) => socket.on('connect', () => r(p)));
}
const player = async (name) => online(await account(name));
const until = async (fn, ms = 6000, what = '') => {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error(`timed out waiting ${what || fn.toString()}`);
    await new Promise((r) => setTimeout(r, 2));
  }
};
/** A random sheet and Ready, for each of them. */
async function getReady(players, everybody = true) {
  for (const p of players) {
    const { mode } = p.state.config;
    for (const [event, payload] of [['bingo:sheet', { mode, way: 'random' }], ['bingo:ready', { mode, ready: true }]]) {
      const res = await p.emit(event, payload);
      assert.ok(res.ok, res.error);
    }
  }
  if (everybody) await until(() => players.every((p) => p.state.players.every((x) => x.ready)), 6000, 'until everybody is ready');
}
const start = async (players, host = players[0]) => {
  await getReady(players);
  const res = await host.emit('bingo:start', { mode: host.state.config.mode });
  assert.ok(res.ok, res.error);
};
/** Players in a waiting room. The first one is the host. */
async function room(n, config = {}) {
  const players = await Promise.all(Array.from({ length: n }, (_, i) => player(`p${i}`)));
  const { ok, code, error } = await players[0].emit('bingo:create', { config: { maxPlayers: Math.max(n, 2), ...config } });
  assert.ok(ok, error);
  for (const p of players.slice(1)) assert.ok((await p.emit('bingo:join', { code })).ok);
  await until(() => players.every((p) => p.state?.players.length === n));
  return { players, code };
}
async function started(n, config) {
  const r = await room(n, config);
  await start(r.players);
  await until(() => r.players.every((p) => p.state?.match?.phase === 'choose'), 6000, 'for the first turn');
  return r;
}
const caller = (players) => players.find((p) => p.id === p.state?.match?.callerId && p.state.match.phase === 'choose');
const free = (p) => Array.from({ length: p.state.match.mode.numbers }, (_, i) => i + 1).filter((n) => !p.state.match.called.includes(n));
const close = (players) => players.forEach((p) => p.socket.close());
/** Everyone calls in turn until it's over. `pick` chooses the number. */
async function playOut(players, pick = (p) => free(p)[Math.floor(Math.random() * free(p).length)]) {
  while (players[0].state.status === 'playing') {
    const p = caller(players);
    if (p) {
      const { turn } = p.state.match;
      const res = await p.emit('bingo:call', { number: pick(p), turn });
      assert.ok(res.ok, res.error);
      await until(() => players[0].state.status !== 'playing' || (players[0].state.match.phase === 'choose' && players[0].state.match.turn > turn));
    } else await new Promise((r) => setTimeout(r, 2));
  }
  await until(() => players.every((p) => p.state.status === 'finished'));
}

// ---------- rooms

test('the app is told about Paper Bingo, next to the other games', async () => {
  const { body } = await api('/meta');
  assert.equal(body.games.bingo.name, 'Paper Bingo');
  assert.deepEqual(body.games.bingo.modes.map((m) => [m.size, m.numbers, m.letters.length]), [[5, 25, 5], [6, 36, 6], [7, 49, 7], [8, 64, 8]]);
  assert.equal(body.games.bingo.modes[0].id, 'standard', 'rooms and saved rules from before keep their size');
  assert.equal(body.games.bingo.defaultConfig.mode, 'standard');
  assert.equal(body.games.bingo.minPlayers, 2);
  assert.equal(body.games.bingo.defaultConfig.tieRule, 'shared');
  assert.equal(body.games.wwe.name, 'WWE Cards');
  assert.ok(body.defaultConfig.roles.length >= 5);
});

test('rooms: a name if you like, a code to join with, a limit, and only the host is in charge', async () => {
  const host = await player('host');
  const { code } = await host.emit('bingo:create', { config: { name: '  Friday   night ', maxPlayers: 3 } });
  assert.match(code, /^[A-Z2-9]{6}$/);
  await until(() => host.state);
  assert.equal(host.state.config.name, 'Friday night');
  const [b, c, d] = await Promise.all(['b', 'c', 'd'].map(player));
  assert.match((await host.emit('bingo:start')).error, /at least 2 players/);
  assert.match((await b.emit('bingo:join', { code: 'XXXXXX' })).error, /No room with that code/);
  assert.ok((await b.emit('bingo:join', { code: code.toLowerCase() })).ok);
  assert.ok((await c.emit('bingo:join', { code })).ok);
  assert.match((await d.emit('bingo:join', { code })).error, /full/);
  await until(() => host.state.players.length === 3);
  assert.deepEqual(b.state.players.map((p) => p.username), [host, b, c].map((p) => p.username));
  assert.equal(b.state.hostId, host.id);

  for (const [event, payload] of [['bingo:start'], ['bingo:config', { config: { maxPlayers: 5 } }], ['bingo:kick', { userId: c.id }], ['bingo:end']]) assert.match((await b.emit(event, payload)).error, /Only the host/);
  assert.match((await host.emit('bingo:config', { config: { maxPlayers: 2 } })).error, /3 players are already here/);
  assert.match((await host.emit('bingo:config', { config: { maxPlayers: 99 } })).error, /between 2 and 8/);
  assert.ok((await host.emit('bingo:config', { config: { maxPlayers: 4, turnSeconds: 45, name: 'New name' } })).ok);
  await until(() => c.state.config.turnSeconds === 45);
  assert.equal((await api(`/lobby/${code}`, { token: d.token })).body.game, 'bingo');

  await getReady([b], false);
  await until(() => host.state.players.find((p) => p.userId === b.id).ready);
  assert.ok((await host.emit('bingo:kick', { userId: c.id })).ok);
  await until(() => c.kicked);
  assert.match((await c.emit('bingo:join', { code })).error, /removed you/);
  close([host, b, c, d]);
});

// ---------- the sheets before a match

test('nobody can start until everybody has a full sheet and is ready, the host too', async () => {
  const { players: [a, b, c] } = await room(3);
  const mode = 'standard';
  assert.ok(a.state.players.every((p) => !p.ready), 'nobody is ready by themselves, not even the host');
  assert.equal(a.state.sheet, null);
  assert.match((await a.emit('bingo:ready', { mode, ready: true })).error, /Fill in your sheet first/);
  assert.match((await a.emit('bingo:start', { mode })).error, /^Not ready yet: p0_\w+, p1_\w+, p2_\w+\./);

  // At random: the server writes it. It can be written again until they are ready.
  assert.ok((await a.emit('bingo:sheet', { mode, way: 'random' })).ok);
  await until(() => a.state.sheet);
  const first = a.state.sheet.grid;
  assert.ok(isSheet(first, MODES[0]));
  assert.equal(a.state.players[0].ready, false, 'a full sheet still has to be confirmed');
  assert.ok((await a.emit('bingo:sheet', { mode, way: 'random' })).ok);
  await until(() => String(a.state.sheet.grid) !== String(first));

  // Their own: 1 to 25 in the order the boxes were tapped.
  const places = [12, 0, 4, 20, 24, 6, 7, 8, 11, 13, 16, 17, 18, 1, 2, 3, 5, 9, 10, 14, 15, 19, 21, 22, 23];
  const own = gridFrom(places, MODES[0]);
  assert.equal(own[12], 1);
  assert.equal(own[23], 25);
  assert.ok((await b.emit('bingo:sheet', { mode, way: 'own', grid: own })).ok);
  await until(() => b.state.sheet);
  assert.deepEqual(b.state.sheet, { way: 'own', grid: own });

  for (const p of [a, b]) assert.ok((await p.emit('bingo:ready', { mode, ready: true })).ok);
  await until(() => c.state.players.filter((p) => p.ready).length === 2);
  assert.match((await a.emit('bingo:start', { mode })).error, /^Not ready yet: p2_\w+\./);
  assert.match((await b.emit('bingo:start', { mode })).error, /Only the host/);
  await getReady([c], false);
  assert.ok((await a.emit('bingo:start', { mode })).ok);
  await until(() => [a, b, c].every((p) => p.state.match));
  assert.deepEqual(b.state.match.mine.grid, own, 'they play with exactly the sheet they filled in');
  assert.equal(b.state.sheet, null);
  assert.match((await b.emit('bingo:sheet', { mode, way: 'random' })).error, /already started/);
  assert.match((await b.emit('bingo:ready', { mode, ready: false })).error, /already started/);
  assert.deepEqual(b.state.match.mine.grid, own);
  close([a, b, c]);
});

test('an incomplete or made-up sheet is refused, whatever the phone says', async () => {
  const { players: [a, b] } = await room(2);
  const mode = 'standard';
  const twice = [...ALL.slice(0, 24), 1];
  const bad = [undefined, null, 'x', {}, [], ALL.slice(0, 24), [...ALL, 26], twice, [...ALL.slice(0, 24), 26], [...ALL.slice(0, 24), 0], [...ALL.slice(0, 24), null], ALL.map(String), [...ALL.slice(0, 24), 24.5], Array(25), Object.assign(Array(25), { 0: 1 }), Array.from({ length: 36 }, (_, i) => i + 1)];
  for (const grid of bad) assert.match((await a.emit('bingo:sheet', { mode, way: 'own', grid })).error, /not complete/, JSON.stringify(grid));
  assert.equal(a.state.sheet, null);
  assert.match((await a.emit('bingo:ready', { mode, ready: true })).error, /Fill in your sheet first/);

  // One that is there stays when a bad one is sent, and can be put away.
  assert.ok((await a.emit('bingo:sheet', { mode, way: 'own', grid: ALL })).ok);
  assert.ok(!(await a.emit('bingo:sheet', { mode, way: 'own', grid: twice })).ok);
  await until(() => a.state.sheet);
  assert.deepEqual(a.state.sheet.grid, ALL);
  assert.ok((await a.emit('bingo:sheet', { mode, way: null })).ok);
  await until(() => a.state.sheet === null);
  close([a, b]);
});

test('ready means locked: the sheet only changes after they take it back', async () => {
  const { players: [a, b] } = await room(2);
  const mode = 'standard';
  await getReady([a, b]);
  const { grid } = a.state.sheet;
  for (const payload of [{ way: 'random' }, { way: 'own', grid: ALL }, { way: null }, {}]) assert.match((await a.emit('bingo:sheet', { mode, ...payload })).error, /locked/);
  assert.deepEqual(a.state.sheet.grid, grid);
  assert.ok((await a.emit('bingo:ready', { mode, ready: false })).ok);
  await until(() => !b.state.players[0].ready);
  assert.deepEqual(a.state.sheet.grid, grid, 'taking Ready back keeps the sheet until they change it');
  assert.match((await a.emit('bingo:start', { mode })).error, /^Not ready yet: p0/);
  assert.ok((await a.emit('bingo:sheet', { mode, way: 'own', grid: ALL })).ok);
  assert.ok((await a.emit('bingo:ready', { mode, ready: true })).ok);
  assert.ok((await a.emit('bingo:start', { mode })).ok);
  await until(() => a.state.match);
  assert.deepEqual(a.state.match.mine.grid, ALL);
  close([a, b]);
});

test('before the match the others see a name and Ready or not, and nothing of a sheet', async () => {
  const { players } = await room(3);
  await getReady(players);
  await until(() => players.every((p) => p.state.sheet));
  players.forEach((p, i) => {
    for (const s of p.seen) for (const x of s.players) assert.deepEqual(Object.keys(x).sort(), ['missing', 'online', 'ready', 'userId', 'username']);
    const all = JSON.stringify(p.seen);
    players.forEach((other, k) => {
      if (k === i) return;
      const { grid } = other.state.sheet;
      for (let row = 0; row < 25; row += 5) assert.ok(!all.includes(`${grid.slice(row, row + 5)}`), 'a row of someone else’s sheet');
    });
  });
  // Nobody can ask for one, or fill in one for somebody else.
  const [a, b] = players;
  const { grid } = b.state.sheet;
  assert.ok((await a.emit('bingo:ready', { mode: 'standard', ready: false })).ok);
  assert.ok((await a.emit('bingo:sheet', { mode: 'standard', way: 'own', grid: ALL, userId: b.id, me: b.id })).ok);
  await until(() => String(a.state.sheet.grid) === String(ALL));
  assert.deepEqual(b.state.sheet.grid, grid);
  const info = await api(`/bingo/rooms/${a.state.code}`, { token: (await account('nosy')).token });
  assert.ok(info.body.players === 3 && !JSON.stringify(info.body).includes('grid'));
  close(players);
});

test('another size clears every sheet and every Ready; other rules leave them alone', async () => {
  const { players: [a, b] } = await room(2);
  await getReady([a, b]);
  assert.ok((await a.emit('bingo:config', { config: { ...a.state.config, turnSeconds: 45 } })).ok);
  await until(() => b.state.config.turnSeconds === 45);
  assert.ok(b.state.players.every((p) => p.ready) && b.state.sheet);
  assert.match((await b.emit('bingo:config', { config: { ...a.state.config, mode: 'eight' } })).error, /Only the host/);
  assert.match((await a.emit('bingo:config', { config: { ...a.state.config, mode: 'nine' } })).error, /not available/);
  assert.ok((await a.emit('bingo:config', { config: { ...a.state.config, mode: 'eight' } })).ok);
  await until(() => b.state.config.mode === 'eight');
  assert.ok(b.state.players.every((p) => !p.ready) && b.state.sheet === null && a.state.sheet === null);
  // Someone who was still filling in the old size is told, instead of getting a wrong sheet.
  assert.match((await b.emit('bingo:sheet', { mode: 'standard', way: 'own', grid: ALL })).error, /just changed the size/);
  assert.match((await b.emit('bingo:ready', { mode: 'standard', ready: true })).error, /just changed the size/);
  assert.match((await b.emit('bingo:sheet', { mode: 'eight', way: 'own', grid: ALL })).error, /not complete/);
  close([a, b]);
});

for (const { id: mode, size, numbers } of MODES) {
  test(`${size} × ${size}: a whole match with ${numbers} numbers, won with ${size} lines`, async () => {
    const { players } = await room(3, { mode });
    const [a, b, c] = players;
    const own = gridFrom(Array.from({ length: numbers }, (_, i) => (i * 5 + 3) % numbers).filter((x, i, all) => all.indexOf(x) === i).concat(Array.from({ length: numbers }, (_, i) => i)).filter((x, i, all) => all.indexOf(x) === i), { size });
    assert.ok((await b.emit('bingo:sheet', { mode, way: 'own', grid: own })).ok);
    assert.ok((await b.emit('bingo:ready', { mode, ready: true })).ok);
    await getReady([a, c], false);
    assert.ok((await a.emit('bingo:start', { mode })).ok);
    await until(() => players.every((p) => p.state.match?.phase === 'choose'));
    assert.deepEqual(b.state.match.mine.grid, own);
    for (const p of players) assert.ok(isSheet(p.state.match.mine.grid, { size, numbers }));
    const turn = caller(players);
    assert.match((await turn.emit('bingo:call', { number: numbers + 1, turn: turn.state.match.turn })).error, new RegExp(`from 1 to ${numbers}`));
    await playOut(players);
    const { result, progress, called } = a.state.match;
    assert.equal(result.reason, 'bingo');
    for (const w of result.winnerIds) assert.ok(progress[w] >= size);
    for (const p of players) {
      assert.equal(fullLines(p.state.match.mine.grid, called, size).length, progress[p.id]);
      for (const s of p.seen.filter((x) => x.status === 'playing' && x.match.phase === 'choose')) assert.ok(Object.values(s.match.progress).every((n) => n < size), 'it ends with the line that wins');
    }
    await app.games.bingo.rooms.settled();
    assert.equal((await api('/stats', { token: a.token })).body.games.bingo.details.find((d) => d.label === 'Most lines in a match').value, progress[a.id]);
    close(players);
  });
}

test('leaving before the start: the list and the start follow, and a sheet leaves with its owner', async () => {
  const { players: [a, b, c], code } = await room(3);
  const mode = 'standard';
  await getReady([a, b], false);
  assert.match((await a.emit('bingo:start', { mode })).error, /^Not ready yet: p2/);
  assert.ok((await c.emit('bingo:leave')).ok);
  await until(() => a.state.players.length === 2);
  assert.ok(a.state.players.every((p) => p.ready), 'now it can start');
  assert.ok((await b.emit('bingo:leave')).ok);
  await until(() => a.state.players.length === 1);
  assert.deepEqual(Object.keys(app.games.bingo.rooms.rooms.get(code).sheets), [String(a.id)]);
  assert.match((await a.emit('bingo:start', { mode })).error, /at least 2 players/);
  assert.ok((await b.emit('bingo:join', { code })).ok);
  await until(() => a.state.players.length === 2);
  assert.equal(a.state.players[1].ready, false, 'whoever comes back starts with an empty sheet');
  assert.match((await a.emit('bingo:start', { mode })).error, /^Not ready yet: p1/);
  close([a, b, c]);
});

test('a confirmed sheet is still there after losing the connection, and after the server restarted', async () => {
  const { players: [a, b], code } = await room(2);
  await getReady([a, b]);
  const { grid } = b.state.sheet;
  b.socket.close();
  await until(() => !a.state.players[1].online);
  assert.ok(a.state.players[1].ready, 'offline for a moment is still ready');
  await online(b);
  await until(() => b.state);
  assert.deepEqual(b.state.sheet, { way: 'random', grid });
  assert.ok(b.state.players[1].ready);

  await new Promise((r) => { setTimeout(r, 260); }); // rooms are saved a moment after a change
  await app.games.bingo.rooms.settled();
  const [saved] = (await app.games.bingo.rooms.saved.loadRooms()).filter((r) => r.code === code);
  assert.deepEqual(saved.sheets[b.id], { way: 'random', grid, ready: true });
  close([a, b]);
});

test('phones with app 2.0.0 don’t know about sheets: they get a random one and play along', async () => {
  const { players: [a, b, c] } = await room(3);
  assert.match((await a.emit('bingo:start')).error, /^Not ready yet: p1_\w+, p2_\w+\./, 'an old host is ready by tapping Start');
  assert.ok((await b.emit('bingo:ready', { ready: true })).ok);
  assert.ok((await b.emit('bingo:ready', { ready: false })).ok);
  assert.ok((await b.emit('bingo:ready', { ready: true })).ok);
  await getReady([c], false);
  assert.ok((await a.emit('bingo:start')).ok);
  await until(() => [a, b, c].every((p) => p.state.match));
  for (const p of [a, b, c]) assert.ok(isSheet(p.state.match.mine.grid, MODES[0]));
  close([a, b, c]);
});

// ---------- whole matches

for (const n of [2, 3, 4, 5, 8]) {
  test(`a whole match with ${n} players: turns, marks, letters and one result for everyone`, async () => {
    const { players, code } = await started(n);
    const late = await player('late');
    assert.match((await late.emit('bingo:join', { code })).error, /already started/);

    // Everyone has a sheet of their own.
    const sheets = players.map((p) => p.state.match.mine.grid);
    for (const g of sheets) assert.deepEqual([...g].sort((a, b) => a - b), ALL);
    assert.equal(new Set(sheets.map(String)).size, n);
    const { seats, starterId } = players[0].state.match;
    assert.deepEqual(seats, players.map((p) => p.id));

    await playOut(players);
    const { match } = players[0].state;
    const { result, calls } = match;
    assert.equal(result.reason, 'bingo');

    // The turns went round the table from whoever was picked to start.
    const from = seats.indexOf(starterId);
    calls.forEach((call, i) => {
      assert.equal(call.callerId, seats[(from + i) % n]);
      assert.equal(call.round, 1 + Math.floor(i / n));
      assert.equal(call.cause, 'player');
    });
    assert.equal(result.calls, calls.length);
    assert.equal(result.rounds, calls.at(-1).round);
    assert.equal(new Set(match.called).size, match.called.length);

    // Everybody was sent the same thing at every step, apart from their own sheet.
    const shared = (s) => { const { mine, last, ...rest } = s.match; return JSON.stringify([s.status, { ...rest, last: last && { ...last, mine: null } }]); };
    const story = (p) => [...new Set(p.seen.filter((s) => s.match).map(shared))];
    for (const p of players.slice(1)) assert.deepEqual(story(p), story(players[0]));

    players.forEach((p, i) => {
      // The sheet never changed, and the lines on it are right after every single call.
      for (const s of p.seen.filter((x) => x.match)) {
        assert.deepEqual(s.match.mine.grid, sheets[i]);
        const lines = fullLines(sheets[i], s.match.called, 5);
        assert.deepEqual([...s.match.mine.lines].sort((a, b) => a - b), lines);
        assert.equal(s.match.progress[p.id], lines.length);
      }
      // Nobody was ever sent someone else's sheet, or even a row of it, before the end. (The called
      // numbers are public, and could match a row by chance.)
      const text = (list) => JSON.stringify(list.map((s) => ({ ...s, match: s.match && { ...s.match, called: null } })));
      const running = text(p.seen.filter((s) => s.status === 'playing'));
      const all = text(p.seen);
      players.forEach((other, k) => {
        if (k === i) return;
        for (let row = 0; row < 25; row += 5) assert.ok(!running.includes(`${sheets[k].slice(row, row + 5)}`), 'a row of someone else’s sheet');
        assert.equal(all.includes(String(sheets[k])), result.winnerIds.includes(other.id), 'only the winner’s sheet, and only at the end');
      });
    });
    for (const id of result.winnerIds) assert.ok(match.progress[id] >= 5);
    for (const s of result.standings.filter((x) => !result.winnerIds.includes(x.userId))) assert.ok(s.lines < 5 || result.winnerIds.length === 0);
    close([...players, late]);
  });
}

test('cheating: out of turn, twice, a used number, or made-up numbers', async () => {
  const { players } = await started(3);
  const p = caller(players);
  const other = players.find((x) => x !== p);
  const { turn } = p.state.match;
  assert.match((await other.emit('bingo:call', { number: 4, turn })).error, /not your turn/);
  for (const number of [0, 26, 3.5, '4', null, [4], { $gt: 0 }]) assert.match((await p.emit('bingo:call', { number, turn })).error, /from 1 to 25/);
  assert.match((await p.emit('bingo:call', undefined)).error, /already over|from 1 to 25/);

  // Two different numbers at the same moment: the first one counts, and it can't be changed.
  const [one, two] = await Promise.all([p.emit('bingo:call', { number: 4, turn }), p.emit('bingo:call', { number: 5, turn })]);
  assert.equal(one.ok, true);
  assert.equal(two.ok, false);
  await until(() => caller(players) && caller(players).state.match.turn > turn);
  const next = caller(players);
  assert.notEqual(next, p);
  assert.match((await next.emit('bingo:call', { number: 4, turn: next.state.match.turn })).error, /4 has already been called/);
  assert.match((await p.emit('bingo:call', { number: 6, turn: next.state.match.turn })).error, /not your turn/);
  assert.deepEqual(next.state.match.called, [4]);

  // Nothing a player sends can touch the sheets.
  const before = players.map((x) => x.state.match.mine.grid);
  for (const event of ['bingo:grid', 'bingo:mark', 'bingo:regenerate']) players[0].socket.emit(event, { grid: ALL });
  await players[0].emit('bingo:start');
  assert.match((await players[0].emit('bingo:config', { config: {} })).error, /between matches/);
  await players[0].emit('bingo:sync');
  assert.deepEqual(players.map((x) => x.state.match.mine.grid), before);
  const outsider = await player('outsider');
  assert.match((await outsider.emit('bingo:call', { number: 7, turn: 2 })).error, /not in a room/);
  close([...players, outsider]);
});

test('the winner page shows the winner’s sheet; the match is added up for everybody, and isn’t kept', async () => {
  const { players } = await started(3, { name: 'Lunch break' });
  await playOut(players);
  const { result, sheets, progress } = players[0].state.match;
  for (const id of result.winnerIds) assert.deepEqual(sheets[id].grid, players.find((p) => p.id === id).state.match.mine.grid);
  await app.games.bingo.rooms.settled();
  for (const p of players) {
    const stats = (await api('/stats', { token: p.token })).body.games;
    assert.equal(stats.bingo.played, 1);
    assert.equal(stats.bingo.wins, result.winnerIds.includes(p.id) ? 1 : 0);
    assert.equal(stats.bingo.details.find((d) => d.label === 'Lines completed').value, progress[p.id]);
    assert.equal(stats.wwe.played, 0);
    assert.equal(stats['raja-rani'].played, 0);
    assert.deepEqual((await api('/bingo/history', { token: p.token })).body, { matches: [] });
  }
  assert.equal(await app.store.sql.one("SELECT 1 AS x FROM matches WHERE game = 'bingo'"), null, 'nobody’s sheet stays in the database');
  close(players);
});

test('a shared win counts for both players', async () => {
  const { players, code } = await started(3, { starter: 'first' });
  // Give two players sheets that finish on the same number (the rules for it are tested in bingo-engine.test.js).
  const { match } = app.games.bingo.rooms.rooms.get(code);
  const [a, b, c] = players;
  match.grids[a.id] = [...ALL.slice(0, 20), 22, 21, 23, 24, 25];
  match.grids[b.id] = ALL;
  match.grids[c.id] = [1, 22, 2, 3, 4, 23, 5, 6, 7, 8, 9, 10, 24, 11, 12, 13, 14, 15, 16, 25, 17, 18, 19, 20, 21];
  await playOut(players, (p) => free(p)[0]);
  const { result, sheets } = c.state.match;
  assert.deepEqual([...result.winnerIds].sort((x, y) => x - y), [a.id, b.id].sort((x, y) => x - y));
  assert.equal(result.winnerId, null);
  assert.equal(Object.keys(sheets).length, 2);
  await app.games.bingo.rooms.settled();
  for (const [p, wins] of [[a, 1], [b, 1], [c, 0]]) {
    const { bingo } = (await api('/stats', { token: p.token })).body.games;
    assert.equal(bingo.wins, wins);
    assert.equal(bingo.details.find((d) => d.label === 'Fastest BINGO').value, wins ? '21 numbers' : '–');
  }
  close(players);
});

test('play again: the same players get new sheets', async () => {
  const { players } = await started(2);
  const first = players.map((p) => p.state.match.mine.grid);
  await playOut(players);
  assert.match((await players[1].emit('bingo:again')).error, /Only the host/);
  assert.ok((await players[0].emit('bingo:again')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby' && !p.state.match));
  assert.deepEqual(players[0].state.players.map((p) => p.ready), [false, false]);
  assert.ok(players.every((p) => p.state.sheet === null), 'the old sheets are gone');
  await start(players);
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  players.forEach((p, i) => assert.notDeepEqual(p.state.match.mine.grid, first[i]));
  assert.deepEqual(players[0].state.match.called, []);
  close(players);
});

// ---------- time, leaving and coming back

test('out of time: a number is called for them and the game goes on', async () => {
  const { players, code } = await started(2);
  const r = app.games.bingo.rooms.rooms.get(code);
  const id = r.match.callerId;
  r.clock.ends = Date.now() - 1; // the turn has just run out
  app.games.bingo.rooms.arm(r);
  await until(() => players[0].state.match.called.length === 1);
  const [call] = players[1].state.match.calls;
  assert.deepEqual([call.callerId, call.cause], [id, 'timeout']);
  close(players);
});

test('a number tapped before time ran out still counts when the network is slow', async () => {
  const { players, code } = await started(2);
  const { rooms } = app.games.bingo;
  const r = rooms.rooms.get(code);
  rooms.timing.graceMs = 400;
  try {
    r.clock.ends = Date.now() - 20;
    rooms.arm(r);
    const p = caller(players);
    assert.ok((await p.emit('bingo:call', { number: 9, turn: r.match.turn })).ok);
    await until(() => p.state.match.called.length === 1);
    assert.equal(p.state.match.calls[0].cause, 'player');
  } finally {
    rooms.timing.graceMs = 0;
  }
  close(players);
});

test('dropping out and coming back: the same sheet with every mark, and nobody has called for them', async () => {
  const { players } = await started(3, { starter: 'first' });
  const gone = players[1];
  const sheet = gone.state.match.mine.grid;
  gone.socket.close();
  await until(() => players[0].state.players.find((p) => p.userId === gone.id).missing?.why === 'offline');
  const first = players[0];
  assert.ok((await first.emit('bingo:call', { number: 7, turn: first.state.match.turn })).ok);
  await until(() => first.state.match.phase === 'choose' && first.state.match.callerId === gone.id);
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(first.state.match.called, [7], 'the table waits');
  assert.equal(first.state.match.deadline, null);
  await online(gone);
  await until(() => gone.state?.match?.deadline);
  assert.deepEqual(gone.state.match.mine.grid, sheet);
  assert.deepEqual(gone.state.match.called, [7]);
  assert.equal(gone.state.match.callerId, gone.id, 'and it is still their turn');
  await playOut(players);
  assert.ok(players[0].state.match.calls.every((c) => c.cause === 'player'));
  close(players);
});

test('with nobody there the match waits, and goes on when someone is back', async () => {
  const { players, code } = await started(2);
  const r = app.games.bingo.rooms.rooms.get(code);
  close(players);
  await until(() => !app.games.bingo.rooms.anyoneOnline(r));
  await new Promise((res) => setTimeout(res, 400)); // longer than an offline player's turn
  assert.equal(r.match.called.length, 0);
  assert.equal(r.match.deadline, null);
  await Promise.all(players.map((p) => online(p)));
  await until(() => players[0].state?.match.deadline);
  assert.ok(players[0].state.match.deadline > Date.now());
  close(players);
});

test('leaving: the others play on, and the last one left wins', async () => {
  const { players } = await started(3, { starter: 'first' });
  const [a, b, c] = players;
  assert.ok((await a.emit('bingo:leave')).ok);
  await until(() => a.none && b.state.match.callerId === b.id);
  assert.equal(b.state.match.event.kind, 'left');
  assert.equal(b.state.hostId, b.id);
  assert.ok((await b.emit('bingo:call', { number: 3, turn: b.state.match.turn })).ok);
  assert.ok((await b.emit('bingo:leave')).ok);
  await until(() => c.state.status === 'finished');
  assert.equal(c.state.match.result.reason, 'last_player');
  assert.equal(c.state.match.result.winnerId, c.id);
  close(players);
});

test('if the host disappears, someone who is there takes over', async () => {
  const { players } = await room(3);
  players[0].socket.close();
  await until(() => players[1].state.hostId === players[1].id);
  await getReady(players.slice(1), false);
  assert.match((await players[1].emit('bingo:start', { mode: 'standard' })).error, /^Not ready yet: p0/);
  assert.ok((await players[1].emit('bingo:kick', { userId: players[0].id })).ok);
  assert.ok((await players[1].emit('bingo:start', { mode: 'standard' })).ok, 'without them it can start');
  close(players);
});

test('the host can stop it: most lines wins, and before the first number nothing is kept', async () => {
  const { players, code } = await started(2, { starter: 'first' });
  assert.ok((await players[0].emit('bingo:end')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby'));
  await start(players);
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const { match } = app.games.bingo.rooms.rooms.get(code);
  match.grids[players[1].id] = ALL;
  for (let n = 1; n <= 5; n++) {
    await until(() => caller(players));
    const p = caller(players);
    assert.ok((await p.emit('bingo:call', { number: n, turn: p.state.match.turn })).ok);
    await until(() => players[0].state.match.phase === 'choose' && players[0].state.match.called.length === n);
  }
  const lines = players[0].state.match.progress;
  assert.ok((await players[0].emit('bingo:end')).ok);
  await until(() => players.every((p) => p.state.status === 'finished'));
  const { result } = players[0].state.match;
  assert.equal(result.reason, 'host');
  assert.equal(lines[players[1].id], 1);
  assert.ok(result.winnerIds.includes(players[1].id));
  await app.games.bingo.rooms.settled();
  assert.equal((await api('/stats', { token: players[0].token })).body.games.bingo.played, 1, 'the match without a number doesn’t count');
  close(players);
});

test('a new name shows up at the table, and a deleted account can’t block the start', async () => {
  const { players } = await room(3);
  const name = `new_${Math.random().toString(36).slice(2, 8)}`;
  assert.equal((await api('/me', { token: players[1].token, method: 'PUT', body: { username: name } })).status, 200);
  await until(() => players[0].state.players[1].username === name);
  await getReady(players);
  await app.store.sql.query('DELETE FROM users WHERE id = $1', [players[2].id]);
  assert.match((await players[0].emit('bingo:start', { mode: 'standard' })).error, /that account was deleted/);
  assert.ok((await players[0].emit('bingo:start', { mode: 'standard' })).ok);
  await until(() => players[0].state.match);
  assert.deepEqual(players[0].state.match.names, { [players[0].id]: players[0].username, [players[1].id]: name });
  close(players);
});

test('trouble with the database never stops a match', async () => {
  const { players } = await started(2);
  const { saved } = app.games.bingo.rooms;
  const { add, saveRoom } = saved;
  const { error } = console;
  console.error = () => {};
  saved.add = async () => { throw new Error('the database is away'); };
  saved.saveRoom = saved.add;
  try {
    await playOut(players);
    assert.equal(players[0].state.match.result.reason, 'bingo');
    await app.games.bingo.rooms.settled();
  } finally {
    Object.assign(saved, { add, saveRoom });
    console.error = error;
  }
  close(players);
});

test('voice: the room hears you, a private talk stays private, and other games are a separate line', async () => {
  const { players: [a, b, c] } = await room(3);
  for (const p of [a, b, c]) {
    p.heard = [];
    for (const line of ['', 'wwe:', 'bingo:']) p.socket.on(`${line}voice:signal`, (x) => p.heard.push([line, x]));
  }
  assert.ok((await a.emit('bingo:voice:signal', { to: b.id, data: { hello: 1 } })).ok);
  await until(() => b.heard.length === 1);
  assert.equal(b.heard[0][0], 'bingo:');
  assert.equal(c.heard.length, 0);
  assert.equal((await a.emit('voice:signal', { to: b.id, data: { hello: 1 } })).ok, false, 'not in a Raja Rani room');
  assert.equal((await a.emit('wwe:voice:signal', { to: b.id, data: { hello: 1 } })).ok, false, 'not in a WWE Cards room');
  close([a, b, c]);
});

test('a match in progress survives a server restart, with every sheet and mark', async (t) => {
  if (process.env.TEST_DATABASE_URL) return t.skip('uses its own database folder');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bingo-restart-'));
  const [oldApp, oldBase] = [app, base];
  try {
    app = await createApp({ dataDir, timing: TIMING, clientDir: '/nonexistent' });
    base = await listen(app);
    const { players, code } = await started(3);
    for (let i = 0; i < 6; i++) {
      await until(() => caller(players));
      const p = caller(players);
      await p.emit('bingo:call', { number: free(p)[0], turn: p.state.match.turn });
      await until(() => players.every((q) => q.state.match.called.length === i + 1 && q.state.match.phase === 'choose')); // on every phone: they are all read below
    }
    const was = players.map((p) => p.state.match);
    close(players);
    await new Promise((r) => setTimeout(r, 260)); // the room is saved shortly after a change
    await app.games.bingo.rooms.settled();
    await app.close();

    app = await createApp({ dataDir, timing: TIMING, clientDir: '/nonexistent' });
    base = await listen(app);
    await Promise.all(players.map(online));
    await until(() => players.every((p) => p.state?.match));
    players.forEach((p, i) => {
      assert.equal(p.state.code, code);
      assert.deepEqual(p.state.match.mine, was[i].mine);
      assert.deepEqual(p.state.match.called.slice(0, 6), was[i].called);
    });
    await playOut(players);
    close(players);
    await new Promise((r) => setTimeout(r, 260));
    await app.close();
  } finally {
    if (app !== oldApp) await app.close().catch(() => {}); // after a mistake it is still open, and the run would never end
    [app, base] = [oldApp, oldBase];
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
