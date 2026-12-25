/**
 * One player against computers, on this phone, without internet. The phone does here what the server does
 * for an online room: it runs the same rules, keeps the clock, lets the computers play, and saves the
 * match after every step, so closing the app never loses it.
 *
 * createSoloMatch(game) makes this for any game. `game` says how its rules are called:
 *   id, minPlayers, maxPlayers
 *   adapter              how computers play it (GameSpecificAIAdapter)
 *   pace                 how long they think here, compared with other games
 *   create({ ids, players, rules, … })   → { match, config, extra }
 *   again(more)                          → what stays of `more` when they play again (without it: everything)
 *   step(match)          how long the current step is shown in ms, or null while somebody has to act
 *   go(match)            that step has been shown: on to the next
 *   turnOf(match)        whose turn it is, or null when the game waits for the player to go on
 *   play(match, id, move)                make a move for a player
 *   next(match, payload)                 the player goes on from a result, in games that wait for that
 *   timeUp(match)        the player's clock ran out
 *   seconds(config)      the player's clock, 0 for none
 *   grace                ms after zero in which a tap still counts
 *   view(match, id)      what one player may see
 *   done(match)
 *   out(match, id)       the player can only watch the others now
 *   shown(match)         how long the table still needs to show the last move, in ms: no computer plays before that
 *   pause(match)         true where skip() should stop, such as the result of a round
 *   end(match)           stop now; false if nothing has been played yet
 *   won(match, id)       after the end: is this player the winner, or one of them
 *   tidy(match)          throw away what needn't be saved any longer
 *   table({ … })         turns it into what the table screens of the game expect
 */
import { useSyncExternalStore } from 'react';
import * as repo from '../../db/repo';
import { decide } from './AIDecisionEngine.js';
import { DEFAULT_SPEED } from './AIDifficultyManager.js';
import { createComputers, ME } from './AIPlayerFactory.js';
import { ComputerPlayerManager } from './ComputerPlayerManager.js';

