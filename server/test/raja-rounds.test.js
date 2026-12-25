// Raja Rani, move by move: whole games over real sockets with 3 to 10 people and with every rule a host can choose. An
// independent referee (referee-raja.js) works out every move by itself and compares it with what every phone was told.
// In between the players try what isn't allowed. ROUND_LOG_RAJA=<file> writes everything down for the report.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { RajaReferee, told } from './referee-raja.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
let app, base;
const log = [];
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: { revealMs: 4, backMs: 1500, lobbyBackMs: 9000, hostAwayMs: 9000 }, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => {
  if (process.env.ROUND_LOG_RAJA) fs.writeFileSync(process.env.ROUND_LOG_RAJA, JSON.stringify(log));
  closeSockets();
  await app.close();
});

const COURT = ['Raja', 'Rani', 'Mandri', 'Senapati', 'Guru', 'Poet', 'Merchant', 'Soldier', 'Police', 'Thief'];
const PAY = [1000, 500, 300, 250, 220, 190, 160, 130, 100, 0];
const court = (n) => ({ roles: COURT.map((name, i) => ({ id: name.toLowerCase(), name, amount: PAY[i], enabled: true })), maxPlayers: n });

let serial = 0;
async function person() {
  const username = `r${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.7.${serial}.${Math.random() * 255 | 0}` }, body: JSON.stringify({ username, password: 'secret12' }) });
  const { token, user } = await res.json();
  const p = { username, id: user.id, token };
  p.join = () => {
    if (p.socket && (p.socket.connected || p.socket.active)) return p.there; // they are back already, or on their way
    p.socket = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true });
    p.socket.on('room:state', (s) => { p.state = s; p.told?.(s); });
    p.socket.on('room:none', () => { p.state = null; p.out?.(); });
    p.there = new Promise((r) => { p.socket.on('connect', r); });
    return p.there;
  };
  p.emit = (event, payload = {}) => new Promise((r) => { p.socket.emit(event, payload, r); });
  await p.join();
  return p;
}
const free = []; // people from earlier matches, back at home
async function crowd(n) {
  const people = free.splice(0, n);
  return people.concat(await Promise.all(Array.from({ length: n - people.length }, person)));
}
const until = async (fn, what, ms = 60_000) => {
  for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => { setTimeout(r, 3); }); }
};
const any = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * One whole game. `clock`: seconds for a turn (the game allows 10 to 180, or none; here it is much quicker). `misses`: how
 * often somebody lets it run out. `leavers`: [{ who, round, move }] or [{ role, … }], who go in the middle. `away`: the same
 * with `ms`, how long their connection is broken (0: for good). `clever`: how often the right one is found on purpose.
 */
