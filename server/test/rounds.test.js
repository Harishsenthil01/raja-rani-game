// Round testing: whole matches of every game, with every number of players, by accounts that behave like
// real people. They tap twice, tap when it isn't their turn, let the clock run out, lose their connection,
// open the room on a second phone, and walk away in the middle. While they do, every single view the
// server sends anybody is compared with what is really on the table: nothing hidden gets out, no card is
// lost or doubled, and the sums are right. In the end everyone sees the same result and finds it in
// what is added up for them.
//
// A longer run, for example 40 matches of each game:  ROUNDS=40 node --test server/test/rounds.test.js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { defaultConfig } from '../src/game/config.js';
import { DECK, playable, suitOf } from '../src/games/ace/deck.js';
import { MODES } from '../src/games/bingo/config.js';
import { fullLines } from '../src/games/bingo/grid.js';

delete process.env.DATABASE_URL;
const EXTRA = Number(process.env.ROUNDS ?? 0); // more matches of each game, with random tables
const quick = { graceMs: 0, hostAwayMs: 120, backMs: 1500 };
const TIMING = {
  revealMs: 10, hostAwayMs: 120, backMs: 1500,
  wwe: { dealMs: 8, revealMs: 2, cardMs: 0, ...quick },
  cricket: { dealMs: 8, revealMs: 2, cardMs: 0, ...quick },
  bingo: { startMs: 8, callMs: 2, lineMs: 1, winMs: 1, ...quick },
  ace: { dealMs: 8, outMs: 1, cutMs: 1, resultMs: 30, ...quick },
};
const TURN = 0.2; // seconds: a host can't choose less than 10, but a test can

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;
const add = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b, what) => assert.equal(JSON.stringify(a), JSON.stringify(b), what);

let app, base;
const faults = []; // what a view got wrong, or a player ran into
const note = (what) => { if (faults.length < 20) faults.push(what); };
const loud = console.error;

// ---------- what every view has to be like

const cardsIn = (x) => new Set((JSON.stringify(x).match(/"(10|[2-9AKQJ])[SCDH]"/g) ?? []).map((c) => c.slice(1, -1)));
const VIEWS = {
  raja(room, me, view) {
    if (view.game) for (const [id, total] of Object.entries(view.game.totals)) assert.equal(total, view.game.history.reduce((n, h) => n + (h.results.find((r) => r.userId === Number(id))?.earned ?? 0), 0), 'a total is not the sum of its rounds');
    const { round } = room;
    if (!view.round) return;
    same([...Object.values(round.hands), ...round.gone].sort(), round.deck.map((_, i) => i), 'a role twice, or missing');
    assert.equal(view.round.myRole, round.hands[me] ?? null, 'not their own role');
    if (round.phase === 'done') return;
    for (const [id, role] of Object.entries(view.round.revealed)) assert.ok(role <= round.step && round.hands[id] === role, 'a hidden role was shown');
    assert.ok(!view.round.candidates.length || round.seekerId === me, 'somebody else was told who can be picked');
  },
  wwe({ match }, me, { match: view }) {
    if (!match) return;
    assert.equal(add(view.counts) + view.pot, view.total, 'cards were lost or doubled');
    assert.equal(new Set([...Object.values(match.decks).flat(), ...match.pot]).size, match.total, 'one card in two places');
    if (view.phase === 'choose' && !match.config.openCards) assert.ok(Object.keys(view.cards).every((id) => Number(id) === me), 'somebody else’s card was sent before the call');
    if (view.phase === 'choose') assert.ok(match.decks[view.callerId].length, 'whoever has the turn has no card');
  },
  bingo({ match }, me, { match: view }) {
    if (!match) return;
    assert.equal(new Set(view.called).size, view.called.length, 'a number was called twice');
    same([...view.mine.grid].sort((a, b) => a - b), Array.from({ length: view.mode.numbers }, (_, i) => i + 1), 'a sheet without all its numbers');
    if (!match.out.some((o) => o.userId === me)) same([...view.mine.lines].sort((a, b) => a - b), fullLines(view.mine.grid, view.called, view.mode.size), 'wrong lines');
    const sent = JSON.stringify(view);
    for (const id of match.seats) if (id !== me && !match.result?.winnerIds.includes(id)) assert.ok(!sent.includes(JSON.stringify(match.grids[id])), 'somebody else’s sheet was sent');
  },
  ace({ match }, me, { match: view }) {
    if (!match) return;
    if (view.phase !== 'done') assert.equal(add(view.counts) + view.table.length + view.waste, 52, 'cards were lost or doubled');
    const { log, ...now } = view;
    const mine = new Set([...match.hands[me], ...match.table.map((t) => t.card)]);
    assert.ok([...cardsIn(now)].every((c) => mine.has(c)), 'somebody else’s cards were sent');
    const given = Object.values(view.penalties).flat();
    assert.equal(new Set(given).size, given.length, 'a penalty card was given twice');
    assert.equal(given.length, log.length, 'the penalty cards don’t match the rounds');
    for (const r of log) assert.ok(view.penalties[r.loserId].includes(r.round), 'the wrong player got a penalty card');
  },
};
VIEWS.cricket = VIEWS.wwe;

