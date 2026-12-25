// COPY of server/src/games/bingo/engine.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Paper Bingo's rules: whose turn it is, calling numbers, crossing them out on every sheet, and who wins.
// Pure functions over a plain (JSON-safe) match object. No clocks, sockets or database here, and nothing
// shared with any other game. The app runs a copy of this file for Pass & Play: after a change, run
// `npm run copy-rules`.
//
//   seats   the players in the order they take turns. It never changes.
//   grids   userId -> their sheet. It was filled in before the match, at random or by its owner, and can't
//           change any more. Only its owner is ever sent it while the match runs: see viewMatch.
//   called  every number called so far, in order. A sheet has no marks of its own: a number on it is
//           crossed out if it has been called. So all sheets are always up to date, and nobody can
//           cross out a number themselves.
//   lines   userId -> their completed lines (see grid.js) in the order they got them, each only once.
//           The first line crosses out the B, the second the I, and so on.

import { LIMITS, modeOf } from './config.js';
import { fullLines, isSheet, makeGrids, numbersOf } from './grid.js';
import { PlayError, randomInt } from './host.js';

const isOut = (match, id) => match.out.some((o) => o.userId === id);
/** Everyone who is still playing, in turn order. */
export const playing = (match) => match.seats.filter((id) => !isOut(match, id));
/** How many lines win. */
export const goal = (match) => match.mode.letters.length;
/** The numbers that can still be called. */
export const remaining = (match) => numbersOf(match.mode).filter((n) => !match.called.includes(n));

/** The first of `pool` whose turn comes after `from`. */
function nextSeat(match, from, pool) {
  const n = match.seats.length;
  const start = match.seats.indexOf(from);
  for (let i = 1; i <= n; i++) {
    const id = match.seats[(start + i) % n];
    if (pool.includes(id)) return id;
  }
  return null;
}

// ---------- setting up

/**
 * Put everyone's sheet on the table and choose who starts. `playerIds` are in turn order.
 * `sheets`: userId -> the sheet they filled in. Without it everyone gets a random one.
 */
