// Paper Bingo's rules on their own: sheets, lines, turns, letters, winning, ties, leaving and privacy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, MODES, cleanName, defaultConfig, sanitizeConfig } from '../src/games/bingo/config.js';
import { advance, begin, callNumber, createMatch, endMatch, playing, remaining, removePlayer, stepMs, timeUp, viewMatch } from '../src/games/bingo/engine.js';
import { fullLines, gridFrom, isSheet, lineKind, linesOn, makeGrids, makeOther } from '../src/games/bingo/grid.js';
import { tally } from '../src/games/bingo/record.js';

const [STANDARD] = MODES;
const IN_ORDER = Array.from({ length: 25 }, (_, i) => i + 1); // 1 to 5 in the first row, and so on
const setUp = (n, config = {}, grids = {}) => {
  const ids = Array.from({ length: n }, (_, i) => 101 + i);
  const match = createMatch({ playerIds: ids, config: { ...defaultConfig(), starter: 'first', ...config } });
  ids.forEach((id, i) => { if (grids[i]) match.grids[id] = grids[i]; });
  begin(match);
  return { match, ids };
};
/** Whoever's turn it is calls the number, and the match goes on. */
const call = (match, number) => {
  const entry = callNumber(match, { userId: match.callerId, number, turn: match.turn });
  advance(match);
  return entry;
};
const refuse = (fn, message) => assert.throws(fn, (e) => { assert.match(e.message, message); assert.equal(e.expose, true); return true; });

// ---------- sheets

test('every sheet has each number from 1 to 25 exactly once, and no two are alike', () => {
  for (const n of [2, 3, 4, 5, 8]) {
    for (let i = 0; i < 40; i++) {
      const { match, ids } = setUp(n);
      const grids = ids.map((id) => match.grids[id]);
      for (const g of grids) assert.deepEqual([...g].sort((a, b) => a - b), IN_ORDER);
      assert.equal(new Set(grids.map(String)).size, n);
      assert.equal(match.mode.size, 5, 'more players never means more boxes');
    }
  }
});

test('sheets are different even if chance gives everyone the same one', () => {
  const grids = Object.values(makeGrids([1, 2, 3, 4, 5, 6, 7, 8], STANDARD, () => 0));
  assert.equal(new Set(grids.map(String)).size, 8);
  for (const g of grids) assert.deepEqual([...g].sort((a, b) => a - b), IN_ORDER);
});

test('every number can land in every box', () => {
  const seen = Array.from({ length: 25 }, () => new Set());
  for (let i = 0; i < 600; i++) Object.values(makeGrids([1, 2], STANDARD)).forEach((g) => g.forEach((n, at) => seen[at].add(n)));
  assert.ok(seen.every((s) => s.size === 25));
});

// ---------- lines

test('a 5 x 5 sheet has 12 lines: five rows, five columns and two diagonals', () => {
  const lines = linesOn(5);
  assert.equal(lines.length, 12);
  assert.deepEqual(lines.map((_, i) => lineKind(i, 5)), [...Array(5).fill('row'), ...Array(5).fill('column'), 'diagonal', 'diagonal']);
  assert.deepEqual(lines[1], [5, 6, 7, 8, 9]);
  assert.deepEqual(lines[7], [2, 7, 12, 17, 22]);
  assert.deepEqual(lines[10], [0, 6, 12, 18, 24]);
  assert.deepEqual(lines[11], [4, 8, 12, 16, 20]);
  for (const places of lines) assert.equal(new Set(places).size, 5);
});

test('each of the 12 lines counts when its five numbers are called, and not before', () => {
  linesOn(5).forEach((places, line) => {
    const numbers = places.map((i) => IN_ORDER[i]);
    assert.deepEqual(fullLines(IN_ORDER, numbers.slice(0, 4), 5), []);
    assert.deepEqual(fullLines(IN_ORDER, numbers, 5), [line]);
    const { match, ids } = setUp(2, {}, [IN_ORDER]);
    const entries = numbers.map((n) => call(match, n));
    assert.deepEqual(entries.map((e) => e.gained[ids[0]]?.length ?? 0), [0, 0, 0, 0, 1]);
    assert.deepEqual(match.lines[ids[0]], [line]);
  });
});