// ---------- the games, as somebody's phone sees them
//   mine   it is their turn, and this is it;  move  something they may do;  wrong  something they may not
const GAMES = {
  raja: {
    sizes: [3, 4, 5, 6, 8],
    names: { state: 'room:state', none: 'room:none', create: 'room:create', join: 'room:join', leave: 'room:leave', start: 'game:start' },
    config(n) {
      const base = defaultConfig();
      const more = ['Guard', 'Cook', 'Poet', 'Spy'].slice(0, Math.max(0, n - 5)).map((name) => ({ id: name, name, amount: 50, enabled: true }));
      return { ...base, roles: [...base.roles.slice(0, 4), ...more, base.roles[4]], maxPlayers: n, rounds: 3, wrongGuessRule: pick(['swap', 'reshuffle', 'penalty']), maxMissesPerTurn: pick([0, 1, 3]) };
    },
    mine: (s, me) => s.status === 'playing' && s.round.phase === 'seeking' && s.round.seekerId === me && s.round.candidates.length > 0 && `${s.round.number}.${s.round.turn}`,
    move: (s) => ['game:guess', { accusedId: pick(s.round.candidates), turn: s.round.turn }],
    wrong: (s, me) => (s.round ? ['game:guess', pick([{ accusedId: me }, { accusedId: 1e9 }, {}, { accusedId: s.round.candidates[0] ?? me, turn: s.round.turn - 1 }])] : null),
    host: (s) => (s.status === 'round_end' ? ['game:next', {}] : null),
    result: (s) => s.game.standings,
  },
  wwe: {
    sizes: [2, 3, 5, 8],
    config: (n) => ({ maxPlayers: n, maxRounds: 25, timeoutRule: pick(['random', 'pass', 'forfeit']), tieRule: pick(['repick', 'same', 'tied']), nextTurn: pick(['winner', 'rotate']), leftover: pick(['deal', 'pot']), openCards: chance(0.3) }),
    mine: (s, me) => s.match?.phase === 'choose' && s.match.callerId === me && s.match.turn,
    move: ({ match }) => ['wwe:pick', { stat: pick(match.callable), turn: match.turn }],
    wrong: ({ match }) => (match ? ['wwe:pick', pick([{ stat: 'none', turn: match.turn }, { stat: 'rank', turn: match.turn - 1 }, {}, { stat: ['rank'], turn: null }])] : null),
  },
  bingo: {
    sizes: [2, 3, 4, 5, 8],
    config: (n) => ({ maxPlayers: n, mode: pick(MODES).id, tieRule: pick(['shared', 'lines', 'caller']), starter: pick(['random', 'first']) }),
    // Everybody fills in a sheet and gets ready. One of them does it like app 2.0.0, which has no sheets.
    prepare: (i) => (i === 1 ? [['bingo:ready', { ready: true }]] : [['bingo:sheet', { way: 'random' }], ['bingo:ready', { ready: true, mode: undefined }]]),
    mine: (s, me) => s.match?.phase === 'choose' && s.match.callerId === me && s.match.turn,
    move: ({ match }) => ['bingo:call', { number: pick(Array.from({ length: match.mode.numbers }, (_, i) => i + 1).filter((n) => !match.called.includes(n))), turn: match.turn }],
    wrong: ({ match }) => (match ? ['bingo:call', pick([{ number: match.called[0] ?? 0, turn: match.turn }, { number: match.mode.numbers + 1, turn: match.turn }, { number: '7', turn: match.turn }, { number: 5, turn: match.turn - 1 }, {}])] : null),
  },
  ace: {
    sizes: [2, 3, 5, 8],
    config: (n) => ({ maxPlayers: n, rounds: 2, limit: pick(['none', 'cards', 'set']), limitCards: 1, atLimit: pick(['out', 'end']) }),
    mine: (s, me) => s.match?.phase === 'play' && s.match.turnId === me && s.match.turn,
    move: ({ match }) => ['ace:play', { card: pick(playable(match.hand, match.table.length ? suitOf(match.table[0].card) : null, match.pile)), turn: match.turn }],
    wrong: ({ match }) => (match ? ['ace:play', pick([{ card: DECK.find((c) => !match.hand.includes(c)), turn: match.turn }, { card: match.hand[0], turn: match.turn - 1 }, { card: 'ZZ', turn: match.turn }, {}])] : null),
    host: ({ match }) => (match?.phase === 'result' && chance(0.5) ? ['ace:next', { turn: match.turn }] : null),
  },
};
// Cricket Cards is played at the table of WWE Cards, with IPL or with ODI cards.
GAMES.cricket = {
  ...GAMES.wwe,
  config: (n) => ({ ...GAMES.wwe.config(n), setId: pick([1, 2]) }),
  move: (s) => ['cricket:pick', GAMES.wwe.move(s)[1]],
  wrong: (s) => { const w = GAMES.wwe.wrong(s); return w && ['cricket:pick', w[1]]; },
};
for (const [id, g] of Object.entries(GAMES)) {
  g.names ??= Object.fromEntries(['state', 'none', 'create', 'join', 'leave', 'start'].map((e) => [e, `${id}:${e}`]));
  g.result ??= (s) => s.match.result;
}
const managerOf = (id) => (id === 'raja' ? app.rooms : app.games[id].rooms);

