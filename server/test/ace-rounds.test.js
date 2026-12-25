// Ace in Cards, card by card: whole matches over real sockets with 2 to 8 people and with every rule a host can
// choose. An independent referee (referee-ace.js) works out every turn by itself and compares it with what every phone
// was told. In between the players try what isn't allowed. ROUND_LOG_ACE=<file> writes everything down for the report.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { penaltyFor } from '../src/games/ace/penalty.js';
import { AceReferee, costs, mayPlay, told } from './referee-ace.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const TIMING = { ace: { dealMs: 2, outMs: 1, cutMs: 1, resultMs: 4, graceMs: 0, backMs: 1500, lobbyBackMs: 9000, hostAwayMs: 9000 } };
let app, base;
const log = [];
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => {
  if (process.env.ROUND_LOG_ACE) fs.writeFileSync(process.env.ROUND_LOG_ACE, JSON.stringify(log));
  closeSockets();
  await app.close();
});

let serial = 0;
async function person() {
  const username = `a${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.8.${serial}.${Math.random() * 255 | 0}` }, body: JSON.stringify({ username, password: 'secret12' }) });
  const { token, user } = await res.json();
  const p = { username, id: user.id, token };
  p.join = () => {
    if (p.socket && (p.socket.connected || p.socket.active)) return p.there; // they are back already, or on their way
    p.socket = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true });
    p.socket.on('ace:state', (s) => { p.state = s; p.told?.(s); });
    p.socket.on('ace:none', () => { p.state = null; p.out?.(); });
    p.there = new Promise((r) => { p.socket.on('connect', r); });
    return p.there;
  };
  p.emit = (event, payload = {}) => new Promise((r) => { p.socket.emit(`ace:${event}`, payload, r); });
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
 * One whole match. `config`: the host's rules. `clock`: seconds for a turn (the game allows 10 to 120; here it is much
 * quicker). `misses`: how often somebody lets the clock run out, never twice in a row. `leavers`: [{ who, turn }], who
 * go in the middle. `away`: { who, turn, ms }, somebody whose connection breaks and comes back after so long (0: never).
 */