test('one number can complete two lines, or four at once, and each counts once', () => {
  const { match, ids } = setUp(2, {}, [IN_ORDER]);
  // Row 1 without its 1, and column 1 without its 1.
  for (const n of [2, 3, 4, 5, 6, 11, 16, 21]) call(match, n);
  assert.deepEqual(match.lines[ids[0]], []);
  assert.deepEqual(call(match, 1).gained[ids[0]], [0, 5]);
  assert.equal(viewMatch(match, ids[0]).progress[ids[0]], 2);
  call(match, 25);
  assert.equal(match.lines[ids[0]].length, 2, 'a line is not counted again later');

  // The middle number is on a row, a column and both diagonals.
  const star = [3, 8, 18, 23, 11, 12, 14, 15, 1, 7, 19, 25, 5, 9, 17, 21];
  const second = setUp(2, {}, [IN_ORDER]);
  for (const n of star) call(second.match, n);
  assert.equal(second.match.phase, 'choose');
  assert.deepEqual(call(second.match, 13).gained[second.ids[0]], [2, 7, 10, 11]);
});

// ---------- turns

test('turns go A, B, C, D and back to A, and a round is over when everyone has called', () => {
  for (const n of [2, 3, 4, 5, 8]) {
    const { match, ids } = setUp(n);
    const order = [];
    for (let i = 0; i < n * 2 && match.phase === 'choose'; i++) {
      order.push([match.callerId, match.round]);
      call(match, remaining(match)[0]);
    }
    order.forEach(([id, round], i) => assert.deepEqual([id, round], [ids[i % n], 1 + Math.floor(i / n)]));
  }
});

test('who starts is picked at random, unless the host wants the first in the list', () => {
  const first = new Set();
  for (let i = 0; i < 200; i++) first.add(createMatch({ playerIds: [1, 2, 3, 4], config: defaultConfig() }).starterId);
  assert.deepEqual([...first].sort(), [1, 2, 3, 4]);
  for (let i = 0; i < 20; i++) assert.equal(createMatch({ playerIds: [3, 2, 1], config: { ...defaultConfig(), starter: 'first' } }).starterId, 3);
});

test('only the player whose turn it is can call, once, a number that is still free', () => {
  const { match, ids: [a, b, c] } = setUp(3);
  const as = (userId, number, turn = match.turn) => () => callNumber(match, { userId, number, turn });
  refuse(as(b, 7), /not your turn/);
  refuse(as(999, 7), /not playing/);
  refuse(as(a, 7, match.turn - 1), /already over/);
  for (const bad of [0, 26, -1, 2.5, '7', null, undefined, NaN, [7], { n: 7 }]) refuse(as(a, bad), /from 1 to 25/);
  assert.equal(match.called.length, 0, 'nothing refused was called');
  as(a, 7)();
  refuse(as(a, 8), /already been called/); // a second tap in the same turn
  refuse(as(b, 8), /already been called|not your turn/);
  assert.deepEqual(match.called, [7]);
  advance(match);
  refuse(as(b, 7), /7 has already been called/);
  refuse(as(a, 8), /not your turn/);
  as(b, 8)();
  advance(match);
  assert.equal(match.callerId, c);
  assert.deepEqual(match.called, [7, 8]);
});

test('nobody can call while the sheets are handed out or a call is shown', () => {
  const match = createMatch({ playerIds: [1, 2], config: { ...defaultConfig(), starter: 'first' } });
  refuse(() => callNumber(match, { userId: 1, number: 5, turn: 0 }), /Wait/);
  begin(match);
  callNumber(match, { userId: 1, number: 5, turn: 1 });
  refuse(() => callNumber(match, { userId: 2, number: 6, turn: 2 }), /Wait/);
  refuse(() => createMatch({ playerIds: [1], config: defaultConfig() }), /at least 2/);
});