before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => { app.server.listen(0, r); });
  base = `http://127.0.0.1:${app.server.address().port}`;
  console.error = (...a) => note(`the server reported: ${a.map((x) => x?.stack ?? x).join(' ').slice(0, 300)}`);
  for (const id of Object.keys(GAMES)) {
    const rooms = managerOf(id);
    const real = rooms.stateFor.bind(rooms);
    rooms.stateFor = (room, me) => {
      const view = real(room, me);
      try { VIEWS[id](room, me, view); } catch (e) { note(`${id}: ${e.message.split('\n')[0]}`); }
      return view;
    };
  }
});
after(() => { console.error = loud; closeSockets(); return app.close(); });

async function api(url, { token } = {}, body) {
  const res = await fetch(`${base}/api${url}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return res.json();
}

// ---------- people

let serial = 0;
async function person() {
  const { token, user } = await api('/auth/register', {}, { username: `p${++serial}_${Math.random().toString(36).slice(2, 8)}`, password: 'secret123' });
  return { id: user.id, token, phones: new Set(), see: {}, act: null };
}
function phone(p) {
  const s = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  p.phones.add(s);
  for (const [id, { names }] of Object.entries(GAMES)) {
    s.on(names.state, (view) => { if (p.phones.has(s)) { p.see[id] = view; p.act?.(id, view, s); } });
    s.on(names.none, () => { p.see[id] = null; });
  }
  return new Promise((r, no) => { s.on('connect', () => r(s)); s.on('connect_error', no); });
}
/** The answer, or null if the connection was lost before it came. */
const ask = (s, [event, payload = {}]) => new Promise((r) => {
  if (!s?.connected) { r(null); return; }
  s.once('disconnect', () => r(null));
  s.emit(event, payload, r);
});
const any = (p) => [...p.phones].find((s) => s.connected);

async function playMatch(id, size) {
  const g = GAMES[id];
  const rooms = managerOf(id);
  const people = await Promise.all(Array.from({ length: size }, person));
  await Promise.all(people.map(phone));
  const [host, ...rest] = people;
  const made = await ask(any(host), [g.names.create, { config: g.config(size) }]);
  assert.ok(made.ok, made.error);
  const { code } = made;
  for (const r of await Promise.all(rest.map((p) => ask(any(p), [g.names.join, { code: ` ${code.toLowerCase()} ` }])))) assert.ok(r.ok, r.error);
  assert.equal((await ask(any(rest[0]), [g.names.start])).ok, false, 'only the host starts');
  for (const [i, p] of people.entries()) for (const step of g.prepare?.(i) ?? []) assert.equal((await ask(any(p), step)).ok, true, 'could not get ready');
  const room = rooms.rooms.get(code);
  room.config.turnSeconds = TURN;

  const left = new Set();
  const playing = () => rooms.rooms.get(code) === room && ['playing', 'round_end'].includes(room.status);
  people.forEach((p, i) => {
    let views = 0;
    let done;
    // What happens to them: one of them walks away, one loses the connection for a moment, one has two phones.
    const leaves = i === 1 && size > (id === 'raja' ? 3 : 2) ? 12 : 0;
    const drops = i === 2 || (size === 2 && i === 1) ? 9 : 0;
    const lazy = i === 0 ? 0.25 : 0.03; // how often they let the clock run out
    if (i === size - 1) phone(p).catch((e) => note(`${id}: no second phone: ${e.message}`));
    p.act = async (game, view, s) => {
      if (game !== id) return;
      views++;
      if (views === leaves) {
        left.add(p);
        p.act = null;
        const bye = await ask(s, [g.names.leave]);
        if (!bye?.ok) note(`${id}: could not leave: ${bye?.error}`);
        if (id !== 'raja' && playing() && (await ask(any(p), [g.names.join, { code }]))?.ok && playing()) note(`${id}: came back into a match after leaving it`);
        return;
      }
      if (views === drops) {
        for (const x of p.phones) x.close();
        p.phones.clear();
        setTimeout(() => phone(p).catch((e) => note(`${id}: could not come back: ${e.message}`)), 30 + Math.random() * 150);
        return;
      }
      // They let two turns run out, and are asked whether they are still there. One tap says yes.
      if (view.players.find((x) => x.userId === p.id)?.missing?.why === 'idle') await ask(s, ['presence', { at: id === 'raja' ? 'raja-rani' : id }]);
      const next = view.hostId === p.id && g.host?.(view);
      if (next) ask(s, next).then((r) => { if (/Something went wrong/.test(r?.error)) note(`${id}: the host could not go on: ${r.error}`); });
      const wrong = chance(0.04) && g.wrong(view, p.id);
      if (wrong) ask(s, wrong).then((r) => { if (r?.ok || /Something went wrong/.test(r?.error)) note(`${id}: ${JSON.stringify(wrong)} was answered with ${JSON.stringify(r)}`); });
      const turn = g.mine(view, p.id);
      if (!turn || turn === done) return;
      done = turn;
      if (chance(lazy)) return;
      const move = g.move(view);
      const answers = await Promise.all([ask(s, move), chance(0.15) ? ask(any(p), move) : null]);
      if (answers.filter((r) => r?.ok).length > 1) note(`${id}: a double tap counted twice`);
      for (const r of answers) if (/Something went wrong/.test(r?.error)) note(`${id}: ${JSON.stringify(move)} was answered with ${r.error}`);
    };
  });
  const started = await ask(any(host), [g.names.start]);
  assert.ok(started.ok, started.error);

  const begun = Date.now();
  while (playing()) {
    assert.ok(Date.now() - begun < 40_000, `${id} with ${size} players got stuck: ${JSON.stringify({ status: room.status, phase: room.round?.phase ?? room.match?.phase, players: room.players.length })}`);
    await sleep(3);
  }
  const stayed = people.filter((p) => !left.has(p));
  for (let i = 0; i < 400 && stayed.some((p) => p.see[id]?.status !== 'finished'); i++) await sleep(5);
  for (const p of people) p.act = null;
  assert.equal(room.status, 'finished');
  assert.deepEqual(stayed.map((p) => p.see[id]?.status), stayed.map(() => 'finished'), 'everyone who stayed sees the end');
  assert.equal(new Set(stayed.map((p) => JSON.stringify(g.result(p.see[id])))).size, 1, 'and the same result');
  await rooms.settled?.();
  // It is added up once for everybody, also for those who left.
  const played = (await Promise.all(people.map((p) => api('/stats', p)))).map(({ games }) => games[id === 'raja' ? 'raja-rani' : id]);
  assert.deepEqual(played.map((s) => s.played), people.map(() => 1));
  const winners = id === 'raja' ? room.game.standings.filter((s) => s.rank === 1).map((s) => s.userId) : room.match.result.winnerIds;
  assert.deepEqual(played.map((s) => s.wins), people.map((p) => (winners.includes(p.id) ? 1 : 0)));
  for (const p of people) for (const s of p.phones) s.close();
}

for (const [id, { sizes }] of Object.entries(GAMES)) {
  test(`rounds of ${id} with ${sizes.join(', ')} players, all at the same time`, async () => {
    await Promise.all(sizes.map((size) => playMatch(id, size)));
    for (let i = 0; i < EXTRA; i += 4) await Promise.all([0, 1, 2, 3].map(() => playMatch(id, pick(sizes))));
    assert.deepEqual(faults.splice(0), []);
  });
}
