// Nonsense from a phone: empty, wrong, huge and strange values in every message of every game, from the host, a player, and
// somebody who isn't in the room. The server has to refuse it with a sentence of its own, never stumble over it, and the
// match has to go on as if nothing had happened.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const quick = { graceMs: 0, backMs: 9000, lobbyBackMs: 9000, hostAwayMs: 9000 };
const TIMING = {
  revealMs: 5, ...quick, wwe: { dealMs: 2, revealMs: 2, cardMs: 0, ...quick }, cricket: { dealMs: 2, revealMs: 2, cardMs: 0, ...quick },
  bingo: { startMs: 2, callMs: 1, lineMs: 1, winMs: 1, ...quick }, ace: { dealMs: 2, outMs: 1, cutMs: 1, resultMs: 4, ...quick },
};
const STRANGE = [undefined, null, 0, -1, 1.5, 1e308, 9007199254740993, '', ' ', 'x', '1', 'AS', '💥'.repeat(300), true, false, [], [null], [[1]], {}, { ok: true }, { length: 3 }, '__proto__', 'constructor', 'toString', { __proto__: null, a: 1 }, Array(3000).fill('AS'), 'a\u0000b', '<b>'];
/** As a number, the way the server would read it. */
const asNumber = (value) => { try { return Number(value); } catch { return NaN; } };
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

/** How each game is called, and a move that is right for whoever's turn it is. */
const GAMES = {
  raja: {
    of: () => app.rooms, room: 'room', game: 'game', move: ['game:guess', ['accusedId', 'turn']], more: ['game:next'], config: { rounds: 2, turnSeconds: 0 },
    right: ({ status, me, round: r, hostId }) => (status === 'round_end' && hostId === me ? ['game:next', {}] : status === 'playing' && r?.phase === 'seeking' && r.seekerId === me && r.candidates.length ? ['game:guess', { accusedId: r.candidates[0], turn: r.turn }] : null),
  },
  wwe: { of: () => app.games.wwe.rooms, move: ['wwe:pick', ['stat', 'turn']], config: { cardLimit: 12 }, right: ({ me, match: m }) => (m?.phase === 'choose' && m.callerId === me ? ['wwe:pick', { stat: m.callable[0], turn: m.turn }] : null) },
  cricket: { of: () => app.games.cricket.rooms, move: ['cricket:pick', ['stat', 'turn']], config: { setId: 1, cardLimit: 12 }, right: ({ me, match: m }) => (m?.phase === 'choose' && m.callerId === me ? ['cricket:pick', { stat: m.callable[0], turn: m.turn }] : null) },
  bingo: {
    of: () => app.games.bingo.rooms, move: ['bingo:call', ['number', 'turn']], more: ['bingo:sheet', 'bingo:ready'], config: {}, mode: 'standard',
    right: ({ me, match: m }) => (m?.phase === 'choose' && m.callerId === me ? ['bingo:call', { number: upTo(25).find((n) => !m.called.includes(n)), turn: m.turn }] : null),
  },
  ace: {
    of: () => app.games.ace.rooms, move: ['ace:play', ['card', 'turn']], more: ['ace:next'], config: { rounds: 1 },
    right: ({ me, match: m }) => {
      if (m?.phase !== 'play' || m.turnId !== me) return null;
      const follow = m.hand.filter((c) => m.table.length && c.at(-1) === m.table[0].card.at(-1));
      const ready = m.hand.filter((c) => !m.pile.includes(c));
      return ['ace:play', { card: (follow.length ? follow : ready.length ? ready : [m.pile.at(-1)])[0], turn: m.turn }];
    },
  },
};