test('out of time or offline: a free number is called for that player', () => {
  const { match, ids } = setUp(2);
  for (const n of IN_ORDER.slice(0, 6)) if (match.phase === 'choose') call(match, n);
  const before = [...match.called];
  const id = match.callerId;
  timeUp(match, { cause: 'away' });
  assert.equal(match.phase, 'called');
  assert.equal(match.last.cause, 'away');
  assert.ok(!before.includes(match.last.number));
  assert.equal(match.tally[id].auto, 1);
  const { turn } = match;
  timeUp(match); // the clock and a tap at the same moment: only one of them counts
  assert.equal(match.turn, turn);
  assert.equal(match.called.length, before.length + 1);
  assert.ok(ids.includes(id));
});

// ---------- winning

// Sheets for 1, 2, 3 … called in that order. After 20 numbers the first three have four rows and nothing more.
const FIVE = [...IN_ORDER.slice(0, 20), 22, 21, 23, 24, 25]; // 21 ends a column: five lines
const FIVE_TOO = [...IN_ORDER.slice(0, 20), 22, 23, 21, 24, 25];
const SIX = IN_ORDER; // 21 ends a column and a diagonal: six lines
const SLOW = [1, 22, 2, 3, 4, 23, 5, 6, 7, 8, 9, 10, 24, 11, 12, 13, 14, 15, 16, 25, 17, 18, 19, 20, 21]; // two lines by then
/** Three players with these sheets call 1 to 21. The third one calls the 21. */
const race = (sheets, tieRule = 'shared') => {
  const { match, ids } = setUp(3, { tieRule }, sheets);
  for (let n = 1; n <= 20; n++) call(match, n);
  assert.equal(match.phase, 'choose');
  assert.equal(match.callerId, ids[2]);
  return { match, ids };
};

test('five lines cross out B, I, N, G and O, and the match ends there', () => {
  const { match, ids } = setUp(3, {}, [FIVE, SLOW, SLOW]);
  const crossed = [];
  for (let n = 1; match.phase === 'choose'; n++) {
    call(match, n);
    crossed.push(match.lines[ids[0]].length);
  }
  assert.deepEqual([4, 9, 14, 19, 20].map((i) => crossed[i]), [1, 2, 3, 4, 5]);
  assert.equal(match.phase, 'done');
  const { reason, winnerId, calls, rounds, standings } = match.result;
  assert.deepEqual([reason, winnerId, calls, rounds], ['bingo', ids[0], 21, 7]);
  assert.deepEqual(standings.map((s) => [s.userId, s.rank, s.letters]), [[ids[0], 1, 5], [ids[1], 2, 2], [ids[2], 2, 2]]);
  refuse(() => callNumber(match, { userId: match.callerId, number: 25, turn: match.turn }), /Wait/);
});

test('two players finish on the same number: they share the win, whoever has more lines', () => {
  const { match, ids: [a, b, c] } = race([FIVE, SIX, SLOW]);
  const entry = call(match, 21);
  assert.deepEqual(entry.gained, { [a]: [6], [b]: [5, 11], [c]: entry.gained[c] });
  assert.deepEqual(entry.winners, [a, b]);
  assert.equal(match.result.winnerId, null);
  assert.deepEqual([...match.result.winnerIds].sort(), [a, b]);
  const rank = Object.fromEntries(match.result.standings.map((s) => [s.userId, s.rank]));
  assert.deepEqual(rank, { [a]: 1, [b]: 1, [c]: 3 });
});

test('the host’s other tie rules: most lines, or whoever called the number', () => {
  const winners = (rule, sheets) => {
    const { match, ids } = race(sheets, rule);
    call(match, 21);
    return match.result.winnerIds.map((id) => ids.indexOf(id));
  };
  assert.deepEqual(winners('lines', [FIVE, SIX, SLOW]), [1]);
  assert.deepEqual(winners('lines', [SIX, SLOW, FIVE]), [0]);
  assert.deepEqual(winners('lines', [FIVE, FIVE_TOO, SLOW]), [0, 1], 'still equal: shared');
  assert.deepEqual(winners('caller', [SLOW, SIX, FIVE]), [2], 'the caller is one of them');
  assert.deepEqual(winners('caller', [FIVE, SIX, SLOW]), [0], 'the next one in turn after the caller');
  assert.deepEqual(winners('caller', [SLOW, SIX, SLOW]), [1], 'no tie, so no tie rule');
});

