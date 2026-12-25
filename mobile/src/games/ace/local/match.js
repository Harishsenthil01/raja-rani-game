/**
 * An Ace in Cards match on one phone (Pass & Play). The phone does here what the server does for an online
 * room: it runs the same rules (a copy of the server's), keeps the clock, and saves the match after
 * every step, so closing the app never loses it.
 *
 * The phone goes from hand to hand. On someone's turn their cards stay hidden, and their clock doesn't
 * start, until they say they have the phone. Whoever leads right after their own card keeps it.
 */
import { useSyncExternalStore } from 'react';
import * as repo from '../../../db/repo';
import { LIMITS, PACE, RULES, defaultConfig, sanitizeConfig } from './config';
import { advance, begin, createMatch, endMatch, nextRound, playCard, stepMs, timeUp, viewMatch } from './engine';
import { PlayError } from './host';

export const GAME = 'ace';

/** What the server tells the app about the game when it is played online. */
export const localGame = { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, limits: LIMITS, rules: RULES, defaultConfig: defaultConfig() };

/**
 * The match on the table, or null:
 *   id, players [{ id, name }], config, match (see engine.js), startedAt, finishedAt
 *   ready  whoever's turn it is has the phone in hand
 *   holder who had it last
 *   held   the match was interrupted and waits to be carried on
 *   left   what was left on the clock when it was, in ms
 */
let state = null;
let table = null; // the same, as the screens show it
let timer = null;
let writing = Promise.resolve();
const listeners = new Set();

function show() {
  table = state && tableOf(state);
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

/** The match in the form an online room has, seen by whoever has the phone. */
function tableOf(s) {
  const { match: m, config, players } = s;
  const me = m.turnId ?? s.holder ?? m.seats[0];
  const waiting = m.phase === 'play' && !s.ready;
  const open = s.ready && (m.phase === 'play' || m.phase === 'sweep'); // only then somebody has the phone to themselves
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
    waiting: waiting ? { kind: s.held ? 'held' : 'next', from: s.held || s.holder === me ? null : s.holder } : null,
    match: {
      ...viewMatch(m, me),
      ...(!open && { hand: null, pile: [] }),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
    },
  };
}

/* ---------- the clock */

/** Start the clock for whatever the match is waiting for. */
function arm() {
  clearTimeout(timer);
  const m = state.match;
  const turn = m.phase === 'play';
  const ms = stepMs(m, PACE) ?? (turn && state.ready ? state.config.turnSeconds * 1000 : 0);
  const rest = turn && ms ? state.left ?? ms : ms; // a pause doesn't wind the clock back up
  m.deadline = ms ? Date.now() + rest : null;
  m.opened = ms ? m.deadline - ms : null;
  if (ms) timer = setTimeout(tick, rest + (turn ? PACE.graceMs : 0));
}

function tick() {
  const m = state.match;
  if (m.phase === 'deal') begin(m);
  else if (m.phase === 'play') timeUp(m);
  else advance(m);
  moved();
}

/** The match went on: keep what happened, start the next clock and show it. */
function moved() {
  const { match: m, id, ready, holder } = state;
  const done = m.phase === 'done';
  // The phone stays where it is while the cards are cleared away, and if the same player goes on.
  const stays = ready && (m.phase === 'sweep' || m.phase === 'play') && m.turnId === holder;
  state = { ...state, ready: stays, held: false, left: null, finishedAt: done ? Date.now() : null };
  arm();
  const now = JSON.parse(JSON.stringify(state)); // as it is at this moment: saving may take a while
  save(() => (done ? repo.dropMatch(id) : repo.saveMatch(id, now)));
  show();
}

/* ---------- starting, carrying on and stopping */

/** Deal a new match; it begins when the table opens. `players`: [{ id, name }] in the order they sit. */
export async function startMatch({ players, rules }) {
  const clock = rules.turnSeconds;
  const { config, errors } = sanitizeConfig({ ...rules, maxPlayers: undefined, turnSeconds: clock || undefined });
  if (errors.length) throw new PlayError(errors[0]);
  if (clock === 0) config.turnSeconds = 0; // on one phone the clock may be off
  const match = createMatch({ playerIds: players.map((p) => p.id), config });
  const next = { players, config, match, ready: false, holder: null, held: false, left: null, startedAt: Date.now(), finishedAt: null };
  const id = await repo.createMatch({ game: GAME, state: next });
  clearTimeout(timer);
  state = { ...next, id };
  show();
}

/** The table is on screen: the match goes on from where it was. False if there is none. */
export async function openTable() {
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
  show();
}

/** Resolves once everything so far has been written. */
export const settled = () => writing;

/** The same players and rules again. */
export async function rematch() {
  const { players, config } = state;
  await startMatch({ players, rules: config });
  arm();
  show();
}

/** Stop here: the fewest penalty cards win. False if no round was over yet, so there is no result. */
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

/** They have the phone: their cards open and their clock starts. */
export function takePhone() {
  const m = state?.match;
  if (m?.phase !== 'play' || state.ready) return;
  state = { ...state, ready: true, holder: m.turnId, held: false };
  arm();
  show();
}

export function playOut({ card, turn }) {
  if (!state?.ready) throw new PlayError('Take the phone first.');
  playCard(state.match, { userId: state.match.turnId, card, turn });
  moved();
}

export function goOn({ turn }) {
  nextRound(state.match, { turn });
  moved();
}

/** A break, or the app went to the background: hide the cards and stop the clock until someone is back. */
export function hold() {
  if (!state?.ready) return;
  const { phase, deadline } = state.match;
  if (phase === 'sweep') { // the cards on the table are still cleared away
    state = { ...state, ready: false, held: false };
    return show();
  }
  if (phase !== 'play') return;
  state = { ...state, ready: false, held: true, left: deadline && Math.max(5000, deadline - Date.now()) };
  arm();
  show();
}
