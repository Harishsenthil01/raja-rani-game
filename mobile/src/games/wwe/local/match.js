/**
 * A WWE Cards match on one phone (Pass & Play). The phone does here what the server does for an online
 * room: it runs the same rules (a copy of the server's), keeps the clock, and saves the match after
 * every step, so closing the app never loses it.
 *
 * createLocalMatch('wwe') makes this for WWE Cards. Cricket Cards is played at the same table, so it makes one of its
 * own (games/cricket/phone.js). `standard`: rules that game starts from instead of the usual ones.
 *
 * The phone goes from hand to hand. On someone's turn their card stays hidden, and their clock doesn't
 * start, until they say they have the phone.
 */
import { useSyncExternalStore } from 'react';
import * as repo from '../../../db/repo';
import { LIMITS, PACE, RULES, defaultConfig, sanitizeConfig } from './config';
import { advance, begin, callStat, createMatch, endMatch, timeUp, viewMatch } from './engine';
import { PlayError } from './host';

const KEEP_LOG = 30;

export function createLocalMatch(GAME, standard) {
  /** What the server tells the app about the game when it is played online. */
  const localGame = { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, limits: LIMITS, rules: RULES, defaultConfig: { ...defaultConfig(), ...standard } };

  /**
   * The match on the table, or null:
   *   id, players [{ id, name }], config, set { id, name }, match (see engine.js), startedAt, finishedAt
   *   ready  whoever's turn it is has the phone in hand
   *   holder who had it last
   *   held   the match was interrupted and waits to be carried on
   *   left   what was left on the clock when it was, in ms
   *   told   the last event the players have been told about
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
  const currentTable = () => table;
  const useLocalTable = () => useSyncExternalStore(subscribe, currentTable, currentTable);

  /** Saving happens in order and never holds up the game. */
  function save(task) {
    writing = writing.then(task).catch((e) => console.warn('This match could not be saved:', e?.message));
  }

  /* ---------- what is on the table */

  /** Why it is this player's turn, for the screen that asks them to take the phone. */
  function reason({ match: m, held, holder, told = 0 }) {
    const last = m.log.at(-1);
    const from = holder === m.callerId ? null : holder; // null: they still have the phone, or it is the first turn
    const same = holder === m.callerId;
    if (held) return { kind: 'held', from: null, same };
    if (m.event?.id > told) return { kind: m.event.kind, userId: m.event.userId, cards: m.event.cards, from, same };
    if (!last) return { kind: 'start', from, same };
    if (m.tieBreak) return { kind: 'tie', stat: m.attributes.find((a) => a.key === last.stat)?.name, cards: m.pot.length, from, same };
    if (m.config.nextTurn === 'winner' && last.winnerId === m.callerId) return { kind: 'won', cards: last.collected, from, same };
    return { kind: 'next', from, same };
  }

  /** The match in the form an online room has, seen by whoever has the phone. */
  function tableOf(s) {
    const { match: m, config, set, players } = s;
    // The arrow that picks the starter should be free to stop anywhere, so until then the first player sits at the bottom.
    const me = m.phase === 'deal' ? m.seats[0] : m.callerId;
    const waiting = m.phase === 'choose' && !s.ready;
    return {
      game: GAME,
      local: true,
      code: null,
      me,
      hostId: me,
      status: m.phase === 'done' ? 'finished' : 'playing',
      config,
      set: { ...set, attributes: m.attributes },
      minPlayers: LIMITS.minPlayers,
      players: players.map((p) => ({ userId: p.id, username: p.name, ready: true, online: true })),
      waiting: waiting ? reason(s) : null,
      match: {
        ...viewMatch(m, me),
        ...(waiting && { cards: {}, callable: [] }),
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
    const turn = m.phase === 'choose';
    const ms = m.phase === 'deal' ? PACE.dealMs
      : m.phase === 'reveal' ? PACE.revealMs + m.showdown.plays.length * PACE.cardMs
        : turn && state.ready ? state.config.turnSeconds * 1000 : 0;
    const rest = turn && ms ? state.left ?? ms : ms; // a pause doesn't wind the clock back up
    m.deadline = ms ? Date.now() + rest : null;
    m.opened = ms ? m.deadline - ms : null;
    if (ms) timer = setTimeout(tick, rest + (turn ? PACE.graceMs : 0));
  }

  function tick() {
    const m = state.match;
    if (m.phase === 'deal') begin(m);
    else if (m.phase === 'choose') timeUp(m);
    else if (m.phase === 'reveal') advance(m);
    moved();
  }

  /** The match went on: keep what happened, start the next clock and show it. */
  function moved() {
    const { match: m, id, config } = state;
    if (m.log.length > KEEP_LOG * 2) m.log.splice(0, m.log.length - KEEP_LOG);
    const done = m.phase === 'done';
    // With open cards there is nothing to hide, so nobody has to take the phone first.
    state = { ...state, ready: m.phase === 'choose' && config.openCards, held: false, left: null, finishedAt: done ? Date.now() : null };
    arm();
    const now = JSON.parse(JSON.stringify(state)); // as it is at this moment: saving may take a while
    save(() => (done ? repo.dropMatch(id) : repo.saveMatch(id, now)));
    show();
  }

  /* ---------- starting, carrying on and stopping */

  /**
   * Deal a new match; it begins when the table opens. `players`: [{ id, name }] in the order they sit,
   * `deck`: { id, name, attributes, cards } (see cards.js).
   */
  async function startMatch({ players, rules, deck }) {
    const clock = rules.turnSeconds;
    const { config, errors } = sanitizeConfig({ ...rules, turnSeconds: clock || undefined });
    if (errors.length) throw new PlayError(errors[0]);
    if (clock === 0) config.turnSeconds = 0; // on one phone the clock may be off
    const match = createMatch({ playerIds: players.map((p) => p.id), cards: deck.cards, attributes: deck.attributes, config });
    const set = { id: deck.id, name: deck.name };
    const next = { players, config, set, match, ready: false, holder: null, held: false, left: null, told: 0, startedAt: Date.now(), finishedAt: null };
    const id = await repo.createMatch({ game: GAME, state: next });
    clearTimeout(timer);
    state = { ...next, id };
    show();
  }

  /** The table is on screen: the match goes on from where it was. False if there is none. */
  async function openTable() {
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
  function closeTable() {
    clearTimeout(timer);
    state = null;
    show();
  }

  /** Saved matches as they are on the phone now, once everything so far has been written. */
  const settled = () => writing;

  /** The same players and rules again. */
  async function rematch(deck) {
    const { players, config } = state;
    await startMatch({ players, rules: config, deck });
    arm();
    show();
  }

  /** Stop here: most cards wins. False if nothing had been played yet, so there is no result. */
  function endNow() {
    const { match: m, id } = state;
    if (!m.log.length) {
      save(() => repo.dropMatch(id));
      closeTable();
      return false;
    }
    endMatch(m, 'host');
    moved();
    return true;
  }

  /* ---------- what the player with the phone does */

  /** They have the phone: their card opens and their clock starts. */
  function takePhone() {
    if (state?.match.phase !== 'choose' || state.ready) return;
    state = { ...state, ready: true, holder: state.match.callerId, held: false, told: state.match.event?.id ?? 0 };
    arm();
    show();
  }

  function pickStat({ stat, turn }) {
    if (!state?.ready) throw new PlayError('Take the phone first.');
    callStat(state.match, { userId: state.match.callerId, stat, turn });
    moved();
  }

  /** A break, or the app went to the background: hide the card and stop the clock until someone is back. */
  function hold() {
    if (state?.match.phase !== 'choose' || !state.ready) return;
    const { deadline } = state.match;
    state = { ...state, ready: false, held: true, left: deadline && Math.max(5000, deadline - Date.now()) };
    arm();
    show();
  }

  return { GAME, localGame, currentTable, useLocalTable, startMatch, openTable, closeTable, settled, rematch, endNow, takePhone, pickStat, hold };
}

const wwe = createLocalMatch('wwe');
export const { GAME, localGame, currentTable, useLocalTable, startMatch, openTable, closeTable, settled, rematch, endNow, takePhone, pickStat, hold } = wwe;
