// WWE Cards and Cricket Cards, round by round: whole matches over real sockets, from the deal until one player holds
// every card, with 2 to 8 people and with every rule a host can choose. An independent referee (referee.js) works out
// each round by itself and compares it with what every phone was told and with the piles on the server.
// ROUND_LOG=<file> writes down every comparison, for the test reports in docs/testing.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { writeStat } from '../src/games/cricket/formats.js';
import { BUILT_IN } from '../src/games/wwe/superstars.js';
import { Referee, WINS, compare, fairDeal, fairPlaces, strength, told } from './referee.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const quick = { dealMs: 2, revealMs: 2, cardMs: 0, graceMs: 0, hostAwayMs: 9000, backMs: 1500, lobbyBackMs: 9000 };
const TIMING = { wwe: quick, cricket: quick };
const FULL = 48; // cards in a match, unless the host chooses fewer

/** The cricketers' figures as they are printed, read from the list itself: { no: { name, ipl: {…}, odi: {…} } }. */
const PRINTED = ['matches', 'runs', 'top', 'average', 'strike', 'hundreds', 'fifties', 'wickets', 'bowling', 'economy', 'best', 'catches', 'sixes'];
const source = fs.readFileSync(new URL('../src/games/cricket/players.js', import.meta.url), 'utf8');
const rows = new Function(`return [${source.split('const PLAYERS = [')[1].split('\n];')[0]}]`)();
const figures = (row, n) => Object.fromEntries(PRINTED.slice(0, n).map((key, i) => [key, row[i + 2] ?? null]));
const cricketers = (format, n) => new Map(rows.filter((p) => p[format]).map((p) => [p.no, { name: p.name, figures: figures(p[format], n) }]));

const GAMES = {
  wwe: { title: 'WWE Cards', event: 'wwe', config: {}, set: 'Superstars', cards: new Map(BUILT_IN.cards.map((c) => [c.no, { name: c.name, figures: c.stats }])) },
  ipl: { title: 'Cricket Cards, IPL', event: 'cricket', config: { setId: 1 }, set: 'IPL', cards: cricketers('ipl', 13) },
  odi: { title: 'Cricket Cards, ODI / World Cup', event: 'cricket', config: { setId: 2 }, set: 'ODI / World Cup', cards: cricketers('odi', 12) },
};

let app, base;
const log = [];
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => {
  closeSockets();
  if (process.env.ROUND_LOG) fs.writeFileSync(process.env.ROUND_LOG, JSON.stringify(log));
  await app.close();
});

let serial = 0;
async function online(game) {
  const username = `r${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${serial}.${Math.random() * 255 | 0}` }, body: JSON.stringify({ username, password: 'secret123' }) });
  const { token, user } = await res.json();
  const p = { username, id: user.id };
  p.join = () => {
    if (p.socket && (p.socket.connected || p.socket.active)) return p.there; // they are back already, or on their way
    p.socket = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true });
    p.socket.on(`${game.event}:state`, (s) => { p.state = s; p.told?.(s); });
    p.socket.on(`${game.event}:none`, () => { p.state = null; });
    p.there = new Promise((r) => { p.socket.on('connect', r); });
    return p.there;
  };
  p.emit = (event, payload = {}) => new Promise((r) => p.socket.emit(`${game.event}:${event}`, payload, r));
  await p.join();
  return p;
}
const until = async (fn, what, ms = 60_000) => {
  for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => setTimeout(r, 3)); }
};

/** How strong a card is in each stat, from 0 to 1 among all cards: what a sensible player goes by. */
function chances(id) {
  const { cards } = GAMES[id];
  const all = [...cards.values()];
  return new Map([...cards].map(([no, card]) => [no, Object.fromEntries(Object.entries(WINS[id]).map(([stat, how]) => [stat, all.filter((c) => compare(strength(card.figures[stat], how), strength(c.figures[stat], how)) > 0).length / all.length]))]));
}

/**
 * One whole match. `config`: the host's rules. `clock`: seconds for a turn (the game allows 10 to 120; here it is much
 * quicker). `misses`: how often a player lets the clock run out, though never twice in a row. `leaver`: { who, turn }, somebody who goes in the middle.
 * `away`: { who, turn, ms }, somebody whose connection breaks and comes back after so long (0: never).
 */
