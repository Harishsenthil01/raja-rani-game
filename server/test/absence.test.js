// Players who lose the connection, minimise the app or walk away, the same in all four games: the match waits a
// while, nobody ever plays for them, and whoever doesn't come back is out for good.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';

delete process.env.DATABASE_URL;
const BACK = 350; // ms to come back: a minute in the real world
const wait = { backMs: BACK, lobbyBackMs: 900, hostAwayMs: 120, graceMs: 0 };
const TIMING = { revealMs: 15, ...wait, wwe: { dealMs: 10, revealMs: 10, cardMs: 0, ...wait }, cricket: { dealMs: 10, revealMs: 10, cardMs: 0, ...wait }, bingo: { startMs: 10, callMs: 4, lineMs: 1, winMs: 2, ...wait }, ace: { dealMs: 10, outMs: 2, cutMs: 2, resultMs: 20, ...wait } };
let app;
let base;
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => { app.server.listen(0, r); });
  base = `http://127.0.0.1:${app.server.address().port}`;
});
const sockets = [];
after(() => {
  for (const s of sockets) s.close();
  return app.close();
});

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function until(fn, what, ms = 6000) {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error(`waited too long for ${what}`);
    await sleep(3);
  }
}

// What differs between the games: the names of the events, whose turn it is, and how that player moves.
const GAMES = {
  'raja-rani': {
    min: 3, n: 'room', start: 'game:start', manager: () => app.rooms, config: { rounds: 5, turnSeconds: 30 },
    turn: (room) => (room.status === 'playing' && room.round?.phase === 'seeking' ? room.round.seekerId : null),
    // Always the wrong one while there is one, so that a round lasts.
    move: ({ round }, room) => ['game:guess', { accusedId: round.candidates.find((id) => room.round.hands[id] !== round.targetRole) ?? round.candidates[0], turn: round.turn }],
    deadline: (s) => s.round.turnDeadline, hands: (room) => JSON.stringify(room.round.hands), moves: (room) => room.round.turn, moved: (room) => room.round.log.filter((e) => e.seekerId && !['deal', 'start'].includes(e.kind)).length,
  },
  wwe: {
    min: 2, manager: () => app.games.wwe.rooms, config: { turnSeconds: 30, maxRounds: 100, nextTurn: 'rotate' }, // or somebody without luck may never have a turn
    turn: (room) => (room.match?.phase === 'choose' ? room.match.callerId : null), move: ({ match }) => ['wwe:pick', { stat: match.callable[0], turn: match.turn }],
    hands: (room) => JSON.stringify(room.match.decks), moved: (room) => room.match.turn,
  },
  bingo: {
    min: 2, manager: () => app.games.bingo.rooms, config: { turnSeconds: 30, mode: 'eight' },
    turn: (room) => (room.match?.phase === 'choose' ? room.match.callerId : null), move: ({ match }) => ['bingo:call', { number: match.mine.grid.find((n) => !match.called.includes(n)), turn: match.turn }],
    hands: (room) => JSON.stringify(room.match.grids), moved: (room) => room.match.called.length,
  },
  ace: {
    min: 2, manager: () => app.games.ace.rooms, config: { turnSeconds: 30, rounds: 5 },
    turn: (room) => (room.match?.phase === 'play' ? room.match.turnId : null),
    move: ({ match }) => { const suit = match.table[0]?.card.slice(-1); return ['ace:play', { card: match.hand.find((c) => c.endsWith(suit)) ?? match.hand.find((c) => !match.pile.includes(c)) ?? match.pile.at(-1), turn: match.turn }]; },
    hands: (room) => JSON.stringify(room.match.hands), moved: (room) => room.match.turn,
  },
};
GAMES.cricket = {
  ...GAMES.wwe, manager: () => app.games.cricket.rooms, config: { turnSeconds: 30, maxRounds: 100, nextTurn: 'rotate', setId: 2 },
  move: ({ match }) => ['cricket:pick', { stat: match.callable[0], turn: match.turn }],
};
for (const [id, g] of Object.entries(GAMES)) Object.assign(g, { id, n: g.n ?? id, start: g.start ?? `${id}:start`, deadline: g.deadline ?? ((s) => s.match.deadline) });