let app, base;
const stumbles = []; // what the server writes down when it didn't expect something
const { error } = console;
before(async () => {
  console.error = (...x) => { stumbles.push(x.map(String).join(' ').slice(0, 300)); };
  app = await createApp({ timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  await person('room'); // account number 1 stays out of the rooms: 1 is one of the strange values, and there it would be somebody
});
after(async () => { closeSockets(); await app.close(); console.error = error; });

let serial = 0;
async function person(room) {
  const username = `n${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const { token, user } = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.5.${serial}.1` }, body: JSON.stringify({ username, password: 'secret12' }) }).then((r) => r.json());
  const socket = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true });
  const p = { id: user.id, username, socket, state: null };
  socket.on(`${room}:state`, (s) => { p.state = s; p.told?.(s); });
  socket.on(`${room}:none`, () => { p.state = null; });
  p.emit = (event, payload) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`no answer to ${event} ${JSON.stringify(payload)?.slice(0, 200)}`)), 5000); socket.emit(event, payload, (r) => { clearTimeout(t); resolve(r); }); });
  await new Promise((r) => { socket.on('connect', r); });
  return p;
}
const until = async (fn, what) => { for (const end = Date.now() + 20_000; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => { setTimeout(r, 3); }); } };
/** An answer the server meant to give. */
function answered(r, what) {
  assert.ok(r && typeof r.ok === 'boolean', `${what}: ${JSON.stringify(r)}`);
  if (!r.ok) assert.ok(typeof r.error === 'string' && r.error && !/^Something went wrong/.test(r.error), `${what}: ${r.error}`);
  return r.ok;
}
/** The same message again and again, with one thing in it that is strange. */
async function pester(p, event, keys, rest = {}) {
  let taken = 0;
  for (const key of keys) for (const value of STRANGE) taken += answered(await p.emit(event, { ...rest, [key]: value }), `${event} { ${key}: ${JSON.stringify(value)?.slice(0, 60)} }`);
  for (const value of STRANGE) taken += answered(await p.emit(event, value), `${event} ${JSON.stringify(value)?.slice(0, 60)}`);
  return taken;
}