async function play(id, { n, config = {}, clock, misses = 0, leaver, away, rematch = false }) {
  const game = GAMES[id];
  const chance = game.chances ??= chances(id);
  const people = game.crew.slice(0, n);
  const [host] = people;
  let { room, code } = game.table ?? {};
  if (rematch) assert.ok((await host.emit('again')).ok, 'play again');
  else {
    const made = await host.emit('create', { config: { ...game.config, ...config } });
    assert.ok(made.ok, made.error);
    ({ code } = made);
    for (const p of people.slice(1)) assert.ok((await p.emit('join', { code })).ok);
    room = app.games[game.event].rooms.rooms.get(code);
    if (clock) room.config = { ...room.config, turnSeconds: clock };
    game.table = { room, code };
  }
  await until(() => people.every((p) => p.state?.status === 'lobby' && p.state.players.length === n), 'for everybody in the lobby');
  assert.equal(people[n - 1].state.set.name, game.set);

  // The cards as they are dealt: the only thing the referee is told by the server.
  let dealt;
  let match = null;
  Object.defineProperty(room, 'match', { configurable: true, enumerable: true, get: () => match, set: (m) => { match = m; if (m) dealt = structuredClone({ seats: m.seats, decks: m.decks, pot: m.pot, first: m.callerId, cards: m.cards }); } });

  const count = { taps: 0, refused: 0 };
  const taps = new Map(); // turn → the stat that was called with a tap
  const piles = new Map(); // turn → the server's piles before it
  const wrong = [];
  const refuse = async (p, event, payload, why) => { const r = await p.emit(event, payload); count.refused++; if (r.ok) wrong.push(why); };
  for (const p of people) {
    Object.assign(p, { seen: [], acted: 0, missed: false });
    p.told = (s) => {
      const t = told(s);
      if (!t) return;
      p.seen.push(t);
      const m = s.match;
      if (m.phase === 'choose') {
        // Nothing in the message may name a card that isn't face up here. A look at some of them is enough.
        if (p.seen.length % 7 === 0 && !s.config.openCards) {
          const text = JSON.stringify(s);
          for (const c of Object.values(dealt.cards)) if (c.id !== m.cards[p.id]?.id && text.includes(`"${c.name}"`)) wrong.push(`${p.username} was sent ${c.name} without having it on top`);
        }
        if (p === leaver?.p && m.turn >= leaver.turn && !leaver.gone) { leaver.gone = true; p.emit('leave'); return; }
        if (p === away?.p && m.turn >= away.turn && !away.gone) { away.gone = true; p.socket.disconnect(); if (away.ms) setTimeout(() => p.join(), away.ms); return; }
        if (m.callerId === p.id && p.acted < m.turn) {
          p.acted = m.turn;
          if (match.turn === m.turn && match.phase === 'choose') piles.set(m.turn, structuredClone(match.decks));
          p.missed = !p.missed && Math.random() < misses; // looks out of the window; twice in a row would count as gone (absence.test.js)
          if (p.missed) return;
          const best = [...m.callable].sort((a, b) => chance.get(m.cards[p.id].no)[b] - chance.get(m.cards[p.id].no)[a]);
          const stat = Math.random() < 0.8 ? best[0] : best[Math.floor(Math.random() * best.length)];
          p.emit('pick', { stat, turn: m.turn }).then((r) => { if (r.ok) { taps.set(m.turn, stat); count.taps++; } else if (!clock && !away) wrong.push(r.error); });
          if (m.turn % 9 === 0) refuse(p, 'pick', { stat: best.at(-1), turn: m.turn }, 'a second tap in the same turn counted');
          if (m.turn % 11 === 0) refuse(p, 'pick', { stat: 'hair', turn: m.turn }, 'a stat that doesn’t exist counted');
        } else if (m.turn % 13 === 0 && m.callerId !== p.id && m.contenders.includes(p.id)) refuse(p, 'pick', { stat: Object.keys(WINS[id])[0], turn: m.turn }, 'somebody played out of turn');
      }
    };
  }
  if (leaver) leaver.p = people[leaver.who];
  if (away) away.p = people[away.who];

  const started = Date.now();
  const go = await host.emit('start');
  assert.ok(go.ok, go.error);
  const stays = people.filter((p) => p !== leaver?.p && p !== away?.p);
  await until(() => stays.every((p) => p.state?.status === 'finished'), 'for the end of the match');
  const ms = Date.now() - started;
  for (const p of people) p.told = null;
  assert.deepEqual(wrong, []);

  // The deal.
  const rules = room.config;
  assert.deepEqual(dealt.seats, people.map((p) => p.id), 'they sit in the order they came');
  assert.equal(new Set(Object.values(dealt.decks).flat()).size + dealt.pot.length, rules.cardLimit || FULL);
  fairDeal({ seats: dealt.seats, piles: dealt.decks, pot: dealt.pot, first: dealt.first, leftover: rules.leftover, size: rules.cardLimit || FULL });
  // Every card is one of this game and format, with the figures that are printed for it, and no others.
  const card = (cardId) => game.cards.get(dealt.cards[cardId].no);
  for (const c of Object.values(dealt.cards)) {
    const printed = card(c.id);
    assert.equal(c.name, printed?.name, `${c.name} belongs to ${game.title}`);
    assert.deepEqual(Object.keys(c.stats).sort(), Object.keys(printed.figures).sort(), `${c.name}: the stats of ${game.title}`);
    if (id !== 'wwe') assert.equal(c.art.format, id);
    for (const a of room.set.attributes) {
      const text = id === 'wwe' ? c.stats[a.key] : writeStat(a, c.stats[a.key]) || null;
      const raw = printed.figures[a.key];
      assert.equal(text, a.format === 'decimal' && raw !== null ? Number(raw).toFixed(2) : id === 'wwe' ? raw : raw === null ? null : String(raw), `${c.name}, ${a.name}`);
    }
  }
  assert.deepEqual(room.set.attributes.map((a) => a.key), Object.keys(WINS[id]), 'the stats that are played, in the order they are printed');

  // The match, step by step, then what every other phone was told.
  const referee = new Referee({ seats: dealt.seats, piles: dealt.decks, pot: dealt.pot, first: dealt.first, card, wins: WINS[id], rules });
  referee.follow(stays[0].seen);
  let moments = 0;
  for (const p of people) moments += referee.saw(p.id, p.seen);
  for (const p of stays) assert.equal(new Set(p.seen.map((m) => `${m.turn} ${m.phase}`)).size, new Set(stays[0].seen.map((m) => `${m.turn} ${m.phase}`)).size, 'everybody saw every step');
  for (const [turn, decks] of piles) {
    const at = [...referee.moments].find(([k]) => k.startsWith(`${turn} choose`))?.[1];
    assert.deepEqual(decks, at.piles, `turn ${turn}: the piles on the server, card by card`);
  }
  assert.deepEqual(match.decks, referee.piles, 'the piles at the end');
  // A tap before the time was up counted; the clock only played where nobody had tapped.
  for (const l of referee.lines) {
    if (l.cause === 'player') assert.equal(taps.get(l.turn), l.stat, `turn ${l.turn}: the stat that was tapped`);
    else if (l.cause === 'timeout') assert.ok(!taps.has(l.turn), `turn ${l.turn}: nobody had tapped`);
  }
  // The clock is the same on every phone: a full turn from the moment it opened.
  for (const p of people) for (const m of p.seen) if (m.phase === 'choose' && m.deadline) assert.ok(Math.abs(m.deadline - m.opened - rules.turnSeconds * 1000) < 1.5, 'the clock runs for a whole turn');
  const { result } = match;
  fairPlaces(result, referee);
  if (!rules.maxRounds && !leaver && !(away && !away.ms)) {
    assert.equal(result.reason, 'all_cards');
    assert.equal(referee.has(result.winnerId), rules.cardLimit || FULL, 'the winner has every card');
  }
  for (const p of stays) assert.deepEqual(p.state.match.result, JSON.parse(JSON.stringify(result)), 'everybody sees the same final table');

  const lines = referee.lines;
  const name = (x) => people.find((p) => p.id === x)?.username ?? null;
  const entry = {
    game: id, where: 'online', players: n, rules: { ...config, ...(clock && { turnSeconds: clock }) }, rematch, ms, rounds: lines.at(-1).round, comparisons: lines.length,
    ties: lines.filter((l) => l.winner === null).length, clock: lines.filter((l) => l.cause === 'timeout').length, skipped: match.turn - lines.length,
    refused: count.refused, moments, leaver: leaver ? leaver.who + 1 : away && !away.ms ? away.who + 1 : null, away: away?.ms ? away.who + 1 : null, reason: result.reason, winner: people.findIndex((p) => p.id === result.winnerId) + 1, out: referee.out.map((o) => people.findIndex((p) => p.id === o.id) + 1),
    lines: lines.map((l) => ({ ...l, caller: people.findIndex((p) => p.id === l.caller) + 1, winner: l.winner === null ? null : people.findIndex((p) => p.id === l.winner) + 1, plays: l.plays.map((x) => ({ ...x, id: people.findIndex((p) => p.id === x.id) + 1 })), counts: people.map((p) => l.counts[p.id]) })),
  };
  log.push(entry);
  if (process.env.ROUND_SHOW) console.log(`${id} ${n} players ${JSON.stringify(entry.rules)}: ${entry.rounds} rounds, ${entry.comparisons} comparisons, ${entry.ties} ties, ${entry.clock} by the clock, ${ms} ms, winner ${name(result.winnerId)}`);
  return entry;
}
async function leaveAll(id) {
  for (const p of GAMES[id].crew) {
    if (!p.socket.connected) await p.join();
    await p.emit('leave');
  }
  await until(() => GAMES[id].crew.every((p) => !p.state), 'until the room is empty');
}

