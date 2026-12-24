// Paper Bingo end to end: a real server and real sockets. Rooms, whole matches with 2 to 8 players,
// private sheets, cheating, timers, leaving, reconnecting, a server restart, history and the profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { fullLines } from '../src/games/bingo/grid.js';

delete process.env.DATABASE_URL;
const TIMING = { bingo: { startMs: 20, callMs: 8, lineMs: 2, winMs: 10, graceMs: 0, awayTurnSeconds: 0.25, hostAwayMs: 150 } };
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
/** Players in a room, ready to start. The first one is the host. */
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
  const res = await r.players[0].emit('bingo:start');
  assert.ok(res.ok, res.error);
  await until(() => r.players.every((p) => p.state?.match?.phase === 'choose'), 6000, 'for the first turn');
  return r;
}
const caller = (players) => players.find((p) => p.id === p.state?.match?.callerId && p.state.match.phase === 'choose');
const free = (p) => ALL.filter((n) => !p.state.match.called.includes(n));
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
  assert.deepEqual(body.games.bingo.modes, [{ id: 'standard', name: 'Standard', size: 5, numbers: 25, letters: 'BINGO' }]);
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

  assert.ok((await b.emit('bingo:ready', { ready: true })).ok);
  await until(() => host.state.players.find((p) => p.userId === b.id).ready);
  assert.ok((await host.emit('bingo:kick', { userId: c.id })).ok);
  await until(() => c.kicked);
  assert.match((await c.emit('bingo:join', { code })).error, /removed you/);
  close([host, b, c, d]);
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

test('the winner page shows the winner’s sheet; the history keeps everything and stays private', async () => {
  const { players, code } = await started(3, { name: 'Lunch break' });
  await playOut(players);
  const { result, sheets, called } = players[0].state.match;
  for (const id of result.winnerIds) assert.deepEqual(sheets[id].grid, players.find((p) => p.id === id).state.match.mine.grid);
  await app.games.bingo.rooms.settled();

  for (const p of players) {
    const { body } = await api('/bingo/history', { token: p.token });
    assert.equal(body.matches.length, 1);
    const [m] = body.matches;
    assert.equal(m.room_code, code);
    assert.equal(m.player_count, 3);
    assert.equal(m.settings.config.name, 'Lunch break');
    assert.equal(m.my_score, players[0].state.match.progress[p.id]);
    assert.ok(m.ended_at);

    const { match } = (await api(`/bingo/history/${m.id}`, { token: p.token })).body;
    assert.deepEqual(match.settings.order, players.map((x) => x.id));
    assert.deepEqual(match.rounds.map((r) => [r.number, r.called]), called.map((n, i) => [i + 1, n]));
    assert.deepEqual(match.result.called, called);
    for (const x of match.players) {
      assert.equal(x.stats.letters, Math.min(5, x.score));
      assert.equal('grid' in x.stats, x.user_id === p.id || result.winnerIds.includes(x.user_id));
      assert.equal(match.rounds.reduce((sum, r) => sum + (r.gained[x.user_id] ?? 0), 0), x.score);
    }
    const stats = (await api('/stats', { token: p.token })).body.games;
    assert.equal(stats.bingo.played, 1);
    assert.equal(stats.bingo.wins, result.winnerIds.includes(p.id) ? 1 : 0);
    assert.equal(stats.wwe.played, 0);
    assert.equal(stats['raja-rani'].played, 0);
  }
  // Every player's sheet is stored, even if only some of it is shown.
  const stored = await app.store.sql.many('SELECT mp.stats FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE m.room_code = $1', [code]);
  assert.equal(stored.length, 3);
  for (const row of stored) assert.deepEqual([...row.stats.grid].sort((a, b) => a - b), ALL);
  const stranger = await account('stranger');
  const { id } = (await api('/bingo/history', { token: players[0].token })).body.matches[0];
  assert.equal((await api(`/bingo/history/${id}`, { token: stranger.token })).status, 404);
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
  assert.deepEqual(players[0].state.players.map((p) => p.ready), [true, false]);
  assert.ok((await players[0].emit('bingo:start')).ok);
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

test('dropping out and coming back: the same sheet with every mark, and the turns were played for them', async () => {
  const { players } = await started(3);
  const gone = players[1];
  const sheet = gone.state.match.mine.grid;
  gone.socket.close();
  await until(() => players[0].state.players.find((p) => p.userId === gone.id).online === false);
  const here = [players[0], players[2]];
  // Two rounds go by without them.
  while (players[0].state.match.round < 3) {
    const p = caller(here);
    if (p && p.state.match.called.length < 9) await p.emit('bingo:call', { number: free(p)[0], turn: p.state.match.turn });
    await new Promise((r) => setTimeout(r, 5));
  }
  const theirs = players[0].state.match.calls.filter((c) => c.callerId === gone.id);
  assert.ok(theirs.length >= 1);
  assert.ok(theirs.every((c) => c.cause === 'away'));
  await online(gone);
  await until(() => gone.state);
  assert.deepEqual(gone.state.match.mine.grid, sheet);
  assert.deepEqual(gone.state.match.mine.lines.length, fullLines(sheet, gone.state.match.called, 5).length);
  assert.deepEqual(gone.state.match.called, players[0].state.match.called.slice(0, gone.state.match.called.length));
  await playOut(players);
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
  await online(players[0]);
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
  assert.ok((await players[1].emit('bingo:start')).ok);
  close(players);
});

test('the host can stop it: most lines wins, and before the first number nothing is kept', async () => {
  const { players, code } = await started(2, { starter: 'first' });
  assert.ok((await players[0].emit('bingo:end')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby'));
  assert.ok((await players[0].emit('bingo:start')).ok);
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
  assert.equal((await api('/bingo/history', { token: players[0].token })).body.matches.length, 1, 'the match without a number is not in the history');
  close(players);
});

test('a new name shows up at the table, and a deleted account can’t block the start', async () => {
  const { players } = await room(3);
  const name = `new_${Math.random().toString(36).slice(2, 8)}`;
  assert.equal((await api('/me', { token: players[1].token, method: 'PUT', body: { username: name } })).status, 200);
  await until(() => players[0].state.players[1].username === name);
  await app.store.sql.query('DELETE FROM users WHERE id = $1', [players[2].id]);
  assert.match((await players[0].emit('bingo:start')).error, /that account was deleted/);
  assert.ok((await players[0].emit('bingo:start')).ok);
  await until(() => players[0].state.match);
  assert.deepEqual(Object.values(players[0].state.match.names), [players[0].username, name]);
  close(players);
});

test('trouble with the database never stops a match', async () => {
  const { players } = await started(2);
  const { matches } = app.games.bingo.rooms;
  const { saveRound, saveRoom } = matches;
  const { error } = console;
  console.error = () => {};
  matches.saveRound = async () => { throw new Error('the database is away'); };
  matches.saveRoom = matches.saveRound;
  try {
    await playOut(players);
    assert.equal(players[0].state.match.result.reason, 'bingo');
    await app.games.bingo.rooms.settled();
  } finally {
    Object.assign(matches, { saveRound, saveRoom });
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
      await until(() => players[0].state.match.called.length === i + 1 && players[0].state.match.phase === 'choose');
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
    [app, base] = [oldApp, oldBase];
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