export function createMatch({ playerIds, config, sheets, rng = randomInt, mode = modeOf(config) }) {
  if (playerIds.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
  const seats = [...playerIds];
  if (sheets && !seats.every((id) => isSheet(sheets[id], mode))) throw new PlayError('Every sheet has to be full before the match starts.');
  const starterId = config.starter === 'first' ? seats[0] : seats[rng(seats.length)];
  return {
    mode: { ...mode },
    config: { ...config },
    seats,
    grids: sheets ? Object.fromEntries(seats.map((id) => [id, [...sheets[id]]])) : makeGrids(seats, mode, rng),
    called: [],
    lines: Object.fromEntries(seats.map((id) => [id, []])),
    out: [], // players who left, in that order
    round: 1, // a round is over when everyone has called once
    spoke: [], // who has called in this round
    turn: 0, // goes up with every turn, so a late tap can't play the next one
    starterId,
    callerId: starterId,
    phase: 'start',
    opened: null,
    deadline: null,
    last: null, // the call that is on screen
    event: null,
    log: [], // every call
    tally: Object.fromEntries(seats.map((id) => [id, { own: 0, auto: 0 }])), // numbers they called, and numbers called for them
    result: null,
  };
}

// ---------- turns

function openTurn(match, callerId) {
  if (match.spoke.includes(callerId)) {
    match.round += 1;
    match.spoke = [];
  }
  match.phase = 'choose';
  match.turn += 1;
  match.callerId = callerId;
  match.last = null;
  match.deadline = null;
}

/** The sheets are ready: the first player calls. */
export function begin(match) {
  if (match.phase === 'start') openTurn(match, match.callerId);
}

/**
 * The player whose turn it is calls a number. Everything about it is checked here: that it is their
 * turn, that it is this exact turn (not a second tap or a late one), and that the number can be called.
 * Then it is crossed out on every sheet at once.
 */
export function callNumber(match, { userId, number, turn, cause = 'player' }) {
  if (match.phase === 'called' && Number(turn) === match.turn) throw new PlayError('This turn’s number has already been called.');
  if (match.phase !== 'choose') throw new PlayError('Wait for the next turn.');
  if (!match.seats.includes(userId)) throw new PlayError('You are not playing in this match.');
  if (userId !== match.callerId) throw new PlayError('It is not your turn.');
  if (Number(turn) !== match.turn) throw new PlayError('That turn is already over.');
  if (!Number.isInteger(number) || number < 1 || number > match.mode.numbers) throw new PlayError(`Pick a number from 1 to ${match.mode.numbers}.`);
  if (match.called.includes(number)) throw new PlayError(`${number} has already been called. Pick another one.`);

  match.called.push(number);
  match.spoke.push(userId);
  match.tally[userId][cause === 'player' ? 'own' : 'auto'] += 1;

  // Look at every sheet. One number can complete several lines, for several players.
  const gained = {};
  for (const id of playing(match)) {
    const had = match.lines[id];
    const fresh = fullLines(match.grids[id], match.called, match.mode.size).filter((line) => !had.includes(line));
    if (!fresh.length) continue;
    gained[id] = fresh;
    match.lines[id] = [...had, ...fresh];
  }
  const ready = playing(match).filter((id) => match.lines[id].length >= goal(match));

  const entry = { n: match.called.length, round: match.round, turn: match.turn, callerId: userId, number, cause, gained, winners: settleTie(match, ready, userId) };
  match.log.push(entry);
  match.last = entry;
  match.phase = 'called';
  match.deadline = null;
  return entry;
}

/** Who wins when several players get the last letter on the same number. */
function settleTie(match, ready, callerId) {
  if (ready.length < 2) return ready;
  if (match.config.tieRule === 'caller') return [ready.includes(callerId) ? callerId : nextSeat(match, callerId, ready)];
  if (match.config.tieRule === 'lines') return withMostLines(match, ready);
  return ready;
}

function withMostLines(match, ids) {
  const most = Math.max(...ids.map((id) => match.lines[id].length));
  return ids.filter((id) => match.lines[id].length === most);
}

/** Go on from a call that was shown: the next player's turn, or the end. */
export function advance(match) {
  if (match.phase !== 'called') return;
  if (match.last.winners.length) return finish(match, 'bingo', match.last.winners);
  const here = playing(match);
  if (here.length < LIMITS.minPlayers) return finish(match, 'last_player', here);
  if (!remaining(match).length) return endMatch(match, 'numbers');
  openTurn(match, nextSeat(match, match.callerId, here));
}

/** The caller ran out of time, or is offline: a random number that is still free is called for them. */
export function timeUp(match, { cause = 'timeout', rng = randomInt } = {}) {
  if (match.phase !== 'choose') return;
  const free = remaining(match);
  callNumber(match, { userId: match.callerId, number: free[rng(free.length)], turn: match.turn, cause });
}

/** A player leaves for good. Their sheet no longer counts and their turns are skipped. */
export function removePlayer(match, userId, why = 'left') {
  if (match.phase === 'done' || !match.seats.includes(userId) || isOut(match, userId)) return;
  // The match has just been won: that stands, whoever leaves before the final screen.
  if (match.phase === 'called' && match.last.winners.includes(userId)) return;
  match.out.push({ userId, round: match.round });
  match.event = { id: (match.event?.id ?? 0) + 1, kind: 'left', userId, why };
  if (match.phase === 'called') return; // the call on screen stands; advance() sorts out the rest

  const here = playing(match);
  if (here.length < LIMITS.minPlayers) return finish(match, 'last_player', here);
  if (match.callerId !== userId) return;
  const next = nextSeat(match, userId, here);
  if (match.phase === 'start') Object.assign(match, { callerId: next, starterId: next });
  else openTurn(match, next);
}

/** How long the current step is shown, in ms. Null while a player is choosing: that is up to the turn timer. */
export function stepMs(match, pace) {
  if (match.phase === 'start') return pace.startMs;
  if (match.phase !== 'called') return null;
  const { gained, winners } = match.last;
  return pace.callMs + (Object.keys(gained).length ? pace.lineMs : 0) + (winners.length ? pace.winMs : 0);
}

// ---------- the end

/** Stop now: most lines wins. If nobody has a line yet, nobody wins. */
export function endMatch(match, reason = 'host') {
  if (match.phase === 'done') return;
  if (match.phase === 'called' && match.last.winners.length) return finish(match, 'bingo', match.last.winners);
  finish(match, reason, withMostLines(match, playing(match)).filter((id) => match.lines[id].length));
}

function finish(match, reason, winnerIds) {
  const rows = match.seats.map((userId) => ({ userId, won: winnerIds.includes(userId), left: isOut(match, userId), lines: match.lines[userId].length }));
  const order = (a, b) => b.won - a.won || a.left - b.left || b.lines - a.lines;
  const level = (a, b) => (a.won && b.won) || order(a, b) === 0; // a shared win is a win, whoever has more lines
  rows.sort(order);
  let rank = 0;
  const standings = rows.map(({ won, ...r }, i) => {
    if (i === 0 || !level(rows[i - 1], rows[i])) rank = i + 1;
    return { ...r, rank: winnerIds.length ? rank : null, letters: Math.min(r.lines, goal(match)), ...match.tally[r.userId] };
  });
  match.phase = 'done';
  match.deadline = null;
  match.last = null;
  match.result = {
    reason,
    winnerIds: rows.filter((r) => r.won).map((r) => r.userId),
    winnerId: winnerIds.length === 1 ? winnerIds[0] : null,
    calls: match.called.length,
    rounds: match.log.at(-1)?.round ?? 0,
    standings,
  };
}

// ---------- what a player may see

/**
 * The match as one player may see it. It is put together from nothing, so a sheet can't slip through:
 * the only one in it is the viewer's own. Of the others it says how many lines they have, not which,
 * because a line would give five of their numbers away. The winner's sheet is shown when it's over.
 */
export function viewMatch(match, viewerId) {
  const count = (id) => match.lines[id].length;
  const sheet = (id) => ({ grid: match.grids[id], lines: match.lines[id] });
  const { last } = match;
  return {
    phase: match.phase,
    mode: match.mode,
    seats: match.seats,
    out: match.out,
    round: match.round,
    turn: match.turn,
    starterId: match.starterId,
    callerId: match.callerId,
    opened: match.opened ?? null,
    deadline: match.deadline,
    called: match.called,
    calls: match.log.map(({ n, round, callerId, number, cause }) => ({ n, round, callerId, number, cause })),
    progress: Object.fromEntries(match.seats.map((id) => [id, count(id)])),
    mine: match.seats.includes(viewerId) ? sheet(viewerId) : null,
    last: last && {
      n: last.n,
      number: last.number,
      callerId: last.callerId,
      cause: last.cause,
      winners: last.winners,
      gained: Object.fromEntries(Object.entries(last.gained).map(([id, lines]) => [id, lines.length])),
      mine: last.gained[viewerId] ?? [],
    },
    event: match.event,
    result: match.result,
    sheets: match.phase === 'done' ? Object.fromEntries(match.result.winnerIds.map((id) => [id, sheet(id)])) : null,
  };
}