/* ---------- the matches */

const RULES = [
  ['when nobody taps, the clock picks a stat', { n: 4, config: { cardLimit: 32 }, clock: 0.02, misses: 0.6 }],
  ['out of time, the turn is lost', { n: 3, config: { timeoutRule: 'pass', cardLimit: 30 }, clock: 0.02, misses: 0.7 }],
  ['out of time, the card is lost', { n: 5, config: { timeoutRule: 'forfeit', cardLimit: 40 }, clock: 0.02, misses: 0.5 }],
  ['a tie: the same stat on the next card', { n: 4, config: { tieRule: 'same' } }],
  ['a tie: only the tied players go on', { n: 6, config: { tieRule: 'tied' } }],
  ['the turn goes round the table', { n: 3, config: { nextTurn: 'rotate' } }],
  ['the cards left over go to the pot', { n: 7, config: { leftover: 'pot' } }],
  ['a round limit: most cards wins', { n: 4, config: { maxRounds: 12 } }],
  ['a small deck with open cards', { n: 3, config: { cardLimit: 14, openCards: true } }],
  ['somebody leaves in the middle', { n: 5, leaver: { who: 2, turn: 6 } }],
  ['the player who opened the room leaves in the middle', { n: 4, leaver: { who: 0, turn: 5 } }],
  ['a broken connection: the match waits, and they go on with the same cards', { n: 4, away: { who: 1, turn: 4, ms: 120 } }],
  ['the host’s connection breaks and comes back', { n: 3, away: { who: 0, turn: 3, ms: 120 } }],
  ['a broken connection for too long: nobody plays for them, and they are out', { n: 4, away: { who: 2, turn: 5, ms: 0 } }],
];