export function createSoloMatch(game) {
  /**
   * The match on the table, or null:
   *   id, owner, level, players [{ id, name, computer }], config, extra, match, startedAt, finishedAt
   *   memory  what the computers have noticed
   *   held    paused: nobody's clock runs and no computer plays
   *   left    what was left on the player's clock when it was paused, in ms
   */
  let state = null;
  let table = null; // the same, as the screens show it
  let timer = null;
  let computers = null;
  let speed = DEFAULT_SPEED;
  let writing = Promise.resolve();
  const listeners = new Set();
  const times = { factor: 1, wait: (ms) => ms, rng: Math.random }; // the tests make everything quicker

  function show() {
    // `watching`: the player has nothing more to do here than to look on.
    table = state && { ...game.table({ ...state, me: ME, view: game.view(state.match, ME), thinking: state.held ? null : computers.thinking }), watching: !game.done(state.match) && Boolean(game.out?.(state.match, ME)) };
    listeners.forEach((l) => l());
  }
  const subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const currentTable = () => table;

  /** Saving happens in order and never holds up the game. */
  function save(task) {
    writing = writing.then(task).catch((e) => console.warn('This match could not be saved:', e?.message));
  }

  const viewOf = (id) => game.view(state.match, id);

  function seat(next) {
    clearTimeout(timer);
    computers?.stop();
    state = next;
    computers = new ComputerPlayerManager({ adapter: game.adapter, players: state.players, level: state.level, speed, extra: state.extra, memory: state.memory, pace: game.pace, rng: times.rng, wait: times.wait });
    state.memory = computers.memory;
    computers.watch(viewOf);
  }

  /* ---------- the clock */

  /** Start whatever the match is waiting for: a step that is shown for a while, a computer, or the player's clock. */
  function arm() {
    clearTimeout(timer);
    const m = state.match;
    m.deadline = null;
    m.opened = null;
    if (game.done(m)) return computers.stop();
    const shown = game.step(m);
    if (shown !== null) {
      const ms = shown * times.factor;
      m.opened = Date.now();
      m.deadline = m.opened + ms;
      timer = setTimeout(() => { game.go(m); moved(); }, ms);
      return undefined;
    }
    const id = game.turnOf(m);
    if (state.held || id === null) return computers.stop();
    if (id !== ME) return computers.turn({ id, key: m.turn, viewOf, hurry: game.out?.(m, ME), least: game.shown?.(m), act: (move) => { game.play(m, id, move); moved(); } });
    computers.stop();
    const full = game.seconds(state.config) * 1000;
    if (!full) return undefined;
    const rest = state.left ?? full; // a pause doesn't wind the clock back up
    m.deadline = Date.now() + rest;
    m.opened = m.deadline - full;
    timer = setTimeout(() => { game.timeUp(m); moved(); }, rest + (game.grace ?? 800) * times.factor);
    return undefined;
  }

  /** The match went on: keep what happened, start the next clock and show it. */
  function moved() {
    const { match: m, id } = state;
    computers.watch(viewOf);
    game.tidy?.(m);
    const done = game.done(m);
    state = { ...state, left: null, held: state.held && !done, finishedAt: done ? Date.now() : null }; // a result is never behind "Paused"
    arm();
    if (done) {
      const won = Boolean(game.won(m, ME));
      save(() => repo.finishSolo(id, { won }));
    } else {
      const now = JSON.parse(JSON.stringify(state)); // as it is at this moment: saving may take a while
      save(() => repo.saveSolo(id, now));
    }
    show();
  }

  /* ---------- starting, carrying on and stopping */

  /**
   * Deal a new match; it begins when the table opens. `owner`: { id, name } of whoever is signed in.
   * `company`: the computers (see createComputers), or `count` of them.
   */
  async function start({ owner, count, company = createComputers(count, times.rng), level, rules, speed: quick = speed, ...more }) {
    speed = quick;
    const players = [{ id: ME, name: owner.name }, ...company];
    const made = game.create({ ids: players.map((p) => p.id), players, rules, ...more });
    const next = { owner: String(owner.id), level, players, config: made.config, extra: made.extra ?? null, match: made.match, more, memory: null, held: false, left: null, startedAt: Date.now(), finishedAt: null };
    const id = await repo.createSolo({ owner: next.owner, game: game.id, level, state: next });
    seat({ ...next, id });
    show();
  }

  /** The table is on screen: the match goes on from where it was. False if there is none. */
  async function open({ owner, speed: quick = speed } = {}) {
    speed = quick;
    if (!state) {
      await writing;
      const found = await repo.activeSolo(String(owner), game.id);
      if (!found) return false;
      seat({ ...found.state, id: found.id, held: false, left: null });
    }
    arm();
    show();
    return true;
  }

  /** The table left the screen. Everything is saved, so it only has to stop. */
  function close() {
    clearTimeout(timer);
    computers?.stop();
    state = null;
    show();
  }

  /** The same company, the same level and rules again. */
  async function again() {
    const { owner, players, level, config, more } = state;
    await start({ owner: { id: owner, name: players[0].name }, company: players.slice(1), level, rules: config, ...(game.again ? game.again(more) : more) });
    arm();
    show();
  }

  /** Stop here, with the result so far. False if there is none, because nothing has been played yet. */
  function endNow() {
    const { match: m, id } = state;
    if (!game.end(m)) {
      save(() => repo.dropSolo(id));
      close();
      return false;
    }
    moved();
    return true;
  }

  /* ---------- what the player does */

  /** The player's own move, in the form the table screen sends it. The rules check everything about it. */
  function play(move) {
    if (state.held) carryOn();
    game.play(state.match, ME, move);
    moved();
  }

  /** On from something that waits for the player, such as the result of a round. */
  function next(payload) {
    game.next(state.match, payload);
    moved();
  }

  /** A break, or the app went to the background: the clock stops and the computers wait. */
  function hold() {
    if (!state || state.held || game.done(state.match)) return;
    const m = state.match;
    const mine = game.step(m) === null && game.turnOf(m) === ME;
    state = { ...state, held: true, left: mine && m.deadline ? Math.max(5000, m.deadline - Date.now()) : null };
    if (game.step(m) === null) arm(); // something that is being shown just runs to its end
    show();
  }

  function carryOn() {
    if (!state?.held) return;
    state = { ...state, held: false };
    if (game.step(state.match) === null) arm();
    show();
  }

  /** The player is out and only watching: play the rest at once, up to the next result. */
  function skip() {
    if (!state) return;
    clearTimeout(timer);
    computers.stop();
    const m = state.match;
    for (let i = 0; i < 20000 && !game.done(m) && !(i && game.pause?.(m)); i++) {
      if (game.step(m) !== null) game.go(m);
      else {
        const id = game.turnOf(m);
        if (id === null || id === ME) break;
        game.play(m, id, decide(game.adapter, { view: viewOf(id), me: id, memory: state.memory[id], level: state.level, extra: state.extra, rng: times.rng }));
      }
      computers.watch(viewOf);
    }
    moved();
  }

  return {
    id: game.id,
    game,
    times,
    useTable: () => useSyncExternalStore(subscribe, currentTable, currentTable),
    currentTable,
    /** Resolves once everything so far has been written. */
    settled: () => writing,
    start,
    open,
    close,
    again,
    endNow,
    play,
    next,
    hold,
    carryOn,
    skip,
  };
}