async function play(people, { config = {}, clock, misses = 0, leavers = [], away, rematch, clever = 0.35, first } = {}) {
  const n = people.length;
  const [host] = people;
  let { room, code } = rematch ?? {};
  if (rematch) assert.ok((await host.emit('game:again')).ok, 'play again');
  else {
    const made = await host.emit('room:create', { config: { turnSeconds: 0, ...config } });
    assert.ok(made.ok, made.error);
    ({ code } = made);
    for (const p of people.slice(1)) { const r = await p.emit('room:join', { code }); assert.ok(r.ok, r.error); }
    room = app.rooms.rooms.get(code);
    if (clock) room.config = { ...room.config, turnSeconds: clock };
  }
  await until(() => people.every((p) => p.state?.status === 'lobby' && p.state.players.length === n), 'for everybody in the lobby');

  const count = { taps: 0, refused: 0, missed: 0 };
  const wrong = [];
  const gone = new Set();
  const refuse = async (p, event, payload, why) => { const r = await p.emit(event, payload); count.refused++; if (r.ok || !r.error) wrong.push(why); };
  const richest = () => Number(Object.entries(room.game.totals).sort((a, b) => b[1] - a[1])[0][0]);
  const due = (x, p, r) => !x.gone && r.number === (x.round ?? 1) && r.phase === (x.phase ?? 'seeking') && (r.logFrom ?? 0) + r.log.length >= (x.move ?? 0) && (x.richest ? p.id === richest() : x.role === undefined ? people[x.who] === p : r.myRole === x.role);
  for (const p of people) {
    // On a busy computer a player may be too slow twice in a row. Then they count as gone, as the rules say.
    Object.assign(p, { seen: [], acted: '', slow: false, out: () => { gone.add(p); } });
    p.told = (s) => {
      const t = told(s);
      if (!t) return;
      if (!p.again) p.seen.push(t);
      p.again = false;
      const r = s.round;
      if (s.status === 'round_end' && s.hostId === p.id && p.acted !== `next ${r.number}`) {
        p.acted = `next ${r.number}`;
        const other = people.find((x) => x !== p && !gone.has(x) && x.socket.connected);
        refuse(other, 'game:next', {}, 'somebody who isn’t the host dealt the next round').then(() => p.emit('game:next')).then((a) => { if (!a.ok) wrong.push(`next round: ${a.error}`); });
        return;
      }
      if (s.status !== 'playing' || !r) return;
      const out = leavers.find((l) => due(l, p, r));
      if (out) { out.gone = p; gone.add(p); p.emit('room:leave'); return; }
      if (away && due(away, p, r)) { away.gone = p; if (!away.ms) gone.add(p); p.socket.disconnect(); if (away.ms) setTimeout(() => p.join(), away.ms); return; }
      if (r.phase !== 'seeking') {
        // The Raja may be allowed to by the time it arrives, nobody else.
        if (Math.random() < 0.1 && r.seekerId !== p.id) refuse(p, 'game:guess', { accusedId: any(r.seats), turn: r.turn }, 'a guess while the cards were being looked at');
        return;
      }
      const turn = `${r.number}.${r.turn}`;
      if (r.seekerId === p.id && p.acted !== turn) {
        p.acted = turn;
        if (misses && !p.slow && Math.random() < misses) { p.slow = true; count.missed++; return; } // never twice in a row: that would count as gone
        p.slow = false;
        const truth = room.round?.hands ?? {};
        const right = r.candidates.find((id) => truth[id] === r.targetRole);
        const accusedId = first?.(p, r, truth) ?? (Math.random() < clever ? right : any(r.candidates)) ?? any(r.candidates);
        const dice = Math.random();
        const cannot = r.seats.filter((id) => !r.candidates.includes(id));
        if (dice < 0.3) refuse(p, 'game:guess', { accusedId: any(cannot), turn: r.turn }, 'somebody who can’t be chosen was accused');
        if (dice > 0.9) refuse(p, 'game:guess', { accusedId, turn: r.turn - 1 }, 'a tap for an earlier turn counted');
        if (dice > 0.8) refuse(p, 'game:guess', { accusedId: 999999, turn: r.turn }, 'a stranger was accused');
        const tapped = p.emit('game:guess', { accusedId, turn: r.turn });
        tapped.then((a) => {
          if (a.ok) { count.taps++; return; }
          if (!clock && !leavers.length && !away) wrong.push(`${accusedId} was refused: ${a.error}`);
          // The player they pointed at has just left: they look again and point at somebody else.
          if (p.state?.round && `${p.state.round.number}.${p.state.round.turn}` === turn) { p.acted = ''; p.again = true; p.told?.(p.state); }
        });
        if (dice < 0.2) {
          // If the first tap was at somebody who has just left, it didn't count, and this one may.
          Promise.all([tapped, p.emit('game:guess', { accusedId: any(r.candidates), turn: r.turn })]).then(([a, b]) => { if (!b.ok) count.refused++; else if (a.ok) wrong.push('two taps in the same turn counted'); });
        }
      } else if (r.seekerId !== p.id && Math.random() < 0.1) refuse(p, 'game:guess', { accusedId: any(r.seats), turn: r.turn }, 'somebody guessed out of turn');
    };
  }

  const started = Date.now();
  await refuse(people[1], 'game:start', {}, 'somebody who isn’t the host started the game');
  const go = await host.emit('game:start');
  assert.ok(go.ok, go.error);
  const here = () => people.filter((p) => !gone.has(p));
  await until(() => here().every((p) => p.state?.status === 'finished'), 'for the end of the game', 60_000);
  const ms = Date.now() - started;
  await new Promise((r) => { setTimeout(r, 5); });
  for (const p of people) Object.assign(p, { told: null, out: null });
  assert.deepEqual([...new Set(wrong)], []);

  // Every phone was told its own card and nobody else's. Together they are the deal.
  const cards = (number, moves) => {
    const at = people.map((p) => p.seen.find((m) => m.round?.number === number && m.round.moves === moves));
    const has = Object.fromEntries(people.map((p, i) => [p.id, at[i]?.round.myRole ?? null]).filter(([, role]) => role !== null));
    const table = at.find(Boolean)?.round;
    const absent = table?.seats.filter((id) => !(id in has)) ?? [];
    // A phone without a connection misses it: then its card is the one that nobody else has.
    if (absent.length === 1) has[absent[0]] = table.deck.findIndex((_, i) => !table.gone.includes(i) && !Object.values(has).includes(i));
    if (table && absent.length < 2) return has;
    return Object.fromEntries(people.map((p) => [p.id, p.seen.find((m) => m.round?.number === number && m.round.moves >= moves)?.round.myRole ?? null]).filter(([, role]) => role !== null));
  };
  const referee = new RajaReferee({ seats: people.map((p) => p.id), config: room.game.config, cards });
  const [one] = here().filter((p) => p !== away?.gone); // the referee follows a phone that was there all the time
  referee.follow(one.seen);
  let moments = 0;
  for (const p of people) moments += referee.saw(p.id, p.seen);
  for (const p of here()) if (p !== away?.gone) assert.equal(new Set(p.seen.map((m) => `${m.round?.number} ${m.round?.moves} ${m.status}`)).size, new Set(one.seen.map((m) => `${m.round?.number} ${m.round?.moves} ${m.status}`)).size, 'everybody saw every step');
  assert.deepEqual(room.game.totals, referee.total, 'the money on the server');

  const who = (id) => people.findIndex((p) => p.id === id) + 1;
  const { standings } = one.state.game;
  const guesses = referee.lines.filter((l) => !l.late);
  const entry = {
    game: 'raja', where: 'online', players: n, rules: { ...config, roles: undefined, ...(clock && { turnSeconds: clock }) }, rematch: Boolean(rematch), ms, rounds: referee.rounds.length, guesses: guesses.length, right: guesses.filter((l) => l.right).length, late: referee.lines.filter((l) => l.late).length,
    refused: count.refused, moments, leavers: [...leavers, ...(away && !away.ms ? [away] : [])].filter((l) => l.gone).map((l) => who(l.gone.id)), away: away?.ms ? who(away.gone?.id) : null, reason: one.state.game.endReason ?? 'rounds', winners: standings.filter((s) => s.rank === 1).map((s) => who(s.userId)),
    log: referee.rounds.map((h) => ({ round: h.number, results: h.results.map((r) => ({ player: who(r.userId), role: r.roleName, earned: r.earned, penalty: r.penalty, zero: r.forfeit })) })), totals: Object.fromEntries(Object.entries(referee.total).map(([id, x]) => [who(Number(id)), x])),
  };
  log.push(entry);
  if (process.env.ROUND_SHOW) console.log(`raja ${n} players ${JSON.stringify({ ...entry.rules })}${rematch ? ' again' : ''}: ${entry.rounds} rounds, ${entry.guesses} guesses, ${entry.right} right, ${entry.late} late, ${entry.refused} refused, ${ms} ms, won by ${entry.winners}, left ${entry.leavers}`);
  return { ...entry, room, code, referee, one, standings };
}
const goHome = async (people) => {
  for (const p of people) {
    if (!p.socket.connected) await p.join();
    await p.emit('room:leave');
    free.push(p);
  }
};