let serial = 0;
async function online(g, p) {
  const s = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  sockets.push(s);
  Object.assign(p, { s, state: null, removed: null, none: false });
  s.on(`${g.n}:state`, (x) => { p.state = x; });
  s.on(`${g.n}:none`, () => { p.none = true; p.state = null; });
  s.on(`${g.n}:removed`, (x) => { p.removed = x; });
  p.ask = (event, payload = {}) => new Promise((r) => { s.emit(event, payload, r); });
  await new Promise((r, no) => { s.on('connect', r); s.on('connect_error', no); });
  return p;
}
async function person(g) {
  const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.3.${++serial % 250}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ username: `a${serial}_${Math.random().toString(36).slice(2, 8)}`, password: 'secret123' }) }).then((r) => r.json());
  return online(g, { id: res.user.id, name: res.user.username, token: res.token });
}
async function lobby(g, n) {
  const people = [];
  for (let i = 0; i < n; i++) people.push(await person(g));
  const made = await people[0].ask(`${g.n}:create`, { config: { ...g.config, maxPlayers: 5 } });
  assert.ok(made.ok, made.error);
  for (const p of people.slice(1)) assert.ok((await p.ask(`${g.n}:join`, { code: made.code })).ok);
  return { people, code: made.code, room: g.manager().rooms.get(made.code) };
}
async function begin(g, n) {
  const t = await lobby(g, n);
  if (g.id === 'bingo') for (const p of t.people) for (const [e, x] of [['sheet', { way: 'random' }], ['ready', { ready: true }]]) assert.ok((await p.ask(`bingo:${e}`, x)).ok);
  const go = await t.people[0].ask(g.start);
  assert.ok(go.ok, go.error);
  await until(() => g.turn(t.room) !== null, 'the first turn');
  t.now = () => t.people.find((p) => p.id === g.turn(t.room));
  t.view = (p, id) => p.state.players.find((x) => x.userId === id);
  return t;
}
const move = async (g, t, p) => {
  await until(() => p.state && g.turn(t.room) === p.id && (p.state.match ?? p.state.round)?.turn === (t.room.match ?? t.room.round).turn, 'the phone to know about the turn');
  let r = await p.ask(...g.move(p.state, t.room));
  if (/cannot pick/.test(r.error)) { // whoever they tapped had just been taken out
    await sleep(30);
    r = await p.ask(...g.move(p.state, t.room));
  }
  assert.ok(r.ok, r.error);
};
/** Everybody who is there plays on until it is this player's turn. */
async function playUntil(g, t, done) {
  for (let i = 0; i < 400 && !done(); i++) {
    if (t.room.status === 'round_end') await t.people.find((p) => p.id === t.room.hostId)?.ask('game:next');
    const p = t.now();
    if (p?.s.connected) await move(g, t, p);
    else await sleep(4);
  }
  assert.ok(done(), 'it never came to that');
}
const close = (t) => t.people.forEach((p) => p.s.close());

