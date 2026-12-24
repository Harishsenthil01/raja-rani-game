// Ace in Cards end to end: a real server and real sockets. Rooms, whole matches with 2 to 8 players, private
// hands, cheating, timers, leaving, reconnecting, a server restart, history and statistics.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { DECK, playable, suitOf } from '../src/games/ace/deck.js';
import { penaltyFor } from '../src/games/ace/penalty.js';

delete process.env.DATABASE_URL;
const TIMING = { ace: { dealMs: 15, outMs: 3, cutMs: 3, resultMs: 25, graceMs: 0, awayTurnSeconds: 0.2, idleTurnSeconds: 0.05, goneTurnSeconds: 0.01, hostAwayMs: 150 } };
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
  socket.on('ace:state', (s) => { p.state = s; p.seen.push(s); });
  socket.on('ace:none', () => { p.state = null; p.none++; });
  socket.on('ace:kicked', (k) => { p.state = null; p.kicked = k; });
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return new Promise((r) => socket.on('connect', () => r(p)));
}
const player = async (name) => online(await account(name));
const until = async (fn, ms = 8000, what = '') => {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error(`timed out waiting ${what || fn.toString()}`);
    await new Promise((r) => setTimeout(r, 1));
  }
};
/** Players in a room, ready to start. The first one is the host. */
async function room(n, config = {}) {
  const players = await Promise.all(Array.from({ length: n }, (_, i) => player(`a${i}`)));
  const { ok, code, error } = await players[0].emit('ace:create', { config: { maxPlayers: Math.max(n, 2), ...config } });
  assert.ok(ok, error);
  for (const p of players.slice(1)) assert.ok((await p.emit('ace:join', { code })).ok);
  await until(() => players.every((p) => p.state?.players.length === n));
  return { players, code, r: app.games.ace.rooms.rooms.get(code) };
}
async function started(n, config) {
  const x = await room(n, config);
  const res = await x.players[0].emit('ace:start');
  assert.ok(res.ok, res.error);
  await until(() => x.players.every((p) => p.state?.match?.phase === 'play'), 8000, 'for the first turn');
  return x;
}
/** Whoever's turn it is, once their phone knows. */
const turnOf = (players) => players.find((p) => p.state?.match?.phase === 'play' && p.id === p.state.match.turnId);
const lead = (m) => (m.table.length ? suitOf(m.table[0].card) : null);
const allowed = (p) => playable(p.state.match.hand, lead(p.state.match));
const any = (list) => list[Math.floor(Math.random() * list.length)];
const close = (players) => players.forEach((p) => p.socket.close());
/** One card by whoever has the turn. */
async function one(players, pick = (p) => any(allowed(p))) {
  const p = turnOf(players);
  if (!p) return void await new Promise((r) => setTimeout(r, 1));
  const { turn } = p.state.match;
  const res = await p.emit('ace:play', { card: pick(p), turn });
  assert.ok(res.ok, res.error);
  await until(() => p.state?.status !== 'playing' || p.state.match.turn > turn || p.state.match.phase !== 'play');
}
async function playOut(players, pick) {
  while (players[0].state.status === 'playing') await one(players, pick);
  await until(() => players.every((p) => p.state.status === 'finished'));
}
/** The cards named anywhere in what somebody was sent. */
const cardsIn = (x) => new Set((JSON.stringify(x).match(/"(10|[2-9AKQJ])[SCDH]"/g) ?? []).map((c) => c.slice(1, -1)));
/** Set a round up so that it is about to end: `loser` leads and is left with a card. */
function nearlyOver({ match }, loser) {
  const others = match.seats.filter((id) => id !== loser && !match.out.some((o) => o.userId === id));
  const hands = { ...Object.fromEntries(match.seats.map((id) => [id, []])), [loser]: ['3H', '9C'], [others[0]]: ['2H'] };
  Object.assign(match, { phase: 'play', hands, table: [], waste: DECK.filter((c) => !Object.values(hands).flat().includes(c)), lap: 9, leaderId: loser, turnId: loser, turn: match.turn + 1, last: null, left: null, safe: others.slice(1) });
}

