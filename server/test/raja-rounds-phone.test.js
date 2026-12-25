// Raja Rani without a server, move by move: whole games on one phone that is passed around, and against the computer,
// played by the app's own code (mobile/src/state/localGame.js and games/raja-rani/computer). The same independent referee
// as in raja-rounds.test.js works out every move by itself. ROUND_LOG_RAJA_PHONE=<file> writes everything down.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';
import { RajaReferee, told } from './referee-raja.js';

const opts = { skip: missing };
const ME = 1; // the person, in a game against computers
const owner = { id: 7, name: 'Anbu' };
const log = [];
let dir, repo, game, view, usual, solo;

before(async () => {
  if (missing) return;
  dir = fs.mkdtempSync(join(tmpdir(), 'phone-raja-rounds-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  repo = await import(app('db/repo.js'));
  game = await import(app('state/localGame.js'));
  ({ viewRound: view } = await import(app('game/engine.js')));
  ({ defaultConfig: usual } = (await import(app('lib/localMeta.js'))).localMeta);
  ({ solo } = await import(app('games/raja-rani/computer/match.js')));
  Object.assign(solo.times, { factor: 0.0002, wait: () => 0 });
});
after(() => {
  if (process.env.ROUND_LOG_RAJA_PHONE) fs.writeFileSync(process.env.ROUND_LOG_RAJA_PHONE, JSON.stringify(log));
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});
const breath = () => new Promise((r) => { setImmediate(r); });
const any = (list) => list[Math.floor(Math.random() * list.length)];

function note(referee, seats, more) {
  const at = (id) => seats.indexOf(id) + 1;
  const guesses = referee.lines.filter((l) => !l.late);
  log.push({ game: 'raja', players: seats.length, rounds: referee.rounds.length, guesses: guesses.length, right: guesses.filter((l) => l.right).length, late: referee.lines.length - guesses.length, ...more,
    lines: referee.lines.filter((l) => l.round === 1).map((l) => ({ hunter: at(l.hunter), role: l.role, wanted: l.wanted, accused: l.accused && at(l.accused), right: l.right, late: l.late })), roles: referee.config.roles.filter((x) => x.enabled !== false).map((x) => x.name),
    log: referee.rounds.map((h) => ({ round: h.number, results: h.results.map((r) => ({ player: at(r.userId), role: r.roleName, earned: r.earned, penalty: r.penalty, zero: r.forfeit })) })) });
}

/* ---------- one phone, passed around */

async function pass(n, { late = 0, breaks = 0, ...change } = {}) {
  const people = await Promise.all(Array.from({ length: n }, (_, i) => repo.addPlayer(`Raja ${n} ${i}`)));
  await game.startGame(people, { ...usual, turnSeconds: 0, ...change });
  const seats = people.map((p) => p.id);
  const seen = [];
  const hands = new Map(); // round/moves → who has which card
  let last = null;
  let pauses = 0;
  let refused = 0;
  /** The table as whoever has the phone sees it, in the form the referee knows. The phone's players are texts there. */
  const look = () => {
    const s = game.getLocalGame();
    if (s === last) return s;
    last = s;
    const number = (x) => JSON.parse(JSON.stringify(x), (k, v) => (['userId', 'seekerId', 'accusedId', 'newSeekerId'].includes(k) && typeof v === 'string' ? Number(v) : v));
    const r = number(view(s.round, s.round.seekerId ?? s.players[0].userId));
    const m = told({ status: { final: 'finished', roundEnd: 'round_end' }[s.stage] ?? 'playing', players: s.players.map((p) => ({ userId: Number(p.userId) })), game: number({ totals: s.totals, history: s.history, standings: s.standings, totalRounds: s.totalRounds, endReason: s.endReason }), round: { ...r, seats: r.seats.map(Number), cleared: r.cleared.map(Number), candidates: r.candidates.map(Number) } });
    seen.push(m);
    const at = `${m.round.number}/${m.round.moves}`;
    if (!hands.has(at)) hands.set(at, Object.fromEntries(Object.entries(s.round.hands).map(([id, role]) => [Number(id), role])));
    return s;
  };
  for (let i = 0; look().stage !== 'final'; i++) {
    assert.ok(i < 20_000, 'the game goes on');
    const s = game.getLocalGame();
    if (breaks && s.stage !== 'final' && Math.random() < breaks) {
      // The app is closed in the middle of the game and opened again.
      pauses++;
      await new Promise((r) => { setTimeout(r, 8); }); // it is saved after every move
      const before = JSON.stringify({ ...s, round: { ...s.round, turnDeadline: null } });
      game.closeGame();
      await game.resumeGame();
      const now = game.getLocalGame();
      assert.equal(JSON.stringify({ ...now, round: { ...now.round, turnDeadline: null } }), before, 'everything is as it was');
      last = now;
      continue;
    }
    if (s.stage === 'deal') { for (const p of s.players) game.markSeen(p.userId); continue; }
    if (s.stage === 'roundEnd') { game.nextRound(); continue; }
    const { round } = s;
    if (Math.random() < late) { game.timeOut(); continue; }
    if (!(round.seekerId in round.revealed)) { game.itsMe(); continue; }
    const { candidates } = view(round, round.seekerId);
    const cannot = round.seats.filter((id) => !candidates.includes(id));
    refused++;
    assert.throws(() => game.guess(any(cannot), round.turn), /cannot pick/);
    game.guess(any(candidates), round.turn);
    look();
    refused++;
    assert.throws(() => { if (game.getLocalGame().stage !== 'play') throw new Error('already over'); game.guess(any(candidates), round.turn); }, /already over/, 'a second tap does nothing');
  }
  const { config } = game.getLocalGame();
  const cards = (round, moves) => hands.get([...hands.keys()].find((k) => { const [r, m] = k.split('/').map(Number); return r === round && m >= moves; }));
  const referee = new RajaReferee({ seats, config, cards, onePhone: true });
  referee.follow(seen);
  assert.equal(referee.rounds.length, config.rounds);
  note(referee, seats, { where: 'one phone', rules: change, moments: seen.length, refused, pauses });
  game.closeGame();
  await new Promise((r) => { setTimeout(r, 20); });
  assert.equal(await repo.activeGame(), null, 'a finished game isn’t kept');
  return { referee, pauses };
}

for (const n of [3, 4, 5]) test(`one phone: ${n} players, twenty rounds`, opts, () => pass(n, { rounds: 20 }));
for (const wrongGuessRule of ['swap', 'reshuffle', 'penalty']) {
  for (const maxMissesPerTurn of [0, 1, 3]) test(`one phone: ${wrongGuessRule}, ${maxMissesPerTurn || 'no'} limit, and a clock that runs out now and then`, opts, async () => {
    for (const n of [3, 4, 5]) await pass(n, { rounds: 10, wrongGuessRule, maxMissesPerTurn, penaltyAmount: 70, late: 0.15 });
  });
}
test('one phone: the app is closed and opened again in the middle, many times', opts, async () => { assert.ok((await pass(5, { rounds: 10, breaks: 0.2, late: 0.1 })).pauses > 0); });

/* ---------- against the computer */

async function against(count, level, { breaks = 0, skips = false, ...change } = {}) {
  const rules = { ...usual, turnSeconds: 0, rounds: 5, ...change };
  const seen = [];
  const hands = new Map();
  const { table, adapter, go, play } = solo.game;
  const wrong = [];
  let truth = null;
  const note1 = (t, match) => {
    truth = match;
    const m = told(t);
    seen.push(m);
    const at = `${m.round.number}/${m.round.moves}`;
    if (!hands.has(at)) hands.set(at, { ...match.round.hands });
  };
  solo.game.table = (x) => { const t = table(x); note1(t, x.match); return t; };
  // "Skip to the result" plays the rest at once. The screen only shows the end of it, the referee wants every step.
  const step = (what) => (m, ...x) => {
    what(m, ...x);
    if (skips) note1({ status: m.status, players: m.players, round: solo.game.view(m, ME), game: { totals: m.totals, history: m.history, standings: m.standings, totalRounds: m.config.rounds, endReason: m.endReason } }, m);
  };
  Object.assign(solo.game, { go: step(go), play: step(play) });
  const { choose } = adapter;
  const decided = [];
  let shown = null; // who has just turned out not to have the card, and which card that was
  adapter.choose = (x) => {
    const { view: v, me, legal } = x;
    const { round } = truth;
    // A computer knows its own card and what lies open, like a person.
    if (v.myRole !== round.hands[me]) wrong.push(`computer ${me} sees another card than its own`);
    if (JSON.stringify(v.revealed) !== JSON.stringify(round.revealed)) wrong.push(`computer ${me} is told more than what lies open`);
    if (JSON.stringify(v).includes('hands')) wrong.push(`computer ${me} sees all cards`);
    const may = round.seats.filter((id) => id !== me && !(id in round.revealed) && !round.cleared.includes(id));
    if (legal.join() !== may.join()) wrong.push(`computer ${me} thinks it may point at ${legal}, not ${may}`);
    const pick = choose.call(adapter, x);
    if (!may.includes(pick)) wrong.push(`computer ${me} points at ${pick}, who can’t be chosen`);
    const last = v.log.at(-1);
    shown = last?.kind === 'wrong' && last.rule === 'swap' ? last.seekerId : null;
    if (pick === shown && may.length > 1) wrong.push(`${level}: computer ${me} points at ${pick}, who has just been shown not to have the card`);
    decided.push([v.number, me, pick]);
    return pick;
  };
  let pauses = 0;
  let skipped = 0;
  try {
    await solo.start({ owner, count, level, rules });
    await solo.open({ owner: owner.id });
    for (let i = 0, turn = ''; solo.currentTable().status !== 'finished'; i++) {
      assert.ok(i < 400_000, 'the game goes on');
      const t = solo.currentTable();
      const { round } = t;
      if (t.status === 'round_end') solo.next({});
      else if (skips && t.watching && round.phase === 'seeking') {
        skipped++;
        solo.skip();
        assert.notEqual(solo.currentTable().status, 'playing', 'on to the result');
      }
      else if (breaks && Math.random() < breaks) {
        pauses++;
        await solo.settled();
        solo.close();
        await solo.open({ owner: owner.id });
        const now = solo.currentTable();
        assert.deepEqual([now.round.number, now.round.turn, now.round.myRole, now.round.revealed, now.game.totals], [round.number, round.turn, round.myRole, round.revealed, t.game.totals], 'everything is as it was');
        if (now.paused) solo.resume?.();
      } else if (round.phase === 'seeking' && round.seekerId === ME && turn !== `${round.number}.${round.turn}`) {
        turn = `${round.number}.${round.turn}`;
        assert.throws(() => solo.play({ accusedId: ME, turn: round.turn }), /cannot pick/);
        solo.play({ accusedId: any(round.candidates), turn: round.turn });
      }
      await breath();
    }
  } finally {
    Object.assign(solo.game, { table, go, play });
    adapter.choose = choose;
  }
  assert.deepEqual([...new Set(wrong)], []);
  const seats = truth.players.map((p) => p.userId);
  const cards = (round, moves) => hands.get([...hands.keys()].find((k) => { const [r, m] = k.split('/').map(Number); return r === round && m >= moves; }));
  const referee = new RajaReferee({ seats, config: truth.config, cards });
  referee.follow(seen);
  referee.saw(ME, seen);
  assert.equal(referee.rounds.length, rules.rounds);
  // What a computer decided is what was played.
  const played = referee.lines.filter((l) => l.hunter !== ME && !l.late).map((l) => `${l.round} ${l.hunter} ${l.accused}`);
  let at = -1;
  for (const d of decided) { at = played.indexOf(d.join(' '), at + 1); assert.ok(at >= 0, `computer ${d[1]} decided on ${d[2]} in round ${d[0]}`); }
  note(referee, seats, { where: 'against the computer', level, rules: change, moments: seen.length, decided: decided.length, pauses });
  await solo.settled();
  assert.equal(await repo.activeSolo(owner.id, 'raja-rani'), null);
  solo.close();
  return { referee, pauses, skipped };
}

for (const level of ['easy', 'medium', 'hard']) {
  for (const count of [2, 3, 4, 5, 6, 7, 8, 9]) test(`against ${count} computers, ${level}`, opts, () => against(count, level));
  for (const wrongGuessRule of ['swap', 'reshuffle', 'penalty']) test(`against 9 computers, ${level}, ${wrongGuessRule} without a limit: long rounds`, opts, () => against(9, level, { wrongGuessRule, maxMissesPerTurn: 0, rounds: 8 }));
  test(`against 5 computers, ${level}: found, and on to the result at once`, opts, async () => { let n = 0; for (let i = 0; i < 40 && n < 3; i++) n += (await against(5, level, { skips: true, rounds: 10 })).skipped; assert.ok(n >= 3); });
  test(`against 4 computers, ${level}: closed and opened again in the middle`, opts, async () => { assert.ok((await against(4, level, { breaks: 0.15, rounds: 8 })).pauses > 0); });
}