async function play(people, { config = {}, clock, misses = 0, leavers = [], away, rematch } = {}) {
  const n = people.length;
  const [host] = people;
  let { room, code } = rematch ?? {};
  if (rematch) assert.ok((await host.emit('again')).ok, 'play again');
  else {
    const made = await host.emit('create', { config: { maxPlayers: 8, ...config } });
    assert.ok(made.ok, made.error);
    ({ code } = made);
    for (const p of people.slice(1)) assert.ok((await p.emit('join', { code })).ok);
    room = app.games.ace.rooms.rooms.get(code);
    if (clock) room.config = { ...room.config, turnSeconds: clock };
  }
  await until(() => people.every((p) => p.state?.status === 'lobby' && p.state.players.length === n), 'for everybody in the lobby');

  const count = { taps: 0, refused: 0, missed: 0, next: 0 };
  const wrong = [];
  const by = new Map(); // turn → who tapped which card
  /** Something that isn't allowed: it has to be refused, and nothing may change (the referee would notice). */
  const refuse = async (p, event, payload, why) => { const r = await p.emit(event, payload); count.refused++; if (r.ok || !r.error) wrong.push(why); };
  const gone = new Set();
  const staying = () => people.filter((p, i) => !leavers.some((l) => l.who === i) && !(away?.who === i) && !gone.has(p));
  for (const p of people) {
    // On a busy computer a player may be too slow twice in a row. Then they count as gone, as the rules say.
    Object.assign(p, { seen: [], acted: -1, missed: false, out: () => { gone.add(p); } });
    p.told = (s) => {
      const t = told(s);
      if (!t) return;
      p.seen.push(t);
      const m = s.match;
      const out = leavers.find((l) => people[l.who] === p && !l.gone && m.turn >= l.turn && m.phase !== 'done');
      if (out) { out.gone = true; p.emit('leave'); return; }
      if (away && people[away.who] === p && !away.gone && m.turn >= away.turn && m.phase === 'play') {
        away.gone = Date.now();
        p.socket.disconnect();
        if (away.ms) setTimeout(() => p.join(), away.ms);
        return;
      }
      if (m.phase === 'result' && p === host && !m.log.at(-1).ends && Math.random() < 0.5 && p.acted !== m.turn) {
        p.acted = m.turn;
        p.emit('next', { turn: m.turn }).then((r) => { if (r.ok) count.next++; }); // the clock may have been first
        p.emit('next', { turn: m.turn }).then((r) => { if (r.ok) wrong.push('a second tap on Next skipped a round'); });
        if (n > 1) refuse(people[1], 'next', { turn: m.turn }, 'somebody who isn’t the host went on to the next round');
      }
      if (m.phase !== 'play') return;
      const can = mayPlay(m.hand, m.table.map((x) => ({ card: x.card })), m.pile);
      if (m.turnId === p.id && p.acted < m.turn) {
        p.acted = m.turn;
        p.missed = !p.missed && Math.random() < misses; // looks out of the window; twice in a row would count as gone
        if (p.missed) { count.missed++; return; }
        const { turn } = m;
        const try_ = Math.random();
        const cannot = m.hand.filter((x) => !can.includes(x));
        if (cannot.length && try_ < 0.3) refuse(p, 'play', { card: any(cannot), turn }, 'a card that may not be played now was played');
        if (try_ > 0.92) refuse(p, 'play', { card: 'AS', turn: turn - 1 }, 'a tap for an earlier turn counted');
        if (try_ > 0.85 && m.table.length) refuse(p, 'play', { card: any(m.table).card, turn }, 'a card that lies on the table was played');
        const card = any(can);
        p.emit('play', { card, turn }).then((r) => { if (r.ok) { count.taps++; by.set(turn, { id: p.id, card }); } else if (!clock && !leavers.length && !away) wrong.push(`${card} was refused: ${r.error}`); });
        if (try_ < 0.15) refuse(p, 'play', { card: any(m.hand), turn }, 'a second tap in the same turn counted');
      } else if (Math.random() < 0.03 && m.hand.length) refuse(p, 'play', { card: any(m.hand), turn: m.turn }, 'somebody played out of turn');
    };
  }

  const started = Date.now();
  if (n > 1) await refuse(people[1], 'start', {}, 'somebody who isn’t the host started the match');
  const go = await host.emit('start');
  assert.ok(go.ok, go.error);
  await until(() => staying().every((p) => p.state?.status === 'finished'), 'for the end of the match', 60_000);
  const stays = staying();
  const ms = Date.now() - started;
  await new Promise((r) => { setTimeout(r, 5); });
  for (const p of people) Object.assign(p, { told: null, out: null });
  assert.deepEqual([...new Set(wrong)], []);

  // The hands as they were dealt: every phone was shown its own, and only its own.
  const seats = people.map((p) => p.id);
  const dealt = (round) => Object.fromEntries(people.map((p) => [p.id, p.seen.find((m) => m.round === round && m.phase === 'deal')?.hand ?? []]));
  assert.deepEqual(stays[0].seen.find((m) => m.round === 1) && room.match.seats, seats, 'they sit in the order they came');
  const referee = new AceReferee({ seats, rules: room.config, hands: dealt });
  referee.follow(stays[0].seen);
  let moments = 0;
  for (const p of people) {
    assert.ok(p.seen.every((m) => Array.isArray(m.hand)));
    moments += referee.saw(p.id, p.seen);
  }
  for (const p of stays) assert.equal(new Set(p.seen.map((m) => `${m.turn} ${m.phase}`)).size, new Set(stays[0].seen.map((m) => `${m.turn} ${m.phase}`)).size, 'everybody saw every step');
  // A tap before the time was up counted, with exactly that card.
  const played = new Map(stays[0].seen.filter((m) => m.table.length).map((m) => [m.table.at(-1).card + m.round + '/' + m.lap, m.table.at(-1).userId]));
  for (const [turn, { id, card }] of by) {
    const at = stays[0].seen.find((m) => m.turn >= turn && m.table.some((x) => x.card === card && x.userId === id));
    assert.ok(at, `turn ${turn}: ${card} was tapped and accepted, and lies on the table`);
  }
  assert.ok(played.size > 0);
  for (const p of people) for (const m of p.seen) if (m.phase === 'play' && m.deadline) assert.ok(Math.abs(m.deadline - m.opened - room.config.turnSeconds * 1000) < 1.5, 'the clock runs for a whole turn');
  assert.equal(new Set(referee.log.map((x) => x.round)).size, referee.log.length, 'one penalty card for every round');

  const who = (id) => (id === null ? null : seats.indexOf(id) + 1);
  const cuts = referee.lines.filter((l) => l.kind === 'cut').length;
  const entry = {
    game: 'ace', where: 'online', players: n, rules: { ...config, ...(clock && { turnSeconds: clock }) }, rematch: Boolean(rematch), ms, rounds: referee.log.length, laps: referee.lines.length, cards: referee.lines.reduce((x, l) => x + l.cards.length, 0), cuts,
    taps: count.taps, missed: count.missed, refused: count.refused, moments, leavers: leavers.map((l) => l.who + 1), away: away ? { who: away.who + 1, ms: away.ms } : null, reason: referee.result.reason, winners: referee.result.winnerIds.map(who),
    log: referee.log.map((x) => ({ round: x.round, penalty: costs(x.round), winner: who(x.winnerId), loser: who(x.loserId), order: x.order.map(who), laps: x.laps, out: x.out, ends: x.ends })),
  };
  log.push(entry);
  if (process.env.ROUND_SHOW) console.log(`ace ${n} players ${JSON.stringify(entry.rules)}${rematch ? ' again' : ''}: ${entry.rounds} rounds, ${entry.cards} cards, ${cuts} cuts, ${entry.refused} refused, ${ms} ms, ${entry.reason}, won by ${entry.winners}`);
  return { ...entry, room, code, referee, seen: stays[0].seen };
}
const goHome = async (people) => {
  for (const p of people) {
    if (!p.socket.connected) await p.join();
    await p.emit('leave');
    free.push(p);
  }
};