describe('round by round', { concurrency: 3 }, () => {
  for (const [id, game] of Object.entries(GAMES)) {
    describe(game.title, { concurrency: 1 }, () => {
      before(async () => { game.crew = await Promise.all(Array.from({ length: 8 }, () => online(game))); });
      for (const n of [2, 3, 4, 5, 6, 7, 8]) {
        test(`${game.title}: ${n} players until one has every card, and once more in the same room`, async () => {
          await play(id, { n });
          await play(id, { n, rematch: true });
          await leaveAll(id);
        });
      }
      for (const [what, options] of RULES) {
        test(`${game.title}: ${what}`, async () => {
          const { clock, skipped, reason, lines, out } = await play(id, structuredClone(options));
          const { timeoutRule, maxRounds } = options.config ?? {};
          if (options.misses) assert.ok(timeoutRule ? skipped > 0 : clock > 0, 'the time ran out now and then');
          if (maxRounds) assert.deepEqual([reason, lines.at(-1).round], ['round_limit', maxRounds]);
          if (options.leaver) assert.ok(out.includes(options.leaver.who + 1));
          if (options.away && !options.away.ms) assert.ok(out.includes(options.away.who + 1));
          if (options.away && !options.clock) assert.equal(clock, 0, 'nothing was called for anybody');
          await leaveAll(id);
        });
      }
    });
  }
});
