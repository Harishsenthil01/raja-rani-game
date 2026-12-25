// WWE Cards end to end: a real server and real sockets. Card manager, rooms, a full match,
// privacy, timers, leaving, reconnecting, a server restart, and the shared profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { BUILT_IN } from '../src/games/wwe/superstars.js';

delete process.env.DATABASE_URL;
const BASE_SET = 200; // cards in the built-in set
const DECK = 48; // the most one match is played with
const TIMING = { wwe: { dealMs: 30, revealMs: 30, cardMs: 0, graceMs: 0, hostAwayMs: 150 } };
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

const api = async (url, { token, method = 'GET', body, raw, type } = {}) => {
  const res = await fetch(base + '/api' + url, {
    method,
    headers: { 'content-type': type ?? 'application/json', 'x-forwarded-for': `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.9`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body && JSON.stringify(body)),
  });
  const isJson = res.headers.get('content-type')?.includes('json');
  return { status: res.status, headers: res.headers, body: isJson ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};

let serial = 0;
async function account(name) {
  const username = `${name}_${(++serial).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const { body, status } = await api('/auth/register', { method: 'POST', body: { username, password: 'secret123' } });
  assert.equal(status, 201);
  return { username, id: body.user.id, token: body.token };
}
function online(p, onState) {
  const socket = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  Object.assign(p, { socket, state: null, none: 0, kicked: null });
  socket.on('wwe:state', (s) => { p.state = s; p.seen?.push(s); onState?.(s); });
  socket.on('wwe:none', () => { p.state = null; p.none++; });
  socket.on('wwe:kicked', (k) => { p.state = null; p.kicked = k; });
  p.emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  return new Promise((r) => socket.on('connect', () => r(p)));
}
const player = async (name) => online(await account(name));

const until = async (fn, ms = 6000, what = '') => {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error(`timed out waiting ${what || fn.toString()}`);
    await new Promise((r) => setTimeout(r, 5));
  }
};
/** Players in a room, ready to start. */
async function room(n, config = {}) {
  const players = await Promise.all(Array.from({ length: n }, (_, i) => player(`p${i}`)));
  const { ok, code, error } = await players[0].emit('wwe:create', { config });
  assert.ok(ok, error);
  for (const p of players.slice(1)) assert.ok((await p.emit('wwe:join', { code })).ok);
  await until(() => players.every((p) => p.state?.players.length === n));
  return { players, code };
}
const caller = (players) => players.find((p) => p.id === p.state?.match?.callerId);
const close = (players) => players.forEach((p) => p.socket.close());

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);

// ---------- cards

test('the app is told which games exist and what their options are', async () => {
  const { body } = await api('/meta');
  assert.equal(body.games.wwe.name, 'WWE Cards');
  assert.equal(body.games.wwe.maxPlayers, 8);
  assert.equal(body.games.wwe.defaultConfig.turnSeconds, 45);
  assert.ok(body.defaultConfig.roles.length >= 5, 'Raja Rani’s options are still there');
  assert.equal((await api('/health')).body.app, 'raja-rani');
});

test('the built-in set is ready to play, and nobody can change it', async () => {
  const a = await account('ann');
  assert.equal((await api('/wwe/sets')).status, 401);
  const { body } = await api('/wwe/sets', { token: a.token });
  assert.equal(body.sets.length, 1);
  assert.equal(body.sets[0].builtIn, true);
  assert.equal(body.sets[0].editable, false);
  assert.equal(body.sets[0].cards, BASE_SET);
  assert.equal(body.sets[0].originals, BASE_SET);
  const { set } = (await api(`/wwe/sets/${body.sets[0].id}`, { token: a.token })).body;
  const hbk = set.list.find((c) => c.name === 'S. Michaels');
  assert.deepEqual(hbk.stats, { rank: 21, fights: 589, chest: 46, biceps: 18.5, height: 73, weight: 227 });
  const tries = [
    [`/wwe/sets/${set.id}`, 'PUT', { name: 'Mine now' }],
    [`/wwe/sets/${set.id}`, 'DELETE'],
    [`/wwe/sets/${set.id}/cards`, 'POST', { name: 'Me Too', stats: { rank: 1 } }],
    [`/wwe/sets/${set.id}/stats/rank`, 'PUT', { values: { [hbk.id]: 1 } }],
    [`/wwe/cards/${hbk.id}`, 'PUT', { stats: { rank: 1 } }],
    [`/wwe/cards/${hbk.id}`, 'PUT', { enabled: false }],
    [`/wwe/cards/${hbk.id}`, 'DELETE'],
    [`/wwe/cards/${hbk.id}/photo`, 'DELETE'],
  ];
  for (const [url, method, body] of tries) assert.equal((await api(url, { token: a.token, method, body })).status, 403, `${method} ${url}`);
  assert.equal((await api(`/wwe/cards/${hbk.id}/photo`, { token: a.token, method: 'PUT', raw: JPEG, type: 'image/jpeg' })).status, 403);
  assert.deepEqual((await api(`/wwe/sets/${set.id}`, { token: a.token })).body.set, set);
});

test('in a set of your own the original cards stay as they are, and you add new ones next to them', async () => {
  const a = await account('ann');
  const make = async (body) => (await api('/wwe/sets', { token: a.token, method: 'POST', body })).body.set;
  const read = async (id) => (await api(`/wwe/sets/${id}`, { token: a.token })).body.set;
  const facts = ({ no, original, name, subtitle, stats, art, photo }) => ({ no, original, name, subtitle, stats, art, photo });
  const fixed = BUILT_IN.cards.map((c) => ({ no: c.no, original: true, name: c.name, subtitle: c.subtitle, stats: c.stats, art: c.art, photo: null }));

  const mine = await make({ name: 'Mine', copyFrom: 1 });
  const again = await make({ name: 'Copy of a copy', copyFrom: mine.id });
  for (const set of [mine, again]) {
    assert.equal(set.editable, true);
    assert.equal(set.originals, BASE_SET);
    const cena = set.list[0];
    const say = async (res) => { const { status, body } = await res; assert.equal(status, 403); assert.match(body.error, /can’t be changed/); };
    const card = (body, method = 'PUT') => api(`/wwe/cards/${cena.id}`, { token: a.token, method, body });
    for (const body of [{ name: 'Me' }, { subtitle: 'Mine' }, { stats: { rank: 99 } }, { art: { tone: '#000000' } }, { art: { stock: 'the-rock' } }, { photo: null }, { enabled: false, stats: { chest: 99 } }]) await say(card(body));
    await say(card(undefined, 'DELETE'));
    await say(api(`/wwe/cards/${cena.id}/photo`, { token: a.token, method: 'PUT', raw: JPEG, type: 'image/jpeg' }));
    await say(api(`/wwe/cards/${cena.id}/photo`, { token: a.token, method: 'DELETE' }));
    await say(api(`/wwe/sets/${set.id}/stats/rank`, { token: a.token, method: 'PUT', body: { values: { [cena.id]: 99 } } }));
    await say(api(`/wwe/sets/${set.id}`, { token: a.token, method: 'PUT', body: { attributes: set.attributes.map((x) => ({ ...x, better: 'low' })) } }));
  }

  // What you can do: name the set, choose which cards are dealt, and add wrestlers.
  assert.equal((await api(`/wwe/sets/${mine.id}`, { token: a.token, method: 'PUT', body: { name: 'Renamed' } })).body.set.name, 'Renamed');
  assert.equal((await api(`/wwe/cards/${mine.list[1].id}`, { token: a.token, method: 'PUT', body: { enabled: false } })).body.card.enabled, false);
  const added = (await api(`/wwe/sets/${mine.id}/cards`, { token: a.token, method: 'POST', body: { name: 'My Cousin', stats: { rank: 201, chest: 40 }, art: { stock: 'john-cena' } } })).body.card;
  assert.equal(added.no, BASE_SET + 1);
  assert.equal(added.original, false);
  assert.equal(added.art.stock, undefined, 'the photos that come with the app belong to the original cards');
  assert.equal((await api(`/wwe/cards/${added.id}`, { token: a.token, method: 'PUT', body: { stats: { rank: 5 } } })).body.card.stats.rank, 5);

  const now = await read(mine.id);
  assert.deepEqual(now.list.filter((c) => c.original).map(facts), fixed);
  assert.deepEqual((await read(again.id)).list.map(facts), fixed);
  assert.equal(now.originals, BASE_SET);
  assert.equal(now.cards, BASE_SET + 1);
  assert.equal(now.enabled, BASE_SET);
  assert.equal((await api(`/wwe/cards/${added.id}`, { token: a.token, method: 'DELETE' })).status, 200);
});

test('card manager: your own set, its cards, rankings and stats', async () => {
  const a = await account('ann');
  const b = await account('ben');
  const made = await api('/wwe/sets', { token: a.token, method: 'POST', body: { name: ' My   legends ' } });
  assert.equal(made.status, 201);
  let { set } = made.body;
  assert.equal(set.name, 'My legends');
  assert.equal(set.list.length, 0);
  assert.equal(set.originals, 0);

  const add = (body) => api(`/wwe/sets/${set.id}/cards`, { token: a.token, method: 'POST', body });
  const added = await add({ name: 'My Cousin', subtitle: 'The Rocket', stats: { rank: 31, fights: '12', chest: 40.456, biceps: 14, height: 68, weight: 150 }, art: { look: 'cap', tone: '#112233', accent: 'red' } });
  assert.equal(added.status, 201);
  assert.equal(added.body.card.no, 1);
  assert.equal(added.body.card.stats.fights, 12);
  assert.equal(added.body.card.stats.chest, 40.46);
  assert.equal(added.body.card.art.accent, '#ffb52e', 'a bad colour falls back');
  assert.equal((await add({ name: 'X', stats: { rank: 1 } })).status, 400);
  assert.equal((await add({ name: 'No stats', stats: {} })).status, 400);
  assert.equal((await add({ name: 'Minus', stats: { rank: -1 } })).status, 400);
  assert.equal((await add({ name: 'Words', stats: { rank: 'first' } })).status, 400);
  for (const name of ['Second', 'Third']) assert.equal((await add({ name, stats: { rank: 9, fights: 3 } })).status, 201);
  const ids = (await api(`/wwe/sets/${set.id}`, { token: a.token })).body.set.list.map((c) => c.id);

  // Someone else can't see or touch it, and can't tell it exists.
  for (const [url, method] of [[`/wwe/sets/${set.id}`, 'GET'], [`/wwe/sets/${set.id}`, 'PUT'], [`/wwe/sets/${set.id}`, 'DELETE'], [`/wwe/cards/${ids[0]}`, 'PUT'], [`/wwe/cards/${ids[0]}`, 'DELETE'], [`/wwe/sets/${set.id}/cards`, 'POST']]) {
    assert.equal((await api(url, { token: b.token, method, body: method === 'GET' ? undefined : { name: 'hacked' } })).status, 404, `${method} ${url}`);
  }
  assert.equal((await api('/wwe/sets', { token: b.token, method: 'POST', body: { name: 'Stolen', copyFrom: set.id } })).status, 404);

  const put = (body) => api(`/wwe/cards/${ids[0]}`, { token: a.token, method: 'PUT', body });
  assert.equal((await put({ stats: { rank: 5 } })).body.card.stats.rank, 5);
  assert.equal((await put({ stats: { rank: 5 } })).body.card.stats.weight, 150, 'other stats are kept');
  assert.equal((await put({ enabled: false })).body.card.enabled, false);
  assert.equal((await api('/wwe/sets', { token: a.token })).body.sets.find((s) => s.id === set.id).enabled, 2);

  const ranks = Object.fromEntries(ids.map((id, i) => [id, 3 - i]));
  set = (await api(`/wwe/sets/${set.id}/stats/rank`, { token: a.token, method: 'PUT', body: { values: ranks } })).body.set;
  assert.deepEqual(set.list.map((c) => c.stats.rank), [3, 2, 1]);
  assert.equal((await api(`/wwe/sets/${set.id}/stats/nope`, { token: a.token, method: 'PUT', body: { values: ranks } })).status, 400);

  // Stats: rename one (values stay), drop one (values go), add one (blank), flip which way wins.
  const attributes = [...set.attributes.filter((x) => x.key !== 'fights').map((x) => (x.key === 'rank' ? { ...x, name: 'Position' } : x)), { name: 'Charisma!', better: 'low' }];
  set = (await api(`/wwe/sets/${set.id}`, { token: a.token, method: 'PUT', body: { attributes } })).body.set;
  assert.deepEqual(set.attributes.map((x) => x.key), ['rank', 'chest', 'biceps', 'height', 'weight', 'charisma']);
  assert.equal(set.attributes.at(-1).better, 'low');
  assert.equal(set.list[0].stats.rank, 3);
  assert.equal('fights' in set.list[0].stats, false);
  assert.equal((await api(`/wwe/sets/${set.id}`, { token: a.token, method: 'PUT', body: { attributes: attributes.slice(0, 1) } })).status, 400);
  assert.equal((await api(`/wwe/sets/${set.id}`, { token: a.token, method: 'PUT', body: { attributes: [{ name: 'Same' }, { name: 'same' }] } })).status, 400);

  assert.equal((await api(`/wwe/cards/${ids[0]}`, { token: a.token, method: 'DELETE' })).status, 200);
  assert.equal((await api(`/wwe/cards/${ids[0]}`, { token: a.token, method: 'DELETE' })).status, 404);
  assert.equal((await api(`/wwe/sets/${set.id}`, { token: a.token, method: 'DELETE' })).status, 200);
  assert.equal((await api('/wwe/sets', { token: a.token })).body.sets.length, 1);
});

test('photos: only real images, only on your own cards, and gone when nothing uses them', async () => {
  const a = await account('ann');
  const { set } = (await api('/wwe/sets', { token: a.token, method: 'POST', body: { name: 'Photos' } })).body;
  const { card } = (await api(`/wwe/sets/${set.id}/cards`, { token: a.token, method: 'POST', body: { name: 'My Cousin', stats: { rank: 1 } } })).body;
  const url = `/wwe/cards/${card.id}/photo`;
  const put = (raw, type = 'image/jpeg') => api(url, { token: a.token, method: 'PUT', raw, type });
  assert.equal((await api(url, { method: 'PUT', raw: JPEG, type: 'image/jpeg' })).status, 401);
  assert.equal((await put(Buffer.from('<svg onload="alert(1)"></svg> padding padding'), 'image/svg+xml')).status, 400);
  assert.equal((await put(Buffer.from('<html>not an image at all</html>'))).status, 400);
  assert.equal((await put(JPEG, 'text/html')).status, 400);
  assert.equal((await put(Buffer.concat([JPEG, Buffer.alloc(500_000)]))).status, 413);

  const first = (await put(JPEG)).body.card.photo;
  assert.match(first, /^[0-9a-f]{32}$/);
  const got = await api(`/wwe/photos/${first}`);
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(got.body.equals(JPEG));

  // A copy shares the photo; replacing it on one card keeps it for the other.
  const copy = (await api('/wwe/sets', { token: a.token, method: 'POST', body: { name: 'Copy', copyFrom: set.id } })).body.set;
  assert.equal(copy.list[0].photo, first);
  const second = (await put(JPEG)).body.card.photo;
  assert.notEqual(second, first);
  assert.equal((await api(`/wwe/photos/${first}`)).status, 200);
  await api(`/wwe/cards/${copy.list[0].id}/photo`, { token: a.token, method: 'DELETE' });
  assert.equal((await api(`/wwe/photos/${first}`)).status, 404, 'nobody uses it any more');
  await api(`/wwe/cards/${card.id}`, { token: a.token, method: 'DELETE' });
  assert.equal((await api(`/wwe/photos/${second}`)).status, 404);
  assert.equal((await api('/wwe/photos/..%2f..%2fetc')).status, 404);
});

test('an admin can add cards for everyone but not change the originals, and the name can’t be taken over', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wwe-'));
  const opts = { dataDir: path.join(dir, 'pg'), clientDir: '/nonexistent' };
  let a = await createApp(opts);
  const owner = await a.store.createUser('the_owner', 'x');
  await a.close();
  process.env.ADMIN_USERS = 'the_owner, nobody_here';
  try {
    a = await createApp(opts);
    const { cards } = a.games.wwe;
    assert.equal(cards.isAdmin(owner.id), true);
    const [set] = await cards.listSets(owner.id);
    assert.equal(set.editable, true);
    const full = await cards.getSet(set.id, owner.id);
    const no = { status: 403 };
    await assert.rejects(cards.updateCard(full.list[0].id, owner.id, { stats: { rank: 77 } }), no);
    await assert.rejects(cards.updateCard(full.list[0].id, owner.id, { enabled: false }), no);
    await assert.rejects(cards.deleteCard(full.list[0].id, owner.id), no);
    await assert.rejects(cards.updateSet(set.id, owner.id, { name: 'Other' }), no);
    await assert.rejects(cards.deleteSet(set.id, owner.id), no);
    const extra = await cards.addCard(set.id, owner.id, { name: 'Newcomer', stats: { rank: 201 } });
    await cards.updateCard(extra.id, owner.id, { stats: { rank: 202 } });
    await a.store.renameUser(owner.id, 'renamed');
    const impostor = await a.store.createUser('the_owner', 'x');

    // Someone gets at the database, and a card is missing from it, like a new one in the next version.
    const copy = await cards.createSet(owner.id, { name: 'Copy', copyFrom: set.id });
    await a.store.sql.query(`UPDATE wwe_cards SET name = 'Nobody', stats = '{"rank": 0}' WHERE base_no = 1`);
    await a.store.sql.query('DELETE FROM wwe_cards WHERE base_no = 200 AND set_id = $1', [set.id]);
    await a.close();

    a = await createApp(opts); // a restart keeps the new card, puts the originals right and still knows who the admin is
    const after = a.games.wwe.cards;
    assert.equal(after.isAdmin(owner.id), true);
    assert.equal(after.isAdmin(impostor.id), false);
    assert.equal((await after.listSets(impostor.id)).length, 1, 'the built-in set is not added twice');
    const facts = ({ no: n, original, name, stats }) => ({ n, original, name, stats });
    const now = (await after.getSet(set.id, impostor.id)).list;
    assert.deepEqual(now.map(facts), [...full.list.map(facts), { n: 201, original: false, name: 'Newcomer', stats: { rank: 202, fights: null, chest: null, biceps: null, height: null, weight: null } }]);
    assert.equal((await after.getSet(copy.id, owner.id)).list[0].name, 'John Cena');
  } finally {
    delete process.env.ADMIN_USERS;
    await a.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- rooms

test('rooms: join by code, ready flags, host-only controls, full rooms, removing players', async () => {
  const { players, code } = await room(3, { maxPlayers: 4 });
  const [host, b, c] = players;
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(host.state.set.name, 'Superstars');
  assert.equal(host.state.set.cards, BASE_SET);
  assert.deepEqual(host.state.players.map((p) => p.ready), [true, false, false]);
  await b.emit('wwe:ready', { ready: true });
  await until(() => host.state.players[1].ready);

  for (const [event, payload] of [['wwe:start'], ['wwe:config', { config: {} }], ['wwe:kick', { userId: c.id }], ['wwe:end'], ['wwe:again']]) {
    assert.equal((await b.emit(event, payload)).ok, false, event);
  }
  assert.equal((await host.emit('wwe:config', { config: { turnSeconds: 40, maxPlayers: 2 } })).ok, false, 'three are already here');
  assert.ok((await host.emit('wwe:config', { config: { turnSeconds: 40, maxPlayers: 3 } })).ok);
  await until(() => c.state.config.turnSeconds === 40);

  const d = await player('late');
  assert.equal((await d.emit('wwe:join', { code: 'NOPE22' })).ok, false);
  assert.match((await d.emit('wwe:join', { code })).error, /full/);
  const seen = await api(`/lobby/${code.toLowerCase()}`, { token: d.token });
  assert.equal(seen.body.game, 'wwe');
  assert.equal(seen.body.joinable, false);
  assert.equal(seen.body.hostName, host.username);
  assert.equal((await api('/lobby/ZZZZZZ', { token: d.token })).status, 404);

  assert.ok((await host.emit('wwe:kick', { userId: c.id })).ok);
  await until(() => c.kicked?.code === code);
  assert.match((await c.emit('wwe:join', { code })).error, /removed you/);
  assert.ok((await d.emit('wwe:join', { code })).ok);
  await until(() => host.state.players.length === 3);

  // The host leaves: the next player takes over.
  await host.emit('wwe:leave');
  await until(() => b.state.hostId === b.id && b.state.players.length === 2);
  assert.equal(host.state, null);
  assert.equal(b.state.players.find((p) => p.userId === b.id).ready, true);
  close([...players, d]);
});

test('the code box tells Raja Rani and WWE rooms apart', async () => {
  const a = await player('rr');
  const b = await account('look');
  const rr = await a.emit('room:create', {});
  const w = await a.emit('wwe:create', {});
  assert.ok(rr.ok && w.ok, 'one player can have a room in each game');
  assert.equal((await api(`/lobby/${rr.code}`, { token: b.token })).body.game, 'raja-rani');
  assert.equal((await api(`/lobby/${w.code}`, { token: b.token })).body.game, 'wwe');
  const me = (await api('/me', { token: a.token })).body;
  assert.deepEqual([me.rooms['raja-rani'], me.rooms.wwe], [rr.code, w.code]);
  assert.equal(me.activeRoom, rr.code);
  assert.equal((await api(`/rooms/${w.code}`, { token: b.token })).status, 404, 'Raja Rani does not see WWE rooms');
  await a.emit('room:leave');
  await a.emit('wwe:leave');
  close([a]);
});

test('a match can’t start alone or with too few cards', async () => {
  const a = await player('solo');
  await a.emit('wwe:create', {});
  assert.match((await a.emit('wwe:start')).error, /at least 2 players/);
  const { set } = (await api('/wwe/sets', { token: a.token, method: 'POST', body: { name: 'Tiny' } })).body;
  for (let i = 0; i < 3; i++) await api(`/wwe/sets/${set.id}/cards`, { token: a.token, method: 'POST', body: { name: `Card ${i}`, stats: { rank: i + 1 } } });
  assert.ok((await a.emit('wwe:config', { config: { setId: set.id } })).ok);
  const b = await player('duo');
  await b.emit('wwe:join', { code: a.state.code });
  await until(() => a.state.players.length === 2);
  assert.match((await a.emit('wwe:start')).error, /3 cards switched on. 2 players need at least 4/);
  assert.equal((await b.emit('wwe:config', { config: {} })).ok, false);
  assert.equal((await b.emit('wwe:create', { config: { setId: set.id } })).ok, false, 'someone else’s private set can’t be used');
  close([a, b]);
});

// ---------- playing

test('a full four-player match: turns, privacy, collecting and profile', async () => {
  const { players, code } = await room(4);
  const [host, b] = players;
  for (const p of players) p.seen = [];
  const { timing } = app.games.wwe.rooms;
  timing.revealMs = 4; // a whole match is a lot of rounds
  assert.ok((await host.emit('wwe:start')).ok);
  await until(() => players.every((p) => p.state.status === 'playing'));
  const live = app.games.wwe.rooms.rooms.get(code);

  const outsider = await player('late');
  assert.match((await outsider.emit('wwe:join', { code })).error, /already started/);
  assert.equal((await host.emit('wwe:config', { config: {} })).ok, false);
  assert.equal((await host.emit('wwe:kick', { userId: b.id })).ok, false);
  assert.equal((await outsider.emit('wwe:pick', { stat: 'rank', turn: 1 })).ok, false);
  close([outsider]);

  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const first = caller(players);
  const other = players.find((p) => p !== first);
  const { turn } = first.state.match;
  assert.equal(first.state.match.callable.length, 6);
  assert.equal(other.state.match.callable.length, 0);
  assert.ok(first.state.match.deadline > Date.now() + 40_000, 'the default turn is 45 seconds');
  assert.match((await other.emit('wwe:pick', { stat: 'rank', turn })).error, /not your turn/);
  assert.match((await first.emit('wwe:pick', { stat: 'hair', turn })).error, /one of the stats/);
  assert.match((await first.emit('wwe:pick', { stat: 'rank' })).error, /over/);

  // Ten taps at once count as one.
  const before = Object.values(live.match.decks).map((d) => d.length).reduce((a, x) => a + x) + live.match.pot.length;
  const taps = await Promise.all(Array.from({ length: 10 }, () => first.emit('wwe:pick', { stat: 'weight', turn })));
  assert.equal(taps.filter((t) => t.ok).length, 1);
  assert.equal(live.match.log.length, 1);
  assert.equal(before, DECK);
  await until(() => players.every((p) => p.state.match.phase !== 'choose' || p.state.match.turn > turn));

  // Everyone plays sensibly from here: the caller picks a stat every time it is their turn.
  const ids = Object.fromEntries(Object.values(live.match.cards).map((c) => [c.id, c]));
  const t0 = Date.now();
  while (host.state.status === 'playing') {
    if (Date.now() - t0 > 40_000) assert.fail('the match did not finish');
    const p = caller(players);
    if (p?.state.match.phase === 'choose' && p.state.match.turn !== p.last) {
      p.last = p.state.match.turn;
      const card = p.state.match.cards[p.id];
      assert.equal(card.id, live.match.turn === p.last && live.match.phase === 'choose' ? live.match.decks[p.id][0] : card.id);
      const stat = p.state.match.callable[Math.floor(Math.random() * p.state.match.callable.length)];
      assert.ok((await p.emit('wwe:pick', { stat, turn: p.last })).ok);
    }
    await new Promise((r) => setTimeout(r, 2));
  }
  await until(() => players.every((p) => p.state.status === 'finished'));

  // Nobody was ever sent a card that wasn't face up for them.
  for (const p of players) {
    for (const s of p.seen) {
      const m = s.match;
      if (!m) continue;
      const shown = Object.keys(m.cards).map(Number);
      if (m.phase === 'choose') assert.ok(shown.every((id) => id === p.id), 'only your own card during a turn');
      if (m.phase === 'deal' || m.phase === 'done') assert.equal(shown.length, 0);
      const text = JSON.stringify(s);
      assert.ok(!text.includes('decks'));
      if (m.phase === 'choose') {
        const names = Object.values(ids).filter((c) => text.includes(JSON.stringify(c.name)));
        assert.ok(names.length <= 1, `a turn names only your own card, saw ${names.length}`);
      }
    }
  }

  timing.revealMs = TIMING.wwe.revealMs;
  const { result, winnerCards, total } = host.state.match;
  assert.equal(result.reason, 'all_cards');
  assert.equal(winnerCards.length, total);
  assert.equal(result.standings.length, 4);
  assert.deepEqual(result.standings.map((s) => s.cards), [total, 0, 0, 0]);

  await app.games.wwe.rooms.settled();
  const winner = players.find((p) => p.id === result.winnerId);
  assert.deepEqual((await api('/wwe/history', { token: b.token })).body, { matches: [] }, 'the match itself isn’t kept');
  assert.equal(await app.store.sql.one("SELECT 1 AS x FROM matches WHERE game = 'wwe'"), null);
  const stats = (await api('/stats', { token: winner.token })).body.games;
  assert.equal(stats.wwe.played, 1);
  assert.equal(stats.wwe.wins, 1);
  assert.equal(stats.wwe.winRate, 100);
  assert.equal(stats.wwe.details.find((d) => d.label === 'Most cards held').value, total);
  assert.match(stats.wwe.details.find((d) => d.label === 'Biggest win').value, /^\d+ cards$/);
  assert.equal(stats['raja-rani'].played, 0);

  // Play again: same room, back to the lobby.
  assert.equal((await b.emit('wwe:again')).ok, false);
  assert.ok((await host.emit('wwe:again')).ok);
  await until(() => players.every((p) => p.state.status === 'lobby' && p.state.match === null));
  assert.ok((await host.emit('wwe:start')).ok);
  await until(() => players.every((p) => p.state.status === 'playing'));
  close(players);
});

test('a turn that runs out follows the host’s rule', async () => {
  const { players, code } = await room(2);
  const live = app.games.wwe.rooms.rooms.get(code);
  live.config = { ...live.config, turnSeconds: 0.2 };
  await players[0].emit('wwe:start');
  await until(() => players[0].state.match?.phase === 'reveal', 4000);
  assert.equal(players[0].state.match.showdown.cause, 'timeout');
  const late = await players[0].emit('wwe:pick', { stat: 'rank', turn: 1 });
  assert.equal(late.ok, false);
  close(players);
});

test('a stat tapped before time ran out still counts when the network is slow', async () => {
  const { players, code } = await room(2);
  const { timing } = app.games.wwe.rooms;
  timing.graceMs = 600;
  const live = app.games.wwe.rooms.rooms.get(code);
  live.config = { ...live.config, turnSeconds: 0.2 };
  await players[0].emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const me = caller(players);
  const { deadline, turn, callable } = me.state.match;
  await new Promise((done) => setTimeout(done, deadline - Date.now() + 80)); // on every phone the clock now says zero
  assert.equal(live.match.phase, 'choose', 'nothing is picked for them yet');
  assert.ok((await me.emit('wwe:pick', { stat: callable[0], turn })).ok);
  await until(() => players[0].state.match.phase === 'reveal');
  assert.equal(players[0].state.match.showdown.cause, 'player');
  timing.graceMs = TIMING.wwe.graceMs;
  close(players);
});

test('two missed turns in a row count as gone, but not for somebody who only taps too late', async () => {
  const { players, code } = await room(2, { nextTurn: 'rotate' });
  const live = app.games.wwe.rooms.rooms.get(code);
  live.config = { ...live.config, turnSeconds: 0.1 };
  const [silent, late] = players;
  const tries = [];
  late.socket.on('wwe:state', ({ match: m }) => {
    // Every time their own turn has just run out, the tap arrives.
    if (m?.phase === 'reveal' && m.showdown.callerId === late.id && m.showdown.cause === 'timeout') tries.push(late.emit('wwe:pick', { stat: m.showdown.stat, turn: m.turn }));
  });
  await silent.emit('wwe:start');
  await until(() => late.state.players[0].missing?.why === 'idle');
  await until(() => late.state.match.callerId === silent.id && late.state.match.phase === 'choose' && late.state.match.deadline === null, 6000, 'for the table to wait');
  assert.equal(late.state.players[1].missing, null);
  assert.ok(tries.length >= 1 && (await Promise.all(tries)).every((r) => !r.ok), 'a late tap plays nothing');
  // One tap, and the match goes on.
  const { turn, callable } = silent.state.match;
  assert.ok((await silent.emit('wwe:pick', { stat: callable[0], turn })).ok);
  await until(() => late.state.players.every((p) => !p.missing) && late.state.match.turn > turn);
  close(players);
});

test('leaving mid-match: the cards stay in play, and the last player left wins', async () => {
  const { players } = await room(3);
  const [host, b, c] = players;
  await host.emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  await c.emit('wwe:leave');
  assert.equal(c.state, null);
  await until(() => host.state.players.length === 2);
  const m = host.state.match;
  assert.equal(m.names[c.id], c.username, 'their name is still known at the table');
  assert.equal(m.pot + Object.values(m.counts).reduce((a, x) => a + x, 0), DECK);
  assert.match((await c.emit('wwe:join', { code: host.state.code })).error, /already started/);
  await host.emit('wwe:leave');
  await until(() => b.state.status === 'finished');
  assert.equal(b.state.match.result.winnerId, b.id);
  assert.equal(b.state.match.result.reason, 'last_player');
  assert.equal(b.state.match.winnerCards.length, DECK);
  assert.equal(b.state.hostId, b.id);
  close(players);
});

test('dropping out and coming back: your turn waits for you, and your seat is kept', async () => {
  const { players, code } = await room(2);
  await players[0].emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const gone = caller(players);
  const here = players.find((p) => p !== gone);
  const { turn } = here.state.match;
  gone.socket.close();
  await until(() => here.state.players.find((p) => p.userId === gone.id)?.missing?.why === 'offline');
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual([here.state.match.phase, here.state.match.turn, here.state.match.deadline], ['choose', turn, null], 'nothing is played for them');
  await online(gone);
  await until(() => gone.state?.code === code && here.state.players.every((p) => p.online && !p.missing));
  assert.equal(gone.state.status, 'playing');
  assert.ok(gone.state.match.deadline > Date.now());
  assert.equal(gone.state.match.callerId, gone.id);
  close(players);
});

test('a short drop-out doesn’t cost turn time, and a match with nobody there waits', async () => {
  const { players, code } = await room(2);
  await players[0].emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const live = app.games.wwe.rooms.rooms.get(code);
  const who = caller(players);
  const left = live.match.deadline - Date.now();
  who.socket.close();
  await until(() => live.match.deadline === null);
  await new Promise((r) => setTimeout(r, 250));
  await online(who);
  await until(() => live.match.deadline !== null);
  assert.ok(live.match.deadline - Date.now() > left - 200, 'the clock stood still meanwhile');

  close(players);
  await until(() => live.match.deadline === null);
  const { turn } = live.match;
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(live.match.turn, turn, 'nothing was played while everyone was away');
  await Promise.all(players.map((p) => online(p)));
  await until(() => live.match.deadline !== null);
  close(players);
});

test('if the host disappears, someone who is there stands in until the host is back', async () => {
  const { players } = await room(3);
  const [host, b] = players;
  host.socket.close();
  await until(() => b.state.hostId !== host.id, 3000);
  assert.ok(b.state.players.find((p) => p.userId === b.state.hostId).online);
  await online(host);
  await until(() => host.state?.hostId === host.id && b.state.hostId === host.id);
  assert.equal((await b.emit('wwe:config', { config: {} })).ok, false, 'the stand-in is a guest again');
  // Leaving is different: then the room is somebody else's for good.
  await host.emit('wwe:leave');
  await until(() => b.state.players.length === 2 && b.state.hostId !== host.id);
  assert.ok((await host.emit('wwe:join', { code: b.state.code })).ok);
  await until(() => host.state?.players.length === 3);
  assert.notEqual(host.state.hostId, host.id);
  close(players);
});

test('the host can stop a match: most cards wins, or nothing is kept if no round was played', async () => {
  const { players } = await room(2);
  const [host, b] = players;
  await host.emit('wwe:start');
  await until(() => b.state.match);
  assert.equal((await b.emit('wwe:end')).ok, false);
  assert.ok((await host.emit('wwe:end')).ok);
  await until(() => b.state.status === 'lobby');
  await app.games.wwe.rooms.settled();
  assert.equal((await api('/stats', { token: b.token })).body.games.wwe.played, 0);

  await host.emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const p = caller(players);
  await p.emit('wwe:pick', { stat: 'rank', turn: p.state.match.turn });
  await host.emit('wwe:end');
  await until(() => b.state.status === 'finished');
  assert.equal(b.state.match.result.reason, 'host');
  assert.equal(b.state.match.result.standings[0].cards, DECK / 2 + 1);
  close(players);
});

test('renaming shows up at the table, and a deleted account can’t block the start', async () => {
  const { players } = await room(3);
  const [host, b, c] = players;
  const renamed = await api('/me', { token: b.token, method: 'PUT', body: { username: `${b.username}x` } });
  assert.equal(renamed.status, 200);
  await until(() => host.state.players.some((p) => p.username === `${b.username}x`));
  await app.store.deleteUser(c.id);
  const r = await host.emit('wwe:start');
  assert.equal(r.ok, false);
  assert.match(r.error, new RegExp(`${c.username} left`));
  assert.ok((await host.emit('wwe:start')).ok);
  await until(() => host.state.status === 'playing');
  assert.equal(host.state.match.seats.length, 2);
  close(players);
});

test('database trouble during a match never stops the table', async () => {
  const { players, code } = await room(2);
  await players[0].emit('wwe:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  const { saved } = app.games.wwe.rooms;
  const real = saved.saveRoom;
  const log = console.error;
  console.error = () => {};
  saved.saveRoom = async () => { throw new Error('database is asleep'); };
  try {
    for (let i = 0; i < 3; i++) {
      await until(() => players[0].state.match.phase === 'choose' && caller(players)?.state.match.phase === 'choose' && caller(players).state.match.turn !== players.lastTurn);
      const p = caller(players);
      players.lastTurn = p.state.match.turn;
      assert.ok((await p.emit('wwe:pick', { stat: 'rank', turn: p.state.match.turn })).ok);
    }
  } finally {
    await app.games.wwe.rooms.settled();
    saved.saveRoom = real;
    console.error = log;
  }
  assert.equal(app.games.wwe.rooms.rooms.get(code).status, 'playing');
  close(players);
});

test('eight players at one table, and never a ninth', async () => {
  const { players, code } = await room(8);
  const ninth = await player('ninth');
  assert.match((await ninth.emit('wwe:join', { code })).error, /full/);
  assert.ok((await players[0].emit('wwe:start')).ok);
  await until(() => players.every((p) => p.state.match?.phase === 'choose'));
  for (const p of players) {
    assert.deepEqual(Object.values(p.state.match.counts), Array(8).fill(DECK / 8));
    assert.deepEqual(Object.keys(p.state.match.cards), [String(p.id)], 'each player sees their own card and nobody else’s');
  }
  const first = caller(players);
  assert.ok((await first.emit('wwe:pick', { stat: first.state.match.callable[0], turn: first.state.match.turn })).ok);
  await until(() => players.every((p) => p.state.match.recent.length === 1));
  close([...players, ninth]);
});

test('a copy of the base set has room for more, up to the limit', async () => {
  const a = await account('maker');
  const { body } = await api('/wwe/sets', { method: 'POST', token: a.token, body: { name: 'Big set', copyFrom: 1 } });
  const extra = { name: 'One More', stats: body.set.list[0].stats };
  const room = 250 - body.set.list.length;
  for (let i = 0; i < room; i++) assert.equal((await api(`/wwe/sets/${body.set.id}/cards`, { method: 'POST', token: a.token, body: extra })).status, 201);
  const over = await api(`/wwe/sets/${body.set.id}/cards`, { method: 'POST', token: a.token, body: extra });
  assert.equal(over.status, 400);
  assert.match(over.body.error, /up to 250/);
  const { list } = (await api(`/wwe/sets/${body.set.id}`, { token: a.token })).body.set;
  await api(`/wwe/cards/${list.at(-1).id}`, { method: 'DELETE', token: a.token });
  assert.equal((await api(`/wwe/sets/${body.set.id}/cards`, { method: 'POST', token: a.token, body: extra })).status, 201);
});

test('voice: the room hears you, a private talk stays private, and Raja Rani is a separate line', async () => {
  const { players, code } = await room(3);
  const [a, b, c] = players;
  const other = await player('elsewhere');
  await other.emit('wwe:create', { config: {} });
  for (const p of [...players, other]) {
    Object.assign(p, { voice: null, signals: [], rajaRani: 0 });
    p.socket.on('wwe:voice:state', (v) => { p.voice = v; });
    p.socket.on('wwe:voice:signal', (v) => p.signals.push(v));
    for (const e of ['voice:state', 'voice:signal']) p.socket.on(e, () => { p.rajaRani++; });
  }
  // Phones set up their link through the server, inside the room only.
  assert.ok((await a.emit('wwe:voice:signal', { to: b.id, data: { type: 'offer', sdp: 'x' } })).ok);
  await until(() => b.signals.length === 1);
  assert.deepEqual(b.signals[0], { from: a.id, data: { type: 'offer', sdp: 'x' } });
  assert.match((await a.emit('wwe:voice:signal', { to: other.id, data: { type: 'offer', sdp: 'x' } })).error, /not in your room/);
  assert.equal((await a.emit('voice:status', { live: true })).ok, false, 'not in a Raja Rani room, so nobody to talk to there');

  // To everyone, before and during a match.
  assert.ok((await a.emit('wwe:voice:status', { live: true })).ok);
  await until(() => c.voice?.speakers.length === 1);
  assert.deepEqual(c.voice.speakers[0], { userId: a.id, private: false, toMe: false });
  assert.ok((await a.emit('wwe:start')).ok);
  await until(() => c.state.status === 'playing');
  assert.equal(app.games.wwe.voice.stateFor(app.games.wwe.rooms.rooms.get(code), c.id).speakers.length, 1);

  // To one player: the others know it is private, not who it is for.
  assert.ok((await a.emit('wwe:voice:status', { live: true, to: b.id })).ok);
  await until(() => b.voice?.speakers[0]?.toMe && c.voice?.speakers[0]?.private);
  assert.equal(c.voice.speakers[0].to, undefined);
  assert.equal(c.voice.speakers[0].toMe, false);
  // The listener leaves the match: the mic goes off rather than open to everyone.
  await b.emit('wwe:leave');
  await until(() => c.voice.speakers.length === 0 && a.voice.speakers.length === 0);

  // Going offline turns the mic off for the others too, and a new player hears who is talking.
  assert.ok((await a.emit('wwe:voice:status', { live: true })).ok);
  await until(() => c.voice.speakers.length === 1);
  app.games.wwe.voice.awayMs = 60; // a short break leaves the mic on, a long one doesn't: see voice.test.js
  a.socket.close();
  await until(() => c.voice.speakers.length === 0);
  app.games.wwe.voice.awayMs = 20_000;
  assert.equal(other.voice?.speakers.length ?? 0, 0);
  assert.ok(players.every((p) => p.rajaRani === 0));
  close([b, c, other]);
});

test('a match in progress survives a server restart, cards and all', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wwe-'));
  const opts = { dataDir: path.join(dir, 'pg'), clientDir: '/nonexistent', timing: TIMING };
  let a = await createApp(opts);
  const users = [];
  for (const n of ['one', 'two', 'three']) users.push(await a.store.createUser(n, 'x'));
  let { rooms } = a.games.wwe;
  const code = await rooms.createRoom(users[0], {});
  await rooms.join(users[1], code);
  await rooms.join(users[2], code);
  await rooms.start(users[0]);
  rooms.tick(rooms.rooms.get(code));
  const live = rooms.rooms.get(code);
  await rooms.pick({ id: live.match.callerId }, { stat: 'rank', turn: live.match.turn });
  const decks = structuredClone(live.match.decks);
  await new Promise((r) => setTimeout(r, 400));
  await a.close();

  a = await createApp(opts);
  try {
    ({ rooms } = a.games.wwe);
    const back = rooms.roomOf(users[2].id);
    assert.equal(back?.code, code);
    assert.deepEqual(back.match.decks, decks);
    assert.equal(back.match.deadline, null, 'it waits until someone is back');
    for (const u of users) rooms.connect(u.id);
    await until(() => back.match.phase === 'choose' && back.match.deadline > Date.now());
    assert.equal(back.match.round, 2);
  } finally {
    await a.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
