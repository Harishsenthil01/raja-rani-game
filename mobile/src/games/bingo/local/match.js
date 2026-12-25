/**
 * A Paper Bingo match on one phone (Pass & Play). The phone does here what the server does for an online
 * room: it runs the same rules (a copy of the server's), keeps the clock, and saves the match after
 * every step, so closing the app never loses it.
 *
 * The phone goes from hand to hand. On someone's turn their sheet stays hidden, and their clock doesn't
 * start, until they say they have the phone.
 */
import { useSyncExternalStore } from 'react';
import * as repo from '../../../db/repo';
import { LIMITS, MODES, PACE, RULES, defaultConfig, modeOf, sanitizeConfig } from './config';
import { advance, begin, callNumber, createMatch, endMatch, stepMs, timeUp, viewMatch } from './engine';
import { isSheet } from './grid';
import { PlayError } from './host';

export const GAME = 'bingo';

/** What the server tells the app about the game when it is played online. */
export const localGame = { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, limits: LIMITS, rules: RULES, modes: MODES, defaultConfig: defaultConfig() };

/**
 * The match on the table, or null:
 *   id, players [{ id, name }], config, match (see engine.js), startedAt, finishedAt
 *   ready  whoever's turn it is has the phone in hand
 *   holder who had it last
 *   held   the match was interrupted and waits to be carried on
 *   left   what was left on the clock when it was, in ms
 *   seen   how far each player has seen their own sheet: { id: { called, lines } }
 *   missed what whoever has the phone now had seen before they took it
 *   fill   'each' if everybody filled in their own sheet
 */
let state = null;
/**
 * Before the match, if everybody fills in their own sheet, or null:
 *   players, config   as above
 *   sheets            { id: grid } of those who are ready, in the order of the players
 *   ready, holder     as above
 */
let desk = null;
let table = null; // what the screens show of either of them
let timer = null;
let writing = Promise.resolve();
const listeners = new Set();

function show() {
  table = state ? tableOf(state) : desk && deskOf(desk);
  listeners.forEach((l) => l());
}
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const currentTable = () => table;
export const useLocalTable = () => useSyncExternalStore(subscribe, currentTable, currentTable);

/** Saving happens in order and never holds up the game. */
function save(task) {
  writing = writing.then(task).catch((e) => console.warn('This match could not be saved:', e?.message));
}

/* ---------- what is on the table */

/** Why it is this player's turn, for the screen that asks them to take the phone. */
function reason({ match: m, held, holder }) {
  const same = holder === m.callerId;
  if (held) return { kind: 'held', from: null, same: false };
  return { kind: m.log.length ? 'next' : 'start', from: same ? null : holder, same };
}

/** The match in the form an online room has, seen by whoever has the phone. */
function tableOf(s) {
  const { match: m, config, players } = s;
  // The pencil that picks the starter should be free to stop anywhere, so until then the first player sits at the bottom.
  const me = m.phase === 'start' ? m.seats[0] : m.callerId;
  const waiting = m.phase === 'choose' && !s.ready;
  const hidden = waiting || m.phase === 'start'; // nobody has the phone in hand yet: no sheet is open
  return {
    game: GAME,
    local: true,
    code: null,
    me,
    hostId: me,
    status: m.phase === 'done' ? 'finished' : 'playing',
    config,
    minPlayers: LIMITS.minPlayers,
    players: players.map((p) => ({ userId: p.id, username: p.name, ready: true, online: true })),
    waiting: waiting ? reason(s) : null,
    missed: s.missed ?? null,
    match: {
      ...viewMatch(m, me),
      ...(hidden && { mine: null }),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
    },
  };
}

const nextUp = ({ players, sheets }) => players.find((p) => !sheets[p.id])?.id ?? null;

/** The sheets being filled in. It holds nobody's numbers: only who is ready, and whose turn with the phone it is. */
function deskOf({ players, config, sheets, ready, holder }) {
  const me = nextUp({ players, sheets });
  const mode = modeOf(config);
  return {
    game: GAME,
    local: true,
    code: null,
    me,
    hostId: me,
    status: 'filling',
    config,
    minPlayers: LIMITS.minPlayers,
    players: players.map((p) => ({ userId: p.id, username: p.name, ready: Boolean(sheets[p.id]), online: true })),
    waiting: ready ? null : { kind: 'fill', from: holder, same: false },
    match: { mode, calls: [], out: [], progress: { [me]: 0 }, names: Object.fromEntries(players.map((p) => [p.id, p.name])) }, // for the page between two players
  };
}

/* ---------- the clock */

/** Start the clock for whatever the match is waiting for. */
function arm() {
  clearTimeout(timer);
  const m = state.match;
  const turn = m.phase === 'choose';
  const ms = stepMs(m, PACE) ?? (turn && state.ready ? state.config.turnSeconds * 1000 : 0);
  const rest = turn && ms ? state.left ?? ms : ms; // a pause doesn't wind the clock back up
  m.deadline = ms ? Date.now() + rest : null;
  m.opened = ms ? m.deadline - ms : null;
  if (ms) timer = setTimeout(tick, rest + (turn ? PACE.graceMs : 0));
}