describe('nonsense from a phone', { concurrency: 1 }, () => {
  for (const [id, g] of Object.entries(GAMES)) {
    const room = g.room ?? id;
    const play = g.game ?? id;
    const table = async (n) => {
      const people = await Promise.all(Array.from({ length: n }, () => person(room)));
      const { code, error: why } = await people[0].emit(`${room}:create`, { config: { maxPlayers: 5, ...g.config } });
      assert.ok(code, why);
      for (const p of people.slice(1)) assert.ok((await p.emit(`${room}:join`, { code })).ok);
      await until(() => people.every((p) => p.state?.players.length === n), 'for everybody');
      return { people, code, room: g.of().rooms.get(code) };
    };
    const getReady = async (people) => { if (g.mode) for (const p of people) { assert.ok((await p.emit('bingo:sheet', { mode: g.mode, way: 'random' })).ok); assert.ok((await p.emit('bingo:ready', { mode: g.mode, ready: true })).ok); } };

    test(`${id}: strange rules never get into a room`, async () => {
      const { people: [host, guest], room: r } = await table(3);
      const keys = [...Object.keys(r.config), 'nonsense', '__proto__'];
      const usual = structuredClone(r.config);
      for (const key of keys) {
        for (const value of STRANGE) {
          const ok = answered(await host.emit(`${room}:config`, { config: { ...usual, [key]: value } }), `${room}:config ${key} ${JSON.stringify(value)?.slice(0, 60)}`);
          const now = r.config;
          assert.deepEqual(Object.keys(now).sort(), Object.keys(usual).sort(), `${key}: the same rules as before`);
          for (const [k, v] of Object.entries(now)) assert.equal(typeof v, typeof usual[k], `${key} = ${JSON.stringify(value)?.slice(0, 60)} (${ok ? 'taken' : 'refused'}) made ${k} ${JSON.stringify(v)?.slice(0, 60)}`);
          for (const [k, v] of Object.entries(now)) if (typeof v === 'number') assert.ok(Number.isInteger(v) && v >= 0 && v <= 1_000_000, `${k} is ${v}`);
        }
        assert.ok((await host.emit(`${room}:config`, { config: usual })).ok, 'and the usual rules can be set again');
      }
      assert.equal(await pester(guest, `${room}:config`, ['config']), 0, 'only the host changes rules');
      await pester(host, `${room}:config`, ['config']);
      assert.equal(await pester(host, `${room}:kick`, ['userId']), 0);
      assert.equal(r.players.length, 3, 'nobody was removed');
    });

    test(`${id}: strange codes and rooms`, async () => {
      const { code, room: r } = await table(3);
      const outsider = await person(room);
      assert.equal(await pester(outsider, `${room}:join`, ['code']), 0);
      const [event, keys] = g.move;
      for (const e of [event, `${play}:start`, `${play}:end`, `${play}:again`, `${room}:kick`, `${room}:config`, ...(g.more ?? [])]) assert.equal(await pester(outsider, e, keys), 0, `${e} from somebody without a room`);
      for (const value of STRANGE) {
        // A room with strange rules is either refused, or it is a normal room.
        if (answered(await outsider.emit(`${room}:create`, { config: value }), `create ${JSON.stringify(value)?.slice(0, 60)}`)) { await until(() => outsider.state, 'for the room'); assert.equal(outsider.state.players.length, 1); assert.deepEqual(Object.keys(outsider.state.config).sort(), Object.keys(r.config).sort()); }
      }
      assert.ok((await outsider.emit(`${room}:join`, { code: ` ${code.toLowerCase()} ` })).ok, 'a code with spaces in small letters is fine');
    });

    test(`${id}: a match goes on through all of it, and ends`, async () => {
      const { people, room: r } = await table(3);
      const [host, guest, third] = people;
      const outsider = await person(room);
      if (g.mode) for (const p of people) { await pester(p, 'bingo:sheet', ['way', 'grid'], { mode: g.mode, way: 'own' }); await pester(p, 'bingo:ready', ['mode']); }
      await until(() => people.every((p) => p.state), 'for the lobby');
      if (g.mode) for (const p of people) await p.emit('bingo:ready', { mode: g.mode, ready: false });
      await getReady(people);
      assert.equal(await pester(guest, `${play}:start`, ['mode']), 0, 'only the host starts');
      const go = await host.emit(`${play}:start`, g.mode ? { mode: g.mode } : {});
      assert.ok(go.ok, go.error);
      const [event, keys] = g.move;
      const seen = () => JSON.stringify(id === 'raja' ? [r.round?.hands, r.round?.revealed, r.game?.totals] : [r.match?.hands ?? r.match?.decks ?? r.match?.grids, r.match?.called, r.match?.table]);
      let pestered = 0;
      for (let i = 0; r.status !== 'finished'; i++) {
        assert.ok(i < 30_000, 'the match comes to its end');
        const mover = people.find((p) => p.state && g.right(p.state));
        if (!mover) { await new Promise((x) => { setTimeout(x, 2); }); continue; }
        const [move, payload] = g.right(mover.state);
        if (pestered < 3 && move === event) {
          pestered++;
          const before = seen();
          for (const p of [mover, ...people.filter((x) => x !== mover), outsider]) {
            for (const key of keys) for (const value of STRANGE) {
              const bad = { ...payload, [key]: value };
              if (JSON.stringify(bad) === JSON.stringify(payload) || (key === 'turn' && asNumber(value) === payload.turn)) continue;
              // Raja Rani's older apps don't send a turn, so without one it counts.
              if (key === 'turn' && value === undefined && id === 'raja' && p === mover) continue;
              if (key !== 'turn' && asNumber(value) === payload[key] && id === 'raja') continue;
              assert.equal(answered(await p.emit(event, bad), `${event} ${key} ${JSON.stringify(value)?.slice(0, 60)}`), false, `${event} with ${key} = ${JSON.stringify(value)?.slice(0, 60)} was accepted`);
            }
          }
          for (const e of [`${room}:config`, `${room}:kick`, `${play}:again`, `${play}:start`]) assert.equal(await pester(host, e, ['config', 'userId']), 0, `${e} in the middle of a match`);
          await pester(third, 'presence', ['at']);
          await third.emit('presence', { at: null });
          const line = id === 'raja' ? '' : `${id}:`;
          await pester(third, `${line}voice:signal`, ['to', 'data'], { to: guest.id });
          await pester(third, `${line}voice:status`, ['live', 'to']);
          await third.emit(`${line}voice:status`, { live: false });
          assert.equal(seen(), before, 'nothing has changed');
        }
        const ok = await mover.emit(move, payload);
        assert.ok(ok.ok || /already over|Wait for/.test(ok.error), ok.error);
        await until(() => r.status === 'finished' || !mover.state || JSON.stringify(g.right(mover.state)) !== JSON.stringify([move, payload]), 'for the move to arrive');
      }
      assert.equal(pestered > 0, true);
    });
  }

  test('and the server never stumbled', () => { assert.deepEqual([...new Set(stumbles)], []); });
});