// ---------- rooms

test('the app is told about Ace in Cards, next to the other games', async () => {
  const { body } = await api('/meta');
  assert.equal(body.games.ace.name, 'Ace in Cards');
  assert.deepEqual([body.games.ace.minPlayers, body.games.ace.maxPlayers], [2, 8]);
  assert.deepEqual(body.games.ace.defaultConfig, { maxPlayers: 5, rounds: 4, turnSeconds: 20, limit: 'none', limitCards: 3, limitSet: 'pair', atLimit: 'out' });
  assert.ok(body.games.ace.rules.limitSet.every((x) => x.name && x.desc && Object.keys(x).length === 3));
  assert.equal(body.games.wwe.name, 'WWE Cards');
  assert.equal(body.games.bingo.name, 'Paper Bingo');
  assert.ok(body.defaultConfig.roles.length >= 5);
});

test('rooms: a code to join with, a limit of players, and only the host is in charge', async () => {
  const host = await player('host');
  const { code } = await host.emit('ace:create', { config: { maxPlayers: 3 } });
  assert.match(code, /^[A-Z2-9]{6}$/);
  await until(() => host.state);
  const [b, c, d] = await Promise.all(['b', 'c', 'd'].map(player));
  assert.match((await host.emit('ace:start')).error, /at least 2 players/);
  assert.match((await b.emit('ace:join', { code: 'XXXXXX' })).error, /No room with that code/);
  assert.ok((await b.emit('ace:join', { code: code.toLowerCase() })).ok);
  assert.ok((await c.emit('ace:join', { code })).ok);
  assert.match((await d.emit('ace:join', { code })).error, /full/);
  await until(() => host.state.players.length === 3);
  assert.equal(b.state.hostId, host.id);

  for (const [event, payload] of [['ace:start'], ['ace:config', { config: { maxPlayers: 5 } }], ['ace:kick', { userId: c.id }], ['ace:end'], ['ace:next', { turn: 1 }]]) assert.match((await b.emit(event, payload)).error, /Only the host/);
  assert.match((await host.emit('ace:config', { config: { maxPlayers: 2 } })).error, /3 players are already here/);
  assert.match((await host.emit('ace:config', { config: { rounds: 53 } })).error, /between 1 and 52/);
  assert.ok((await host.emit('ace:config', { config: { maxPlayers: 4, rounds: 12, limit: 'cards', limitCards: 2 } })).ok);
  await until(() => c.state.config.rounds === 12);
  assert.equal((await api(`/lobby/${code}`, { token: d.token })).body.game, 'ace');
  assert.ok((await host.emit('ace:kick', { userId: c.id })).ok);
  await until(() => c.kicked);
  assert.match((await c.emit('ace:join', { code })).error, /removed you/);
  close([host, b, c, d]);
});

// ---------- whole matches

for (const n of [2, 3, 4, 5, 8]) {
  test(`a whole match with ${n} players: hands stay private, and everyone sees the same game`, async () => {
    const { players, code } = await started(n, { rounds: 2 });
    const late = await player('late');
    assert.match((await late.emit('ace:join', { code })).error, /already started/);
    await playOut(players);
    const { match } = players[0].state;
    const { result, log, penalties } = match;
    assert.equal(result.reason, 'rounds');
    assert.equal(result.rounds, 2);
    assert.deepEqual(log.map((x) => x.round), [1, 2]);
    for (const x of log) assert.deepEqual(penalties[x.loserId].filter((r) => r === x.round), [x.round], 'one penalty card a round, for its loser');
    assert.equal(Object.values(penalties).flat().length, 2);

    // Everybody was sent the same thing at every step, apart from their own cards.
    const shared = (s) => { const { hand, ...rest } = s.match; return JSON.stringify([s.status, rest]); };
    const story = (p) => [...new Set(p.seen.filter((s) => s.match).map(shared))];
    for (const p of players.slice(1)) assert.deepEqual(story(p), story(players[0]));

    for (const p of players) {
      for (const s of p.seen.filter((x) => x.match)) {
        const { hand, table, counts, log: past, waste, phase } = s.match;
        // Nothing but your own cards, the ones on the table, and what losers of finished rounds showed.
        const known = new Set([...hand, ...table.map((x) => x.card), ...past.flatMap((x) => x.left)]);
        assert.deepEqual([...cardsIn(s)].filter((c) => !known.has(c)), [], 'a card nobody has shown');
        assert.equal(counts[p.id], hand.length);
        if (phase !== 'done') assert.equal(Object.values(counts).reduce((a, b) => a + b, 0) + table.length + waste, 52);
      }
    }
    close([...players, late]);
  });
}