describe('Ace in Cards, card by card', { concurrency: 4 }, () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    test(`${n} players, four rounds, and once more in the same room`, async () => {
      const people = await crowd(n);
      const first = await play(people);
      assert.equal(first.rounds, 4);
      assert.equal(first.reason, 'rounds');
      const second = await play(people, { rematch: first });
      assert.equal(second.rounds, 4);
      await goHome(people);
    });
  }

  test('all 52 rounds: every penalty card is given once, in the fixed order', async () => {
    const people = await crowd(3);
    const { referee } = await play(people, { config: { rounds: 52 } });
    assert.deepEqual(referee.log.map((x) => costs(x.round)).slice(0, 12), ['AS', 'AC', 'AD', 'AH', 'KS', 'KC', 'KD', 'KH', 'QS', 'QC', 'QD', 'QH']);
    assert.equal(new Set(referee.log.map((x) => costs(x.round))).size, 52);
    for (const { round } of referee.log) assert.equal(penaltyFor(round), costs(round));
    await goHome(people);
  });

  const LIMITS = [
    ['one card puts a player out', 5, { rounds: 20, limit: 'cards', limitCards: 1 }, 'last_player'],
    ['two cards put a player out', 4, { rounds: 40, limit: 'cards', limitCards: 2 }, 'last_player'],
    ['three cards end the match', 4, { rounds: 40, limit: 'cards', limitCards: 3, atLimit: 'end' }, 'limit'],
    ['two of a kind put a player out', 4, { rounds: 52, limit: 'set', limitSet: 'pair' }, null],
    ['three of a kind end the match', 2, { rounds: 52, limit: 'set', limitSet: 'three', atLimit: 'end' }, null],
    ['four of a kind end the match', 2, { rounds: 30, limit: 'set', limitSet: 'four', atLimit: 'end' }, null],
    ['two of the same suit put a player out', 5, { rounds: 52, limit: 'set', limitSet: 'suit' }, 'last_player'],
    ['one of every suit ends the match', 3, { rounds: 52, limit: 'set', limitSet: 'every', atLimit: 'end' }, null],
  ];
  for (const [what, n, config, reason] of LIMITS) {
    test(`the host’s limit: ${what}`, async () => {
      const people = await crowd(n);
      const r = await play(people, { config });
      if (reason) assert.equal(r.reason, reason);
      else assert.ok(['limit', 'last_player', 'rounds'].includes(r.reason));
      await goHome(people);
    });
  }

  test('the clock plays a card that is allowed when somebody is too slow', async () => {
    const people = await crowd(4);
    const r = await play(people, { config: { rounds: 2 }, clock: 0.04, misses: 0.2 });
    assert.ok(r.missed > 0);
    await goHome(people);
  });

  const GOING = [
    ['somebody leaves in the middle of a round', 4, [{ who: 2, turn: 40 }]],
    ['the player who opened the room leaves', 4, [{ who: 0, turn: 25 }]],
    ['two leave at the same moment', 5, [{ who: 1, turn: 33 }, { who: 3, turn: 33 }]],
    ['all but one leave', 4, [{ who: 0, turn: 20 }, { who: 2, turn: 60 }, { who: 3, turn: 90 }]],
    ['somebody leaves while the cards are dealt', 3, [{ who: 1, turn: 0 }]],
  ];
  for (const [what, n, leavers] of GOING) {
    test(what, async () => {
      for (let i = 0; i < 4; i++) {
        const people = await crowd(n);
        const r = await play(people, { leavers: leavers.map((l) => ({ ...l, turn: l.turn && l.turn + i })) });
        assert.equal(r.reason, leavers.length === n - 1 ? 'last_player' : 'rounds');
        assert.deepEqual(r.referee.gone.map((g) => g.why), leavers.map(() => 'left'));
        await goHome(people);
      }
    });
  }

  test('a broken connection: the match waits, and whoever comes back in time goes on with the same cards', async () => {
    for (const who of [0, 1, 2]) {
      const people = await crowd(3);
      const r = await play(people, { away: { who, turn: 12 + who, ms: 120 } });
      assert.equal(r.reason, 'rounds');
      assert.deepEqual(r.referee.gone, [], 'nobody was taken out');
      assert.equal(people[who].state.status, 'finished', 'they played to the end');
      await goHome(people);
    }
  });

  test('a broken connection for too long: nobody plays for them, and they are out', async () => {
    for (const who of [0, 2]) {
      const people = await crowd(4);
      const r = await play(people, { away: { who, turn: 15, ms: 0 } });
      assert.deepEqual(r.referee.gone.map((g) => [g.id, g.why]), [[people[who].id, 'left']]);
      const { seen } = r;
      const gone = seen.findIndex((m) => m.event);
      const before = seen.slice(0, gone).filter((m) => m.turnId === people[who].id && m.phase === 'play');
      assert.ok(!before.length || before.at(-1).table.every((x) => x.userId !== people[who].id), 'no card was played for them while the others waited');
      await goHome(people);
    }
  });
});
