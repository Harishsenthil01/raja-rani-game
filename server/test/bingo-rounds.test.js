// Paper Bingo, number by number: whole matches over real sockets with 2 to 8 people, on every size of sheet and with every
// rule a host can choose. An independent referee (referee-bingo.js) crosses the numbers out on its own sheets and compares
// them with what every phone was told. In between the players try what isn't allowed. ROUND_LOG_BINGO=<file> writes
// everything down for the report.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { BingoReferee, told } from './referee-bingo.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const TIMING = { bingo: { startMs: 3, callMs: 1, lineMs: 1, winMs: 1, graceMs: 0, backMs: 1500, lobbyBackMs: 9000, hostAwayMs: 9000 } };
const MODE = { 5: 'standard', 6: 'six', 7: 'seven', 8: 'eight' };
let app, base;
const log = [];
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => {
  if (process.env.ROUND_LOG_BINGO) fs.writeFileSync(process.env.ROUND_LOG_BINGO, JSON.stringify(log));
  closeSockets();
  await app.close();
});

let serial = 0;
async function person() {
  const username = `b${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.6.${serial}.${Math.random() * 255 | 0}` }, body: JSON.stringify({ username, password: 'secret12' }) });
  const { token, user } = await res.json();
  const p = { username, id: user.id, token };
  p.join = () => {
    if (p.socket && (p.socket.connected || p.socket.active)) return p.there; // they are back already, or on their way
    p.socket = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true });
    p.socket.on('bingo:state', (s) => { p.state = s; p.told?.(s); });
    p.socket.on('bingo:none', () => { p.state = null; p.out?.(); });
    p.there = new Promise((r) => { p.socket.on('connect', r); });
    return p.there;
  };
  p.emit = (event, payload = {}) => new Promise((r) => { p.socket.emit(`bingo:${event}`, payload, r); });
  await p.join();
  return p;
}
const free = []; // people from earlier matches, back at home
async function crowd(n) {
  const people = free.splice(0, n);
  return people.concat(await Promise.all(Array.from({ length: n - people.length }, person)));
}
const goHome = async (people) => {
  for (const p of people) {
    if (!p.socket.connected) await p.join();
    await p.emit('leave');
    free.push(p);
  }
};
const until = async (fn, what, ms = 60_000) => {
  for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => { setTimeout(r, 3); }); }
};
const any = (list) => list[Math.floor(Math.random() * list.length)];
const mixed = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

/**
 * One whole match. `size`: boxes in a row. `twins`: how many players fill in the very same sheet, so that they complete
 * their lines together. `clock`: seconds for a turn (the game allows 10 to 120; here it is much quicker). `misses`: how
 * often somebody lets it run out, never twice in a row. `leavers`: [{ who, turn }]. `away`: { who, turn, ms }, whose
 * connection breaks and comes back after so long (0: never).
 */