test('cheating: out of turn, twice, not following suit, or cards you don’t have', async () => {
  const { players, r } = await started(3);
  const p = turnOf(players);
  const other = players.find((x) => x !== p);
  const { turn, hand } = p.state.match;
  assert.match((await other.emit('ace:play', { card: other.state.match.hand[0], turn })).error, /not your turn/);
  const foreign = r.match.hands[other.id][0];
  for (const card of [foreign, 'AS', 'XX', '', null, 7, [hand[0]], { $gt: '' }]) assert.match((await p.emit('ace:play', { card, turn })).error, /don’t have that card/);
  assert.match((await p.emit('ace:play', undefined)).error, /already over|don’t have that card/);
  const spades = hand.filter((c) => suitOf(c) === 'S');
  const rest = hand.filter((c) => suitOf(c) !== 'S');
  if (spades.length && rest.length) assert.match((await p.emit('ace:play', { card: rest[0], turn })).error, /still have a spade/);

  // Two different cards at the same moment: the first one counts, and it can't be changed.
  const [c1, c2] = playable(hand, 'S');
  const [one1, two] = await Promise.all([p.emit('ace:play', { card: c1, turn }), p.emit('ace:play', { card: c2 ?? c1, turn })]);
  assert.equal(one1.ok, true);
  assert.equal(two.ok, false);
  assert.equal(r.match.table.filter((x) => x.userId === p.id).length, 1);

  // Nothing a player sends can touch the cards, the rounds or the penalties.
  const before = JSON.stringify([r.match.hands, r.match.round, r.match.penalties]);
  for (const event of ['ace:shuffle', 'ace:deal', 'ace:hand', 'ace:penalty', 'ace:round']) players[0].socket.emit(event, { hand: ['AS'], round: 9 });
  assert.match((await players[0].emit('ace:next', { turn: r.match.turn })).error, /already started/);
  assert.match((await players[0].emit('ace:start')).error, /already running/);
  assert.match((await players[0].emit('ace:config', { config: {} })).error, /between matches/);
  assert.equal(JSON.stringify([r.match.hands, r.match.round, r.match.penalties]), before);
  const outsider = await player('outsider');
  assert.match((await outsider.emit('ace:play', { card: 'AS', turn: 2 })).error, /not in a room/);
  close([...players, outsider]);
});

test('the result of a round: the host can go on at once, but only one round further', async () => {
  const { rooms } = app.games.ace;
  rooms.timing.resultMs = 5000;
  try {
    const { players, r } = await started(3, { rounds: 3 });
    nearlyOver(r, players[1].id);
    rooms.arm(r);
    rooms.broadcast(r);
    await until(() => players.every((p) => p.state.match.lap === 9));
    while (players[0].state.match.phase !== 'result') await one(players, (p) => allowed(p)[0]);
    await until(() => players.every((p) => p.state.match.phase === 'result'));
    const { match } = players[2].state;
    assert.equal(match.log[0].loserId, players[1].id);
    assert.deepEqual(match.log[0].left, ['9C']);
    assert.deepEqual(match.penalties[players[1].id], [1]);
    assert.ok(match.deadline > Date.now() + 3000, 'it goes on by itself, but not yet');
    const { turn } = match;
    assert.match((await players[1].emit('ace:next', { turn })).error, /Only the host/);
    const [a, b] = await Promise.all([players[0].emit('ace:next', { turn }), players[0].emit('ace:next', { turn })]);
    assert.deepEqual([a.ok, b.ok], [true, false], 'a double tap');
    await until(() => players.every((p) => p.state.match.phase === 'play'));
    assert.equal(players[0].state.match.round, 2);
    close(players);
  } finally {
    rooms.timing.resultMs = TIMING.ace.resultMs;
  }
});

