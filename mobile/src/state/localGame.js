/**
 * Pass & Play: one phone, 3–5 players, no internet. The phone itself is the game's authority:
 * it runs the same engine as the server (src/game, copied from server/src/game) and saves the
 * whole game to SQLite after every move, so closing or killing the app never loses a game.
 */
import { useSyncExternalStore } from 'react';
import { applyGuess, applyTimeout, dealRound, isSecret, roundResults } from '../game/engine';
import { LIMITS, buildDeck, sanitizeConfig } from '../game/config';
import * as repo from '../db/repo';
import { said, tr } from '../platform/language';

let state = null; // null = no game loaded
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function set(next, { persist = true } = {}) {
  state = next;
  emit();
  if (persist && state?.gameId && state.stage !== 'final') {
    repo.saveGameState(state.gameId, state).catch(() => {}); // the next move saves again
  }
}

export function useLocalGame() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
export const getLocalGame = () => state;

const withDeadline = (round, config) => {
  delete round.turnLeft;
  // Whoever has the turn may still have to take the phone: their time starts when they have said who they are.
  round.turnDeadline = config.turnSeconds > 0 && round.phase === 'seeking' && !isSecret(round) ? Date.now() + config.turnSeconds * 1000 : null;
  return round;
};

function deal(number, players, config) {
  return dealRound({ number, playerIds: players.map((p) => p.userId), config });
}

/** Start a new game for these players ({ id, name } from the players table). */
export async function startGame(players, rawConfig) {
  if (players.length < LIMITS.minPlayers) throw new Error(tr('raja.pp.few', { n: LIMITS.minPlayers }));
  const { config, errors } = sanitizeConfig(rawConfig);
  if (errors?.length) throw new Error(said(errors[0]));
  const enabled = config.roles.filter((r) => r.enabled).length;
  if (players.length > enabled) throw new Error(tr('raja.pp.many', { n: enabled }));
  buildDeck(config, players.length); // throws if the deck can't be built
  const seated = players.map((p) => ({ userId: String(p.id), username: p.name }));
  const next = {
    gameId: null,
    players: seated,
    config,
    totalRounds: config.rounds,
    round: deal(1, seated, config),
    totals: Object.fromEntries(seated.map((p) => [p.userId, 0])),
    history: [],
    stage: 'deal',
    dealSeen: [],
    standings: null,
    endReason: null,
  };
  next.gameId = await repo.createGame({ config, totalRounds: config.rounds, state: next });
  set(next);
  return next.gameId;
}

/** Load the unfinished game, if there is one (after the app was closed). */
export async function resumeGame() {
  const g = await repo.activeGame();
  if (!g?.state) return null;
  const s = g.state;
  if (s.stage === 'play' && s.round?.phase === 'seeking') withDeadline(s.round, s.config); // a fresh turn timer
  set(s, { persist: false });
  return s;
}

/** During the deal, each player looks at their card in private, then passes the phone on. */
export function markSeen(userId) {
  if (!state || state.stage !== 'deal') return;
  const dealSeen = state.dealSeen.includes(userId) ? state.dealSeen : [...state.dealSeen, userId];
  if (dealSeen.length >= state.players.length) {
    const round = { ...state.round, phase: 'seeking' };
    set({ ...state, dealSeen, stage: 'play', round: withDeadline(round, state.config) });
  } else set({ ...state, dealSeen });
}

function afterMove(round) {
  if (round.phase !== 'done') {
    set({ ...state, round: withDeadline(round, state.config) });
    return;
  }
  round.turnDeadline = null;
  const results = roundResults(round).map((r) => ({ ...r, username: state.players.find((p) => p.userId === r.userId)?.username }));
  const totals = { ...state.totals };
  for (const r of results) totals[r.userId] = (totals[r.userId] ?? 0) + r.earned;
  const history = [...state.history.filter((h) => h.number !== round.number), { number: round.number, results }];
  const next = { ...state, round, totals, history, stage: 'roundEnd', roundEndedAt: Date.now() };
  set(next);
}

/** The seeker accuses a player (one tap, no confirm). `turn` is the one they were looking at, so a double tap counts once. */
export function guess(accusedId, turn = undefined) {
  if (!state || state.stage !== 'play') return null;
  const round = JSON.parse(JSON.stringify(state.round));
  const events = applyGuess(round, { seekerId: round.seekerId, accusedId, config: state.config, turn });
  afterMove(round);
  return events;
}

/** After somebody ran out of time the turn is with a player nobody knows yet. They have taken the phone. */
export function itsMe() {
  if (!state || state.stage !== 'play' || !isSecret(state.round)) return;
  const round = JSON.parse(JSON.stringify(state.round));
  round.revealed[round.seekerId] = round.step;
  set({ ...state, round: withDeadline(round, state.config) });
}

/** The turn timer ran out: the seeker scores 0 this round, and nobody learns who they were looking for. */
export function timeOut() {
  if (!state || state.stage !== 'play' || state.round.phase !== 'seeking') return;
  const round = JSON.parse(JSON.stringify(state.round));
  applyTimeout(round);
  afterMove(round);
}

/** The phone rang or the screen went dark: the clock stands still until the players are back. */
export function pauseClock() {
  const r = state?.round;
  if (state?.stage !== 'play' || !r?.turnDeadline) return;
  set({ ...state, round: { ...r, turnDeadline: null, turnLeft: Math.max(5000, r.turnDeadline - Date.now()) } });
}
export function resumeClock() {
  if (state?.stage !== 'play' || !state.round?.turnLeft) return;
  const { turnLeft, ...round } = state.round;
  set({ ...state, round: { ...round, turnDeadline: Date.now() + turnLeft } });
}

export function isLastRound() {
  return !!state && state.history.length >= state.totalRounds;
}

export function nextRound() {
  if (!state || state.stage !== 'roundEnd') return;
  if (isLastRound()) {
    finish(null);
    return;
  }
  const round = deal(state.history.length + 1, state.players, state.config);
  set({ ...state, round, stage: 'deal', dealSeen: [] });
}

/** End the game now (or after the last round). It is over, so the phone doesn't keep it. */
export function finish(reason = 'Ended early.') {
  if (!state) return;
  const sorted = state.players
    .map((p) => ({ userId: p.userId, username: p.username, total: state.totals[p.userId] ?? 0 }))
    .sort((a, b) => b.total - a.total);
  let rank = 0;
  const standings = sorted.map((s, i) => {
    if (i === 0 || s.total < sorted[i - 1].total) rank = i + 1;
    return { ...s, rank };
  });
  const next = { ...state, stage: 'final', standings, endReason: reason };
  set(next, { persist: false });
  repo.dropGame(state.gameId).catch(() => {});
}

/** Leave, and throw the game away. */
export async function quitGame() {
  if (state?.gameId && state.stage !== 'final') await repo.dropGame(state.gameId).catch(() => {});
  set(null, { persist: false });
}

/** Clear the finished game from memory. */
export function closeGame() {
  set(null, { persist: false });
}