async function play(people, { size = 5, config = {}, twins = 0, clock, misses = 0, leavers = [], away, rematch } = {}) {
  const n = people.length;
  const [host] = people;
  const mode = MODE[size];
  let { room, code } = rematch ?? {};
  if (rematch) assert.ok((await host.emit('again')).ok, 'play again');
  else {
    const made = await host.emit('create', { config: { maxPlayers: 8, mode, ...config } });
    assert.ok(made.ok, made.error);
    ({ code } = made);
    for (const p of people.slice(1)) assert.ok((await p.emit('join', { code })).ok);
    room = app.games.bingo.rooms.rooms.get(code);
    if (clock) room.config = { ...room.config, turnSeconds: clock };
  }
  await until(() => people.every((p) => p.state?.status === 'lobby' && p.state.players.length === n && !p.state.sheet), 'for everybody in the lobby');

  const count = { taps: 0, refused: 0, missed: 0 };
  const wrong = [];
  const gone = new Set();
  const refuse = async (p, event, payload, why) => { const r = await p.emit(event, payload); count.refused++; if (r.ok || !r.error) wrong.push(why); };

  // Everybody fills in a sheet: some by themselves, some let the game do it. Nobody can start before all are ready.
  const same = mixed(upTo(size * size));
  await refuse(host, 'start', { mode }, 'the match started without sheets');
  await refuse(people[1], 'ready', { mode, ready: true }, 'somebody was ready without a sheet');
  for (const [i, p] of people.entries()) {
    const own = i < twins || Math.random() < 0.5;
    const grid = i < twins ? same : mixed(upTo(size * size));
    if (own) {
      const twice = [...grid];
      twice[0] = twice[1];
      await refuse(p, 'sheet', { mode, way: 'own', grid: any([twice, grid.slice(1), [...grid.slice(1), 99], [...grid.slice(1), null], 'grid', grid.map(String)]) }, 'a sheet that isn’t complete was accepted');
    }
    assert.ok((await p.emit('sheet', { mode, way: own ? 'own' : 'random', ...(own && { grid }) })).ok);
    await until(() => p.state.sheet, 'for the sheet');
    if (own) assert.deepEqual(p.state.sheet.grid, grid, 'the sheet as they filled it in');
    p.sheet = p.state.sheet.grid;
    if (i === n - 1) await refuse(host, 'start', { mode }, 'the match started before everybody was ready');
    assert.ok((await p.emit('ready', { mode, ready: true })).ok);
    await refuse(p, 'sheet', { mode, way: 'random' }, 'a sheet changed although its owner was ready');
  }
  for (const p of people) {
    assert.deepEqual(p.state.sheet?.grid, p.sheet);
    const others = people.filter((o) => o !== p && o.sheet !== p.sheet && o.sheet.join() !== p.sheet.join()).map((o) => o.sheet.join());
    assert.ok(!others.some((s) => JSON.stringify(p.state).includes(s)), 'somebody was sent the sheet of another player');
  }

  for (const p of people) {
    Object.assign(p, { seen: [], acted: 0, slow: false, out: () => { gone.add(p); } });
    p.told = (s) => {
      const t = told(s);
      if (!t) return;
      p.seen.push(t);
      const m = s.match;
      const out = leavers.find((l) => people[l.who] === p && !l.gone && m.turn >= l.turn && m.phase !== 'done');
      if (out) { out.gone = true; gone.add(p); p.emit('leave'); return; }
      if (away && people[away.who] === p && !away.gone && m.turn >= away.turn && m.phase === 'choose') {
        away.gone = true;
        if (!away.ms) gone.add(p);
        p.socket.disconnect();
        if (away.ms) setTimeout(() => p.join(), away.ms);
        return;
      }
      if (m.phase !== 'choose') return;
      const { turn } = m;
      const open = upTo(size * size).filter((x) => !m.called.includes(x));
      if (m.callerId === p.id && p.acted < turn) {
        p.acted = turn;
        if (misses && !p.slow && Math.random() < misses) { p.slow = true; count.missed++; return; }
        p.slow = false;
        const dice = Math.random();
        if (dice < 0.3 && m.called.length) refuse(p, 'call', { number: any(m.called), turn }, 'a number was called twice');
        if (dice > 0.75) refuse(p, 'call', { number: any([0, -1, size * size + 1, 1.5, '3', null, [4]]), turn }, 'something that isn’t a number of this sheet was called');
        if (dice > 0.9) refuse(p, 'call', { number: open[0], turn: turn - 1 }, 'a tap for an earlier turn counted');
        const number = any(open);
        p.emit('call', { number, turn }).then((r) => { if (r.ok) count.taps++; else if (!clock && !leavers.length && !away) wrong.push(`${number} was refused: ${r.error}`); });
        if (dice > 0.4 && dice < 0.6 && open.length > 1) refuse(p, 'call', { number: any(open.filter((x) => x !== number)), turn }, 'a second tap in the same turn counted');
      } else if (m.callerId !== p.id && Math.random() < 0.05) refuse(p, 'call', { number: any(open), turn }, 'somebody called out of turn');
    };
  }

  const started = Date.now();
  await refuse(people[1], 'start', { mode }, 'somebody who isn’t the host started the match');
  const go = await host.emit('start', { mode });
  assert.ok(go.ok, go.error);
  const here = () => people.filter((p) => !gone.has(p));
  await until(() => here().every((p) => p.state?.status === 'finished'), 'for the end of the match', 60_000);
  const ms = Date.now() - started;
  await new Promise((r) => { setTimeout(r, 5); });
  for (const p of people) Object.assign(p, { told: null, out: null });
  assert.deepEqual([...new Set(wrong)], []);

  const seats = people.map((p) => p.id);
  const [one] = here().filter((p) => p !== people[away?.who]); // the referee follows a phone that was there all the time
  assert.deepEqual(one.seen[0].seats, seats, 'they sit in the order they came');
  const referee = new BingoReferee({ seats, size, sheets: Object.fromEntries(people.map((p) => [p.id, p.sheet])), rules: room.config, starter: one.seen[0].starterId });
  referee.follow(one.seen);
  let moments = 0;
  for (const p of people) moments += referee.saw(p.id, p.seen);
  for (const p of here()) if (p !== people[away?.who]) assert.equal(new Set(p.seen.map((m) => `${m.turn} ${m.phase}`)).size, new Set(one.seen.map((m) => `${m.turn} ${m.phase}`)).size, 'everybody saw every step');
  for (const p of people) for (const m of p.seen) if (m.phase === 'choose' && m.deadline) assert.ok(Math.abs(m.deadline - m.opened - room.config.turnSeconds * 1000) < 1.5, 'the clock runs for a whole turn');
  assert.equal(count.taps, referee.calls.filter((c) => c.cause === 'player').length, 'every number that was tapped and accepted was called');

  const who = (id) => seats.indexOf(id) + 1;
  const entry = {
    game: 'bingo', where: 'online', players: n, size, rules: { ...config, ...(twins && { twins }), ...(clock && { turnSeconds: clock }) }, rematch: Boolean(rematch), ms, calls: referee.calls.length, rounds: referee.result.rounds, lines: Object.values(referee.lines).flat().length, clock: referee.calls.filter((c) => c.cause !== 'player').length,
    refused: count.refused, moments, leavers: referee.gone.map(who), away: away?.ms ? away.who + 1 : null, reason: referee.result.reason, winners: referee.result.winnerIds.map(who), numbers: referee.called, by: referee.calls.map((c) => who(c.callerId)),
  };
  log.push(entry);
  if (process.env.ROUND_SHOW) console.log(`bingo ${size}x${size} ${n} players ${JSON.stringify(entry.rules)}${rematch ? ' again' : ''}: ${entry.calls} numbers, ${entry.lines} lines, ${entry.clock} by the clock, ${entry.refused} refused, ${ms} ms, ${entry.reason}, won by ${entry.winners}, left ${entry.leavers}`);
  return { ...entry, room, code, referee, starter: one.seen[0].starterId };
}