test('once somebody has won no more numbers can be called, and the win stands if they leave', () => {
  const { match, ids } = race([SLOW, SLOW, FIVE]);
  callNumber(match, { userId: ids[2], number: 21, turn: match.turn });
  removePlayer(match, ids[2]);
  removePlayer(match, ids[0]);
  for (const id of ids) refuse(() => callNumber(match, { userId: id, number: 24, turn: match.turn + 1 }), /Wait/);
  advance(match);
  assert.equal(match.result.reason, 'bingo');
  assert.equal(match.result.winnerId, ids[2]);
  assert.deepEqual(match.result.standings.map((s) => s.left), [false, false, true]);
});

// ---------- leaving and stopping

test('a player who leaves is skipped, and the last one left wins', () => {
  const { match, ids: [a, b, c] } = setUp(3);
  call(match, 1); // a
  removePlayer(match, b); // it was b's turn
  assert.equal(match.callerId, c);
  call(match, 2);
  assert.equal(match.callerId, a);
  assert.equal(match.round, 2);
  call(match, 3);
  assert.equal(match.callerId, c, 'b is skipped');
  assert.deepEqual(playing(match), [a, c]);
  removePlayer(match, a);
  assert.equal(match.phase, 'done');
  assert.equal(match.result.reason, 'last_player');
  assert.equal(match.result.winnerId, c);
  assert.deepEqual(match.result.standings.map((s) => s.left), [false, true, true]);
});

test('leaving while the pencil is spinning, or while a number is shown', () => {
  const match = createMatch({ playerIds: [1, 2, 3], config: { ...defaultConfig(), starter: 'first' } });
  removePlayer(match, 1);
  assert.equal(match.starterId, 2);
  begin(match);
  callNumber(match, { userId: 2, number: 9, turn: 1 });
  removePlayer(match, 2);
  assert.equal(match.phase, 'called', 'the number stays on screen');
  advance(match);
  assert.equal(match.result.reason, 'last_player');
  assert.equal(match.result.winnerId, 3);
});

test('stopped by the host: most lines wins, equal lines share it, and with no lines nobody wins', () => {
  const none = setUp(3);
  call(none.match, 1);
  endMatch(none.match);
  assert.deepEqual(none.match.result.winnerIds, []);
  assert.ok(none.match.result.standings.every((s) => s.rank === null));

  const one = setUp(2, {}, [IN_ORDER, [...IN_ORDER.slice(5), ...IN_ORDER.slice(0, 5)].map((_, i) => ((i * 7) % 25) + 1)]);
  for (const n of [1, 2, 3, 4, 5]) call(one.match, n);
  endMatch(one.match);
  assert.equal(one.match.result.reason, 'host');
  assert.equal(one.match.result.winnerId, one.ids[0]);

  const both = setUp(2, {}, [IN_ORDER, [...IN_ORDER.slice(5), ...IN_ORDER.slice(0, 5)]]);
  for (const n of [1, 2, 3, 4, 5]) call(both.match, n);
  endMatch(both.match);
  assert.equal(both.match.result.winnerIds.length, 2);
  assert.equal(both.match.result.winnerId, null);
});

// ---------- privacy, and what is added up

/** Every list of numbers in there as long as a sheet, or a row of one. */
const sheetsIn = (value, found = []) => {
  if (Array.isArray(value) && value.length >= 5 && value.every((x) => Number.isInteger(x))) found.push(value);
  if (value && typeof value === 'object') Object.values(value).forEach((v) => sheetsIn(v, found));
  return found;
};