for (const g of Object.values(GAMES)) {
  const size = g.min + 1;

  test(`${g.id}: the app is minimised and opened again: the turn waits, and goes on where it was`, async () => {
    const t = await begin(g, size);
    const p = t.now();
    const other = t.people.find((x) => x !== p);
    const [cards, moved] = [g.hands(t.room), g.moved(t.room)];
    await p.ask('presence', { at: null });
    await until(() => t.view(other, p.id).missing, 'the others to see it');
    assert.equal(t.view(other, p.id).missing.why, 'away');
    assert.ok(t.view(other, p.id).missing.until - other.state.serverNow <= BACK);
    if (g.id !== 'raja-rani' || !other.state.round.secret) assert.equal(g.deadline(other.state), null, 'the clock stands still');
    await sleep(BACK * 0.5);
    assert.deepEqual([g.hands(t.room), g.moved(t.room)], [cards, moved], 'nobody plays for them');
    await p.ask('presence', { at: g.id });
    await until(() => !t.view(other, p.id).missing && g.deadline(p.state), 'the match to go on');
    assert.equal(g.turn(t.room), p.id);
    assert.ok(g.deadline(p.state) - Date.now() > 9000, 'with time enough to see where they are');
    await sleep(BACK * 0.8); // the first absence is really over
    assert.ok(t.room.players.some((x) => x.userId === p.id));
    await move(g, t, p);
    close(t);
  });

  test(`${g.id}: another page of the app counts as away too, and other games don't mind`, async () => {
    const t = await begin(g, size);
    const [p, other] = t.people;
    await p.ask('presence', { at: g.id === 'wwe' ? 'bingo' : 'wwe' });
    await until(() => t.view(other, p.id).missing?.why === 'away', 'away');
    await p.ask('presence', { at: g.id });
    await until(() => !t.view(other, p.id).missing, 'back');
    close(t);
  });

  test(`${g.id}: the network drops and comes back: same cards, same seat, same turn`, async () => {
    const t = await begin(g, size);
    const p = t.now();
    const other = t.people.find((x) => x !== p);
    const cards = g.hands(t.room);
    p.s.close();
    await until(() => t.view(other, p.id).missing?.why === 'offline', 'reconnecting');
    await sleep(BACK * 0.4);
    await online(g, p);
    await until(() => p.state && !t.view(other, p.id).missing, 'the match to be back on the phone');
    assert.equal(g.hands(t.room), cards);
    assert.equal(g.turn(t.room), p.id);
    assert.equal(p.removed, null);
    await move(g, t, p);
    close(t);
  });

  test(`${g.id}: a guest closes the app for good: out after the wait, nothing was played for them, the others go on`, async () => {
    const t = await begin(g, g.min + 2);
    const gone = t.people[1];
    await playUntil(g, t, () => g.turn(t.room) === gone.id);
    const moved = g.moved(t.room);
    gone.s.close();
    await until(() => t.view(t.people[0], gone.id)?.missing, 'missing');
    await sleep(BACK * 0.5);
    assert.equal(g.moved(t.room), moved);
    await until(() => !t.room.players.some((x) => x.userId === gone.id), 'them to be taken out');
    await until(() => t.people[0].state.players.length === g.min + 1, 'the others to be told');
    assert.deepEqual([t.people[0].state.news.kind, t.people[0].state.news.why, t.people[0].state.news.username], ['out', 'away', gone.name]);
    assert.ok(['playing', 'round_end'].includes(t.room.status));
    const from = g.moved(t.room);
    const round = t.room.round;
    await playUntil(g, t, () => g.moved(t.room) >= from + 2 || t.room.round !== round || t.room.status === 'finished');
    assert.notEqual(g.turn(t.room), gone.id);

    // They come back later: told what happened, and not let in again while this match is on.
    await online(g, gone);
    await until(() => gone.removed, 'the message');
    assert.equal(gone.removed.playing, true);
    await until(() => gone.none, 'the phone to know that it is in no room');
    if (['playing', 'round_end'].includes(t.room.status)) assert.match((await gone.ask(`${g.n}:join`, { code: t.code })).error, /away for too long/);
    close(t);
  });

  test(`${g.id}: whoever opened the room follows the same rules, and somebody else is host then`, async () => {
    const t = await begin(g, g.min + 2);
    const [host, second] = t.people;
    host.s.close();
    await until(() => !t.room.players.some((x) => x.userId === host.id), 'the host to be taken out');
    await until(() => second.state.hostId === second.id, 'a new host');
    assert.ok(['playing', 'round_end'].includes(t.room.status));
    const from = g.moved(t.room);
    const round = t.room.round;
    await playUntil(g, t, () => g.moved(t.room) > from || t.room.round !== round);
    close(t);
  });

  test(`${g.id}: too few players are left: the match ends and says so, and nobody is stuck`, async () => {
    const t = await begin(g, g.min);
    const [stays, goes] = t.people;
    goes.s.close();
    await until(() => stays.state.status !== 'playing', 'the end');
    if (g.id === 'raja-rani') {
      assert.equal(stays.state.status, 'lobby', 'no round was finished, so there is no result');
      assert.deepEqual([stays.state.news.kind, stays.state.news.need], ['too_few', 3]);
      assert.match((await stays.ask(g.start)).error, /at least 3 players/);
    } else {
      assert.equal(stays.state.status, 'finished');
      assert.equal(stays.state.match.result.reason, 'last_player');
      assert.ok((await stays.ask(`${g.n}:again`)).ok);
    }
    for (const p of t.people) if (p !== goes) assert.ok((await p.ask(`${g.n}:leave`)).ok);
    assert.ok(!g.manager().rooms.has(t.code));
    close(t);
  });

  test(`${g.id}: several drop out in the same moment`, async () => {
    const t = await begin(g, 5);
    const gone = [t.people[0], t.people[2]];
    for (const p of gone) p.s.close();
    await until(() => t.room.players.length === 3, 'both to be taken out');
    const at = g.moved(t.room);
    const round = t.room.round;
    await playUntil(g, t, () => g.moved(t.room) > at || t.room.round !== round);
    assert.deepEqual(t.room.outed.length, 2);
    // Everybody else goes too: the room closes by itself.
    for (const p of t.people) p.s.close();
    await until(() => !g.manager().rooms.has(t.code), 'the room to close');
  });

  test(`${g.id}: in the waiting room there is more time, and then the seat is free again`, async () => {
    const t = await lobby(g, 3);
    const p = t.people[1];
    await p.ask('presence', { at: null });
    await until(() => t.people[0].state.players.find((x) => x.userId === p.id).missing, 'away');
    await sleep(BACK * 1.4);
    assert.equal(t.room.players.length, 3, 'longer than a match would wait');
    await until(() => t.room.players.length === 2, 'the seat to be free');
    await until(() => p.removed, 'the message');
    assert.equal(p.removed.playing, false);
    await p.ask('presence', { at: g.id });
    assert.ok((await p.ask(`${g.n}:join`, { code: t.code })).ok, 'and they can come back');
    close(t);
  });
}