describe('Raja Rani, move by move', { concurrency: 4 }, () => {
  for (const n of [3, 4, 5, 6, 7, 8, 9, 10]) {
    test(`${n} players, five rounds with the usual rules, and once more in the same room`, async () => {
      const people = await crowd(n);
      const first = await play(people, { config: n > 5 ? court(n) : {} });
      assert.equal(first.rounds, 5);
      const second = await play(people, { rematch: first });
      assert.equal(second.rounds, 5);
      await goHome(people);
    });
  }

  for (const wrongGuessRule of ['swap', 'reshuffle', 'penalty']) {
    for (const maxMissesPerTurn of [0, 1, 3]) {
      test(`a wrong guess: ${wrongGuessRule}, ${maxMissesPerTurn || 'no'} limit`, async () => {
        for (const n of [3, 5, 10]) {
          const people = await crowd(n);
          await play(people, { config: { ...(n > 5 && court(n)), rounds: 6, wrongGuessRule, maxMissesPerTurn, penaltyAmount: 150 }, clever: 0.15 });
          await goHome(people);
        }
      });
    }
  }

  test('own roles: other names, amounts and order, and some switched off', async () => {
    const people = await crowd(4);
    const roles = [['King', 5000], ['Spy', 0], ['Cook', 40, false], ['Queen', 777], ['Knight', 300], ['Joker', 1]].map(([name, amount, enabled = true], i) => ({ id: `x${i}`, name, amount, enabled }));
    const r = await play(people, { config: { roles, maxPlayers: 5, rounds: 20 } });
    assert.equal(r.rounds, 20);
    assert.deepEqual(r.log[0].results.map((x) => x.role), ['King', 'Spy', 'Queen', 'Joker']);
    await goHome(people);
  });

  for (const wrongGuessRule of ['swap', 'reshuffle', 'penalty']) {
    test(`out of time gets nothing and shows nothing: ${wrongGuessRule}`, async () => {
      for (const n of [3, 5, 8]) {
        const people = await crowd(n);
        const r = await play(people, { config: { ...(n > 5 && court(n)), rounds: 6, wrongGuessRule }, clock: 0.12, misses: 0.6 });
        assert.ok(r.late > 0);
        await goHome(people);
      }
    });
  }

  const GOING = [
    ['the Raja leaves on their turn', 5, [{ role: 0, round: 2 }]],
    ['the Raja leaves while the cards are being looked at', 5, [{ role: 0, round: 1, phase: 'reveal' }]],
    ['the Thief leaves', 5, [{ role: 4, round: 1, move: 3 }]],
    ['the player who opened the room leaves', 5, [{ who: 0, round: 2, move: 3 }]],
    ['two leave in the same round', 6, [{ role: 1, round: 1 }, { role: 3, round: 1, move: 3 }]],
  ];
  for (const [what, n, leavers] of GOING) {
    test(what, async () => {
      for (const wrongGuessRule of ['swap', 'reshuffle', 'penalty']) {
        const people = await crowd(n);
        const r = await play(people, { config: { ...(n > 5 && court(n)), rounds: 4, wrongGuessRule }, leavers: leavers.map((l) => ({ ...l })) });
        assert.equal(r.rounds, 4);
        for (const s of r.standings.filter((x) => x.left)) assert.ok(s.rank > r.standings.filter((x) => !x.left).length, 'whoever left comes after everybody who stayed');
        await goHome(people);
      }
    });
  }

  test('the wanted player leaves after somebody else was ruled out: the hunt goes on, and can be won', async () => {
    for (let i = 0; i < 6; i++) {
      const people = await crowd(5);
      // The Raja points at the Mandri, who isn't the Rani. Then the Rani leaves, and now it is the Mandri who is wanted.
      const first = (p, r, truth) => (r.number === 1 && r.myRole === 0 && !r.cleared.length && !r.gone.length ? r.candidates.find((id) => truth[id] === 2) : null);
      const r = await play(people, { config: { rounds: 2, wrongGuessRule: 'penalty', maxMissesPerTurn: 0 }, leavers: [{ role: 1, round: 1, move: 3 }], first, clever: 0 });
      assert.equal(r.rounds, 2);
      await goHome(people);
    }
  });

  test('whoever has the most money leaves in the last round: the winner is somebody who stayed', async () => {
    for (const n of [4, 5]) {
      const people = await crowd(n);
      const r = await play(people, { config: { rounds: 5 }, leavers: [{ richest: true, round: 5 }] });
      const [first, ...rest] = r.standings;
      const left = rest.at(-1);
      assert.deepEqual([first.left, left.left, left.rank], [false, true, n], 'the one who left comes last, with their money');
      assert.equal(left.total, r.referee.total[left.userId]);
      assert.ok(!r.winners.includes(people.findIndex((p) => p.id === left.userId) + 1));
      await goHome(people);
    }
  });

  test('too few left: the game ends with the money so far', async () => {
    const people = await crowd(3);
    const r = await play(people, { config: { rounds: 5 }, leavers: [{ who: 1, round: 3 }] });
    assert.equal(r.rounds, 2);
    assert.match(r.reason, /Not enough players/);
    assert.equal(r.standings.at(-1).userId, people[1].id);
    await goHome(people);
  });

  test('a broken connection: the game waits, and whoever comes back in time has the same card', async () => {
    for (const role of [0, 1, 4]) {
      const people = await crowd(5);
      const r = await play(people, { config: { rounds: 2 }, away: { role, round: 1, ms: 120 } });
      assert.equal(r.rounds, 2);
      assert.deepEqual(r.leavers, []);
      assert.ok(people.every((p) => p.state.status === 'finished'));
      await goHome(people);
    }
  });

  test('a broken connection for too long: nobody guesses for them, and they are out', async () => {
    for (const role of [0, 2]) {
      const people = await crowd(5);
      const away = { role, round: 1, ms: 0 };
      const r = await play(people, { config: { rounds: 2 }, away });
      assert.deepEqual(r.leavers, [people.indexOf(away.gone) + 1]);
      assert.equal(r.standings.at(-1).userId, away.gone.id);
      await goHome(people);
    }
  });
});