describe('Paper Bingo, number by number', { concurrency: 4 }, () => {
  for (const size of [5, 6, 7, 8]) {
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      test(`${size} × ${size}, ${n} players, and once more in the same room`, async () => {
        const people = await crowd(n);
        const first = await play(people, { size });
        assert.equal(first.reason, 'bingo');
        const second = await play(people, { size, rematch: first });
        assert.equal(second.reason, 'bingo');
        await goHome(people);
      });
    }
  }

  for (const tieRule of ['shared', 'lines', 'caller']) {
    test(`two or three get the last letter on the same number: ${tieRule}`, async () => {
      for (const [n, twins] of [[2, 2], [4, 3], [6, 2]]) {
        const people = await crowd(n);
        let ties = 0;
        let r = null;
        for (let i = 0; i < 5; i++) {
          r = await play(people, { size: 5, config: { tieRule }, twins, rematch: r });
          const together = people.slice(0, twins).every((p) => r.referee.lines[p.id].length >= 5);
          if (together) {
            ties++;
            // With "most lines" somebody else may have got there on the same number with more lines, and wins alone.
            const other = tieRule === 'lines' && r.winners.length === 1 && r.winners[0] > twins;
            assert.ok(other || r.winners.length >= 2 === (tieRule !== 'caller'), `${tieRule}: ${r.winners}`);
          }
        }
        if (n === 2) assert.equal(ties, 5);
        await goHome(people);
      }
    });
  }

  test('the first in the list starts, or anybody', async () => {
    const people = await crowd(4);
    let r = null;
    for (let i = 0; i < 3; i++) { r = await play(people, { config: { starter: 'first' }, rematch: r }); assert.equal(r.starter, people[0].id); }
    await goHome(people);
    const others = await crowd(4);
    const starters = new Set();
    let s = null;
    for (let i = 0; i < 12; i++) { s = await play(others, { rematch: s }); starters.add(s.starter); }
    assert.ok(starters.size > 1, 'it isn’t always the same one');
    await goHome(others);
  });

  test('out of time: a free number is called for them', async () => {
    for (const n of [2, 5]) {
      const people = await crowd(n);
      const r = await play(people, { clock: 0.05, misses: 0.6 });
      assert.ok(r.clock > 0);
      await goHome(people);
    }
  });

  const GOING = [
    ['somebody leaves on their turn', 4, [{ who: 1, turn: 6 }]],
    ['the player who opened the room leaves', 4, [{ who: 0, turn: 5 }]],
    ['somebody leaves before the first number', 3, [{ who: 2, turn: 0 }]],
    ['two leave at the same moment', 5, [{ who: 1, turn: 8 }, { who: 2, turn: 8 }]],
    ['all but one leave: the last one wins', 3, [{ who: 0, turn: 4 }, { who: 1, turn: 7 }]],
  ];
  for (const [what, n, leavers] of GOING) {
    test(what, async () => {
      for (let i = 0; i < 4; i++) {
        const people = await crowd(n);
        const r = await play(people, { leavers: leavers.map((l) => ({ ...l, turn: l.turn && l.turn + i })) });
        assert.equal(r.reason, leavers.length === n - 1 ? 'last_player' : 'bingo');
        assert.ok(r.winners.every((w) => !r.leavers.includes(w)), 'nobody wins who has left');
        await goHome(people);
      }
    });
  }

  test('a broken connection: the match waits, and whoever comes back in time has the same sheet', async () => {
    for (const who of [0, 1, 2]) {
      const people = await crowd(3);
      const r = await play(people, { away: { who, turn: 5 + who, ms: 120 } });
      assert.equal(r.reason, 'bingo');
      assert.deepEqual(r.leavers, []);
      assert.equal(people[who].state.status, 'finished');
      await goHome(people);
    }
  });

  test('a broken connection for too long: nobody calls for them, and they are out', async () => {
    for (const who of [0, 2]) {
      const people = await crowd(4);
      const r = await play(people, { size: 6, away: { who, turn: 5, ms: 0 } });
      assert.deepEqual(r.leavers, [who + 1]);
      assert.equal(r.clock, 0, 'no number was called for anybody');
      await goHome(people);
    }
  });
});