test('an older app doesn’t say what is in front: it counts as there while it is connected', async () => {
  const g = GAMES.bingo;
  const t = await begin(g, 2);
  await sleep(BACK * 1.5);
  assert.equal(t.room.players.length, 2);
  assert.ok(t.people[0].state.players.every((p) => !p.missing));
  close(t);
});

test('with two phones it is enough if the game is open on one of them', async () => {
  const g = GAMES.wwe;
  const t = await begin(g, 2);
  const [p, other] = t.people;
  const second = await online(g, { ...p });
  await second.ask('presence', { at: null });
  await sleep(40);
  assert.equal(t.view(other, p.id).missing, null, 'the first phone is still at the table');
  await p.ask('presence', { at: null });
  await until(() => t.view(other, p.id).missing?.why === 'away', 'both are away');
  p.s.close();
  await second.ask('presence', { at: 'wwe' });
  await until(() => !t.view(other, p.id).missing, 'back on the second one');
  second.s.close();
  close(t);
});

test('after a restart everybody has the full time to come back', async () => {
  const { Absence } = await import('../src/platform/absence.js');
  const room = { players: [1, 2], missing: { 1: { why: 'offline', since: 5, playing: true } } };
  const timers = [];
  const a = new Absence({ isOnline: () => false, inPlay: () => true, seated: (r) => r.players, setTimer: (r, name, ms) => timers.push(ms), clearTimer() {}, outOfTime: () => assert.fail('nobody is out yet') }, { backMs: 60_000 });
  a.reset(room);
  a.plan(room);
  assert.ok(timers.at(-1) > 59_000);
  assert.deepEqual(Object.keys(room.missing), ['1', '2']);
  await a.expire(room);
});