test('elimination: only when the host has set a limit. Whoever is out watches the rest', async () => {
  const { players, r } = await started(3, { rounds: 52, limit: 'cards', limitCards: 1, atLimit: 'out' });
  const [a, b, c] = players;
  nearlyOver(r, b.id);
  app.games.ace.rooms.broadcast(r);
  await until(() => players.every((p) => p.state.match.lap === 9));
  while (r.match.round === 1) await one(players, (p) => allowed(p)[0]);
  await until(() => players.every((p) => p.state.match.round === 2 && p.state.match.phase === 'play'));
  assert.deepEqual(b.state.match.out, [{ userId: b.id, round: 1, why: 'limit' }]);
  assert.deepEqual(b.state.match.hand, []);
  assert.equal(b.state.match.counts[a.id] + b.state.match.counts[c.id] + b.state.match.table.length + b.state.match.waste, 52);
  await playOut(players);
  assert.equal(a.state.match.result.reason, 'last_player');
  assert.equal(a.state.match.result.standings.at(-1).userId, b.id);
  assert.equal(a.state.match.result.winnerIds.length, 1);
  close(players);
});

test('history and statistics', async () => {
  const { players, code } = await started(3, { rounds: 2 });
  await playOut(players);
  const { result, log, penalties } = players[0].state.match;
  await app.games.ace.rooms.settled();
  for (const p of players) {
    const { body } = await api('/ace/history', { token: p.token });
    assert.equal(body.matches.length, 1);
    const [m] = body.matches;
    assert.equal(m.room_code, code);
    assert.equal(m.player_count, 3);
    assert.equal(m.my_score, penalties[p.id].length);
    assert.equal(m.my_rank, result.standings.find((x) => x.userId === p.id).rank);
    const { match } = (await api(`/ace/history/${m.id}`, { token: p.token })).body;
    assert.deepEqual(match.settings.order, players.map((x) => x.id));
    assert.deepEqual(match.rounds.map((x) => [x.number, x.penalty, x.loserId, x.winnerId]), log.map((x) => [x.round, penaltyFor(x.round), x.loserId, x.winnerId]));
    for (const x of match.players) assert.deepEqual(x.stats.penalties, penalties[x.user_id]);

    const games = (await api('/stats', { token: p.token })).body.games;
    assert.equal(games.ace.played, 1);
    assert.equal(games.ace.wins, result.winnerIds.includes(p.id) ? 1 : 0);
    assert.equal(games.ace.details.find((d) => d.label === 'Penalty cards').value, penalties[p.id].length);
    assert.equal(games.bingo.played, 0);
    const { stats } = (await api('/ace/stats', { token: p.token })).body;
    assert.equal(stats.rounds, 2);
    assert.equal(stats.roundsLost, penalties[p.id].length);
    assert.deepEqual(stats.collected, Object.fromEntries(penalties[p.id].map((x) => [penaltyFor(x), 1])));
    assert.equal(stats.clean, penalties[p.id].length ? 0 : 1);
    assert.ok(stats.most >= 17);
  }
  const stranger = await account('stranger');
  const { id } = (await api('/ace/history', { token: players[0].token })).body.matches[0];
  assert.equal((await api(`/ace/history/${id}`, { token: stranger.token })).status, 404);
  assert.equal((await api('/ace/stats')).status, 401);
  assert.deepEqual((await api('/ace/stats', { token: stranger.token })).body.stats.collected, {});
  close(players);
});