test('a player is only ever sent their own sheet, and the winner’s when it is over', () => {
  for (let i = 0; i < 25; i++) {
    const { match, ids } = setUp(4);
    const look = () => {
      for (const me of [...ids, 999]) {
        const view = JSON.parse(JSON.stringify(viewMatch(match, me)));
        const winners = match.result?.winnerIds ?? [];
        const allowed = ids.filter((id) => id === me || winners.includes(id)).map((id) => String(match.grids[id]));
        for (const list of sheetsIn(view)) {
          if (String(list) === String(match.called) || String(list) === String(ids)) continue;
          assert.ok(allowed.includes(String(list)) || list.length < 25, 'someone else’s sheet');
        }
        const text = JSON.stringify({ ...view, called: null }); // the called numbers are public, and could match by chance
        for (const id of ids) if (!allowed.includes(String(match.grids[id]))) assert.ok(!text.includes(match.grids[id].slice(0, 5).join()), 'part of a hidden sheet');
        if (match.last) for (const n of Object.values(view.last.gained)) assert.equal(typeof n, 'number', 'only how many lines, not which');
        assert.equal(view.mine === null, me === 999);
      }
    };
    look();
    while (match.phase !== 'done') {
      callNumber(match, { userId: match.callerId, number: remaining(match)[i % remaining(match).length], turn: match.turn });
      look();
      advance(match);
      look();
    }
    assert.deepEqual(Object.keys(viewMatch(match, ids[0]).sheets).map(Number).sort(), [...match.result.winnerIds].sort());
  }
});

test('what a match adds to everybody’s numbers', () => {
  const { match, ids } = setUp(3);
  while (match.phase !== 'done') call(match, remaining(match)[0]);
  const { winnerIds, calls } = match.result;
  const counted = tally(match);
  assert.deepEqual(counted.map((p) => p.userId).sort(), [...ids].sort());
  for (const p of counted) {
    assert.equal(p.stats.lines, match.lines[p.userId].length);
    assert.equal(p.score, p.stats.lines);
    assert.equal(p.stats['min:wonIn'], winnerIds.includes(p.userId) ? calls : undefined);
    assert.equal(p.rank === 1, winnerIds.includes(p.userId));
  }
  assert.equal(counted.reduce((n, p) => n + p.stats.own, 0), calls, 'every number was called by somebody');
});

// ---------- all of it together

test('2,000 random matches with 2 to 8 players: every sheet is right after every call, and somebody wins', () => {
  const rules = ['shared', 'lines', 'caller'];
  const lengths = {};
  for (let i = 0; i < 2000; i++) {
    const n = 2 + (i % 7);
    const { match } = setUp(n, { tieRule: rules[i % 3], starter: i % 2 ? 'random' : 'first' });
    const goes = { calls: 0 };
    while (match.phase !== 'done') {
      if (Math.random() < 0.01) removePlayer(match, match.seats[Math.floor(Math.random() * n)]);
      if (match.phase === 'done') break;
      if (match.phase === 'choose') {
        const free = remaining(match);
        if (Math.random() < 0.2) timeUp(match);
        else callNumber(match, { userId: match.callerId, number: free[Math.floor(Math.random() * free.length)], turn: match.turn });
        goes.calls += 1;
        assert.ok(stepMs(match, { callMs: 1, lineMs: 1, winMs: 1 }) >= 1);
      }
      for (const id of playing(match)) assert.deepEqual([...match.lines[id]].sort((a, b) => a - b), fullLines(match.grids[id], match.called, 5));
      assert.equal(new Set(match.called).size, match.called.length);
      JSON.parse(JSON.stringify(match));
      advance(match);
    }
    const { result } = match;
    assert.ok(result.winnerIds.length >= 1);
    if (rules[i % 3] === 'caller') assert.equal(result.winnerIds.length, 1);
    if (result.reason === 'bingo') {
      for (const id of result.winnerIds) assert.ok(match.lines[id].length >= 5);
      (lengths[n] ??= []).push(result.calls);
    }
    assert.equal(result.standings.length, n);
    assert.equal(goes.calls, result.calls);
  }
  for (const [n, list] of Object.entries(lengths)) assert.ok(list.reduce((a, b) => a + b) / list.length < 24, `${n} players take too long`);
});