function tick() {
  const m = state.match;
  if (m.phase === 'start') begin(m);
  else if (m.phase === 'choose') timeUp(m);
  else if (m.phase === 'called') advance(m);
  moved();
}

/** The match went on: keep what happened, start the next clock and show it. */
function moved() {
  const { match: m, id } = state;
  const done = m.phase === 'done';
  // Whoever has the phone sees the call on their own sheet.
  const seen = m.phase === 'called' ? { ...state.seen, [m.callerId]: { called: m.called.length, lines: m.lines[m.callerId].length } } : state.seen;
  state = { ...state, seen, missed: null, ready: false, held: false, left: null, finishedAt: done ? Date.now() : null };
  arm();
  const now = JSON.parse(JSON.stringify(state)); // as it is at this moment: saving may take a while
  save(() => (done ? repo.dropMatch(id) : repo.saveMatch(id, now)));
  show();
}

/* ---------- starting, carrying on and stopping */

/**
 * A new match; it begins when the table opens. `players`: [{ id, name }] in the order they sit.
 * The game fills in the sheets, unless `rules.fill` is 'each': then the phone goes round first.
 */
export async function startMatch({ players, rules }) {
  const clock = rules.turnSeconds;
  const { config, errors } = sanitizeConfig({ ...rules, turnSeconds: clock || undefined });
  if (errors.length) throw new PlayError(errors[0]);
  if (clock === 0) config.turnSeconds = 0; // on one phone the clock may be off
  if (rules.fill === 'each') {
    if (players.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
    clearTimeout(timer);
    state = null;
    desk = { players, config, sheets: {}, ready: false, holder: null };
    show();
  } else await deal({ players, config });
}

async function deal({ players, config, sheets, fill }) {
  const match = createMatch({ playerIds: players.map((p) => p.id), config, sheets });
  const next = { players, config, match, ready: false, holder: null, held: false, left: null, seen: {}, missed: null, fill, startedAt: Date.now(), finishedAt: null };
  const id = await repo.createMatch({ game: GAME, state: next });
  clearTimeout(timer);
  desk = null;
  state = { ...next, id };
  show();
}

/** The sheets that are done, so that a random one is unlike all of them. */
export const sheetsSoFar = () => Object.values(desk?.sheets ?? {});

/** Whoever has the phone is ready with their sheet. After the last one the match begins. */
export async function fillIn({ grid }) {
  if (!desk?.ready) throw new PlayError('Take the phone first.');
  if (!isSheet(grid, modeOf(desk.config))) throw new PlayError('That sheet is not complete. Every box needs its own number.');
  const me = nextUp(desk);
  const next = { ...desk, sheets: { ...desk.sheets, [me]: [...grid] }, ready: false, holder: me };
  if (nextUp(next) === null) {
    desk = { ...desk, ready: false }; // a second tap comes too late
    const { players, config, sheets } = next;
    await deal({ players, config, sheets, fill: 'each' });
    arm();
  } else desk = next;
  show();
}

/** The table is on screen: the match goes on from where it was. False if there is none. */
export async function openTable() {
  if (desk) return true;
  if (!state) {
    await writing;
    const found = await repo.activeMatch(GAME);
    if (!found) return false;
    state = { ...found.state, id: found.id, ready: false, held: true, left: null };
  }
  if (state.match.phase !== 'done') arm();
  show();
  return true;
}

/** The table left the screen. Everything is saved, so it only has to stop. */
export function closeTable() {
  clearTimeout(timer);
  state = null;
  desk = null;
  show();
}

/** Resolves once everything so far has been written. */
export const settled = () => writing;

/** The same players and rules again, with new sheets. */
export async function rematch() {
  const { players, config, fill } = state;
  await startMatch({ players, rules: { ...config, fill } });
  if (state) arm();
  show();
}

/** Stop here: most lines wins. False if nothing had been called yet, so there is no result. */
export function endNow() {
  const { match: m, id } = state;
  if (!m.log.length) {
    save(() => repo.dropMatch(id));
    closeTable();
    return false;
  }
  endMatch(m);
  moved();
  return true;
}

/* ---------- what the player with the phone does */

/** They have the phone: their sheet opens and their clock starts. */
export function takePhone() {
  if (desk) {
    desk = { ...desk, ready: true };
    show();
    return;
  }
  const m = state?.match;
  if (m?.phase !== 'choose' || state.ready) return;
  const id = m.callerId;
  const seen = { called: m.called.length, lines: m.lines[id].length };
  state = { ...state, ready: true, holder: id, held: false, missed: state.seen[id] ?? { called: 0, lines: 0 }, seen: { ...state.seen, [id]: seen } };
  arm();
  show();
}

export function callOut({ number, turn }) {
  if (!state?.ready) throw new PlayError('Take the phone first.');
  callNumber(state.match, { userId: state.match.callerId, number, turn });
  moved();
}

/** A break, or the app went to the background: hide the sheet and stop the clock until someone is back. */
export function hold() {
  if (desk?.ready) {
    desk = { ...desk, ready: false };
    show();
    return;
  }
  if (state?.match.phase !== 'choose' || !state.ready) return;
  const { deadline } = state.match;
  state = { ...state, ready: false, held: true, left: deadline && Math.max(5000, deadline - Date.now()) };
  arm();
  show();
}