test('play again: the same players, new cards, no penalty cards', async () => {
  const { players } = await started(2, { rounds: 1 });
  const first = players.map((p) => p.seen.find((s) => s.match).match.hand);
  await playOut(players);
  assert.match((await players[1].emit('ace:again')).error, /Only the host/);
  assert.ok((await players[0].emit('ace:again')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby' && !p.state.match));
  assert.ok((await players[0].emit('ace:start')).ok);
  await until(() => players.every((p) => p.state.match?.phase === 'deal' || p.state.match?.phase === 'play'));
  players.forEach((p, i) => assert.notDeepEqual(p.state.match.hand, first[i]));
  assert.deepEqual(Object.values(players[0].state.match.penalties), [[], []]);
  close(players);
});

// ---------- time, leaving and coming back

test('out of time: a card that may be played is played for them, and soon the game waits only briefly', async () => {
  const { players, r } = await started(2);
  const { rooms } = app.games.ace;
  const p = turnOf(players);
  const other = players.find((x) => x !== p);
  const { hand } = p.state.match;
  assert.ok(p.state.match.deadline - p.state.match.opened === 20000);
  r.clock.opened = Date.now() - 20_001; // the turn has just run out
  rooms.arm(r);
  await until(() => p.state.match.hand.length === hand.length - 1);
  const played = hand.find((c) => !p.state.match.hand.includes(c));
  assert.ok(playable(hand, 'S').includes(played), 'following suit');
  assert.equal(r.match.idle[p.id], 1);
  r.match.idle[p.id] = 2;
  await until(() => {
    const q = turnOf(players);
    if (q === other && !q.busy) { q.busy = true; q.emit('ace:play', { card: allowed(q)[0], turn: q.state.match.turn }).then(() => { q.busy = false; }); }
    return r.match.idle[p.id] >= 3;
  });
  assert.ok(other.state.match.idle.includes(p.id));
  close(players);
});

test('dropping out and coming back: your cards are still yours, and your turns were played', async () => {
  const { players, r } = await started(3, { rounds: 1 });
  const gone = players[1];
  gone.socket.close();
  await until(() => players[0].state.players.find((p) => p.userId === gone.id).online === false);
  const here = [players[0], players[2]];
  while (r.match.lap < 6 && r.match.phase !== 'result') await one(here);
  assert.ok(r.match.idle[gone.id] >= 1);
  await online(gone);
  await until(() => gone.state?.match);
  assert.equal(r.match.idle[gone.id], 0, 'full time again');
  assert.deepEqual(gone.state.match.hand, r.match.hands[gone.id]);
  assert.equal(gone.state.match.round, 1);
  await playOut(players);
  close(players);
});

test('with nobody there the match waits, and goes on when someone is back', async () => {
  const { players, r } = await started(2);
  const { turn } = r.match;
  close(players);
  await until(() => !app.games.ace.rooms.anyoneOnline(r));
  await new Promise((res) => setTimeout(res, 350)); // longer than an offline player's turn
  assert.equal(r.match.turn, turn);
  assert.equal(r.match.deadline, null);
  await online(players[0]);
  await until(() => players[0].state?.match.deadline);
  assert.ok(players[0].state.match.deadline > Date.now());
  close(players);
});

test('leaving: the others play on, and the last one left wins', async () => {
  const { players, r } = await started(4, { rounds: 3 });
  const [a, b, c, d] = players;
  assert.ok((await a.emit('ace:leave')).ok);
  await until(() => a.none && b.state.match.event?.userId === a.id);
  assert.equal(b.state.hostId, b.id);
  assert.equal(r.match.hands[a.id].length, 0);
  for (let i = 0; i < 6; i++) await one([b, c, d]);
  assert.ok((await c.emit('ace:leave')).ok);
  assert.ok((await d.emit('ace:leave')).ok);
  await until(() => b.state.status === 'finished');
  assert.equal(b.state.match.result.reason, 'last_player');
  assert.equal(b.state.match.result.winnerId, b.id);
  close(players);
});

test('if the host disappears, someone who is there takes over', async () => {
  const { players } = await room(3);
  players[0].socket.close();
  await until(() => players[1].state.hostId === players[1].id);
  assert.ok((await players[1].emit('ace:start')).ok);
  close(players);
});

test('the host can stop it: finished rounds count, and before the first one nothing is kept', async () => {
  const { players, r } = await started(3, { rounds: 5 });
  assert.ok((await players[0].emit('ace:end')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby'));
  assert.ok((await players[0].emit('ace:start')).ok);
  await until(() => players.every((p) => p.state.match?.phase === 'play'));
  nearlyOver(r, players[2].id);
  app.games.ace.rooms.broadcast(r);
  await until(() => players.every((p) => p.state.match.lap === 9));
  while (r.match.round === 1) await one(players, (p) => allowed(p)[0]);
  assert.ok((await players[0].emit('ace:end')).ok);
  await until(() => players.every((p) => p.state.status === 'finished'));
  const { result } = players[0].state.match;
  assert.equal(result.reason, 'host');
  assert.equal(result.rounds, 1);
  assert.equal(result.standings.at(-1).userId, players[2].id);
  await app.games.ace.rooms.settled();
  assert.equal((await api('/ace/history', { token: players[0].token })).body.matches.length, 1, 'the match without a finished round is not in the history');
  close(players);
});

test('a new name shows up at the table, and a deleted account can’t block the start', async () => {
  const { players } = await room(3);
  const name = `new_${Math.random().toString(36).slice(2, 8)}`;
  assert.equal((await api('/me', { token: players[1].token, method: 'PUT', body: { username: name } })).status, 200);
  await until(() => players[0].state.players[1].username === name);
  await app.store.sql.query('DELETE FROM users WHERE id = $1', [players[2].id]);
  assert.match((await players[0].emit('ace:start')).error, /that account was deleted/);
  assert.ok((await players[0].emit('ace:start')).ok);
  await until(() => players[0].state.match);
  assert.deepEqual(Object.values(players[0].state.match.names), [players[0].username, name]);
  close(players);
});

test('trouble with the database never stops a match', async () => {
  const { players } = await started(2, { rounds: 1 });
  const { matches } = app.games.ace.rooms;
  const { saveRound, saveRoom } = matches;
  const { error } = console;
  console.error = () => {};
  matches.saveRound = async () => { throw new Error('the database is away'); };
  matches.saveRoom = matches.saveRound;
  try {
    await playOut(players);
    assert.equal(players[0].state.match.result.reason, 'rounds');
    await app.games.ace.rooms.settled();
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
    for (const line of ['', 'wwe:', 'bingo:', 'ace:']) p.socket.on(`${line}voice:signal`, (x) => p.heard.push([line, x]));
  }
  assert.ok((await a.emit('ace:voice:signal', { to: b.id, data: { hello: 1 } })).ok);
  await until(() => b.heard.length === 1);
  assert.equal(b.heard[0][0], 'ace:');
  assert.equal(c.heard.length, 0);
  assert.equal((await a.emit('voice:signal', { to: b.id, data: { hello: 1 } })).ok, false, 'not in a Raja Rani room');
  assert.equal((await a.emit('bingo:voice:signal', { to: b.id, data: { hello: 1 } })).ok, false, 'not in a Paper Bingo room');
  close([a, b, c]);
});

test('a match in progress survives a server restart, with every hand', async (t) => {
  if (process.env.TEST_DATABASE_URL) return t.skip('uses its own database folder');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ace-restart-'));
  const [oldApp, oldBase] = [app, base];
  try {
    app = await createApp({ dataDir, timing: TIMING, clientDir: '/nonexistent' });
    base = await listen(app);
    const { players, code, r } = await started(3, { rounds: 1 });
    while (r.match.lap < 4) await one(players);
    await until(() => turnOf(players));
    const was = structuredClone(r.match);
    close(players);
    await new Promise((x) => setTimeout(x, 260)); // the room is saved shortly after a change
    await app.games.ace.rooms.settled();
    await app.close();

    app = await createApp({ dataDir, timing: TIMING, clientDir: '/nonexistent' });
    base = await listen(app);
    const { match } = app.games.ace.rooms.rooms.get(code);
    const total = (m) => Object.values(m.hands).flat().length + m.table.length + m.waste.length;
    assert.equal(total(match), 52);
    assert.equal(match.lap >= was.lap, true);
    await Promise.all(players.map(online));
    await until(() => players.every((p) => p.state?.match));
    for (const p of players) assert.equal(p.state.code, code);
    await playOut(players);
    close(players);
    await new Promise((x) => setTimeout(x, 260));
    await app.close();
  } finally {
    [app, base] = [oldApp, oldBase];
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