test('the rules work for bigger grids too, for a game mode later on', () => {
  for (const mode of [{ id: 'big', size: 6, numbers: 36, letters: 'BINGO' }, { id: 'huge', size: 7, numbers: 49, letters: 'BINGO' }, { id: 'hall', size: 5, numbers: 75, letters: 'BINGO' }]) {
    assert.equal(linesOn(mode.size).length, mode.size * 2 + 2);
    const match = createMatch({ playerIds: [1, 2, 3], config: defaultConfig(), mode });
    for (const g of Object.values(match.grids)) {
      assert.equal(g.length, mode.size ** 2);
      assert.equal(new Set(g).size, g.length);
      assert.ok(g.every((n) => n >= 1 && n <= mode.numbers));
    }
    begin(match);
    while (match.phase !== 'done') call(match, remaining(match)[Math.floor(Math.random() * remaining(match).length)]);
    assert.equal(match.result.reason, 'bingo');
  }
});

test('settings are cleaned: unknown rules and silly numbers are refused', () => {
  assert.deepEqual(sanitizeConfig(undefined), { config: defaultConfig(), errors: [] });
  assert.deepEqual(defaultConfig(), { name: '', mode: 'standard', maxPlayers: 5, turnSeconds: 30, tieRule: 'shared', starter: 'random' });
  for (const bad of [{ maxPlayers: 1 }, { maxPlayers: 9 }, { maxPlayers: 'x' }, { turnSeconds: 5 }, { turnSeconds: 999 }, { tieRule: 'me' }, { starter: 'me' }, { mode: 'giant' }]) assert.equal(sanitizeConfig(bad).errors.length, 1, JSON.stringify(bad));
  for (const maxPlayers of [2, 3, 4, 5, 8]) assert.equal(sanitizeConfig({ maxPlayers }).config.maxPlayers, maxPlayers);
  assert.equal(sanitizeConfig({ name: '  Friday \n  night\u200b\u202e bingo  ' }).config.name, 'Friday night bingo');
  assert.equal(sanitizeConfig({ name: 'தமிழ் பிங்கோ 🎉' }).config.name, 'தமிழ் பிங்கோ 🎉');
  assert.equal(sanitizeConfig({ name: { evil: 1 } }).config.name, '');
  assert.equal([...cleanName('x'.repeat(90))].length, LIMITS.roomName);
});

test('your own sheet: the first box you tap gets the 1, the next one the 2, up to the last box', () => {
  for (const mode of MODES) {
    const boxes = mode.size ** 2;
    const places = Array.from({ length: boxes }, (_, i) => boxes - 1 - i);
    assert.deepEqual(gridFrom([], mode), Array(boxes).fill(null));
    const some = gridFrom(places.slice(0, 3), mode);
    assert.deepEqual([some.at(-1), some.at(-2), some.at(-3), some[0]], [1, 2, 3, null]);
    assert.ok(!isSheet(some, mode) && !isSheet(gridFrom(places.slice(0, -1), mode), mode), 'an empty box');
    const full = gridFrom(places, mode);
    assert.ok(isSheet(full, mode));
    assert.equal(full[0], mode.numbers);
    for (const other of MODES) if (other !== mode) assert.ok(!isSheet(full, other), 'a sheet of another size');
  }
});

test('a match takes the sheets the players filled in, and refuses one that isn’t full', () => {
  const [mode] = MODES;
  const full = gridFrom(Array.from({ length: 25 }, (_, i) => i), mode);
  const sheets = { 1: full, 2: makeOther([full], mode) };
  const m = createMatch({ playerIds: [1, 2], config: defaultConfig(), sheets });
  assert.deepEqual(m.grids, sheets);
  assert.notEqual(m.grids[1], full, 'a copy, so nothing outside can change it');
  for (const bad of [{ 1: full }, { 1: full, 2: [...full.slice(0, 24), 1] }, { 1: full, 2: full.slice(1) }]) assert.throws(() => createMatch({ playerIds: [1, 2], config: defaultConfig(), sheets: bad }), /has to be full/);
});

test('a random sheet is never like one that is already there', () => {
  const [mode] = MODES;
  const same = makeOther([], mode, () => 0);
  assert.notDeepEqual(makeOther([same], mode, () => 0), same);
});
