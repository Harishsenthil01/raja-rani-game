// COPY of server/src/game/engine.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Pure Raja Rani round engine. No I/O, no timers: the room manager drives it.
//
// Model
//  - deck: role snapshots in priority order (deck[0] = Raja … deck[last] = Thief).
//  - hands: userId -> deck index. Server-only, never sent whole until the round ends.
//  - revealed: userId -> deck index, public. Nobody holds a revealed card beyond deck[step].
//  - The seeker holds deck[step] and must find the holder of the next card: see targetOf().
//  - Nobody plays for the seeker. If their time runs out they score 0, the card they were looking for stays
//    secret, and whoever holds it has the next turn. Only that player is told: the others see that the turn is
//    with the Mandri, say, but not who it is (see isSecret). They give themselves away by their own move.
//  - gone: cards of players who left the game. They are out of play, so the chain skips them.
//  - The round ends when there is nobody left to look for.

import { buildDeck } from './config.js';

export class GameError extends Error {}

export function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function dealRound({ number, playerIds, config, rng = Math.random }) {
  const deck = buildDeck(config, playerIds.length).map((r) => ({ ...r }));
  const order = shuffle(deck.map((_, i) => i), rng);
  const hands = {};
  playerIds.forEach((uid, i) => { hands[uid] = order[i]; });
  const seekerId = playerIds.find((uid) => hands[uid] === 0);
  return {
    number,
    deck,
    seats: playerIds.slice(),
    hands,
    revealed: { [seekerId]: 0 }, // The first role always announces itself.
    step: 0,
    turn: 1, // goes up with every move, so a second or late tap can't count for the next one
    seekerId,
    cleared: [],
    misses: 0,
    penalties: {},
    forfeits: {}, // userId -> true: ran out of time (or misses) and scores 0 this round
    missedOut: {}, // userId -> true: it was the misses, not the time
    stats: {},
    log: [{ kind: 'deal', seekerId, role: 0, at: Date.now() }],
    gone: [], // deck indexes that left the game with their player
    phase: 'reveal',
    turnDeadline: null,
  };
}

/** The first card after `from` that is still in play, or null. */
function cardAfter(round, from) {
  for (let i = from + 1; i < round.deck.length; i++) if (!round.gone?.includes(i)) return i;
  return null;
}

/** The card the seeker is looking for (its place in the deck), or null if there is none left. */
export const targetOf = (round) => cardAfter(round, round.step);

/** The turn is with somebody the others don't know yet. */
export const isSecret = (round) => round.phase === 'seeking' && round.seekerId !== null && !(round.seekerId in round.revealed);

const bump = (round, uid, key) => {
  const s = (round.stats[uid] ??= { correct: 0, wrong: 0 });
  s[key] += 1;
};

/** Players the current seeker may accuse. */
export function candidates(round) {
  if (round.phase !== 'seeking') return [];
  return round.seats.filter(
    (uid) => uid !== round.seekerId && !(uid in round.revealed) && !round.cleared.includes(uid),
  );
}

function holderOf(round, index) {
  return round.seats.find((uid) => round.hands[uid] === index);
}

export const turnOf = (round) => round.turn ?? 0; // a round saved by an older version has none yet

/** The turn goes to whoever holds the next card. Whether the others learn who that is, is up to the caller. */
function passOn(round) {
  round.step = targetOf(round);
  round.seekerId = holderOf(round, round.step);
  round.cleared = [];
  round.misses = 0;
  endIfNobodyIsLeft(round);
}

function endIfNobodyIsLeft(round) {
  if (targetOf(round) !== null) return;
  round.phase = 'done';
  round.seekerId = null;
}

function advance(round, foundId) {
  round.revealed[foundId] = targetOf(round);
  passOn(round);
}

/**
 * Apply the seeker's accusation. Mutates `round` and returns the public events it produced.
 * turn: the turn the player was looking at (older apps don't send it, and are not checked)
 */
export function applyGuess(round, { seekerId, accusedId, config, rng = Math.random, turn }) {
  if (round.phase !== 'seeking') throw new GameError('It is not time to guess.');
  if (seekerId !== round.seekerId) throw new GameError('It is not your turn.');
  if (turn !== undefined && Number(turn) !== turnOf(round)) throw new GameError('That turn is already over.');
  if (!candidates(round).includes(accusedId)) throw new GameError('You cannot pick that player.');
  round.turn = turnOf(round) + 1;

  const step = round.step;
  const target = targetOf(round);
  round.revealed[seekerId] = step; // nobody may have known it until now, but this move gives them away
  const events = [];
  const base = { seekerId, accusedId, seekerRole: step, targetRole: target, cause: 'player', at: Date.now() };

  if (round.hands[accusedId] === target) {
    bump(round, seekerId, 'correct');
    advance(round, accusedId);
    events.push({ kind: 'correct', ...base });
  } else {
    bump(round, seekerId, 'wrong');
    round.misses += 1;
    const rule = config.wrongGuessRule;
    if (rule === 'swap') {
      // The accused takes the seeker's (public) card and becomes the new seeker.
      const accusedCard = round.hands[accusedId];
      round.hands[accusedId] = step;
      round.hands[seekerId] = accusedCard;
      delete round.revealed[seekerId];
      round.revealed[accusedId] = step;
      round.seekerId = accusedId;
      events.push({ kind: 'wrong', rule, ...base, newSeekerId: accusedId });
    } else if (rule === 'reshuffle') {
      const hidden = round.seats.filter((uid) => !(uid in round.revealed));
      const cards = shuffle(hidden.map((uid) => round.hands[uid]), rng);
      hidden.forEach((uid, i) => { round.hands[uid] = cards[i]; });
      events.push({ kind: 'wrong', rule, ...base, newSeekerId: seekerId });
    } else {
      const penalty = config.penaltyAmount;
      round.penalties[seekerId] = (round.penalties[seekerId] ?? 0) + penalty;
      round.cleared.push(accusedId);
      events.push({ kind: 'wrong', rule, ...base, newSeekerId: seekerId, penalty });
    }

    if (config.maxMissesPerTurn > 0 && round.misses >= config.maxMissesPerTurn) {
      // Too many misses: whoever made the last wrong guess scores 0 this round, the target is revealed and
      // the chain moves on. After a swap the accused holds the seeker's card, but they guessed nothing wrong.
      const found = holderOf(round, target);
      (round.forfeits ??= {})[seekerId] = true;
      (round.missedOut ??= {})[seekerId] = true;
      advance(round, found);
      events.push({ kind: 'giveup', seekerId, accusedId: found, seekerRole: step, targetRole: target, at: Date.now() });
    }
  }

  round.log.push(...events);
  return events;
}

/**
 * The seeker's time ran out without a move: they score 0 this round. Nobody guesses for them, and nobody learns
 * who they were looking for. The turn goes on to that player, who alone is told.
 */
export function applyTimeout(round) {
  if (round.phase !== 'seeking') throw new GameError('It is not time to guess.');
  const { seekerId, step } = round;
  const ev = { kind: 'late', seekerId, seekerRole: step, targetRole: targetOf(round), at: Date.now(), ...(isSecret(round) && { secret: true }) };
  bump(round, seekerId, 'wrong');
  (round.forfeits ??= {})[seekerId] = true;
  round.turn = turnOf(round) + 1;
  passOn(round);
  round.log.push(ev);
  return [ev];
}

/**
 * A player is out of the game. Their card goes with them and the others play the round to its end. If it was
 * their turn, it goes to whoever holds the next card. Returns true if somebody has to think again: the turn or
 * the card that is looked for has changed.
 */
export function removePlayer(round, userId, why = 'left') {
  if (round.phase === 'done' || !round.seats.includes(userId)) return false;
  const card = round.hands[userId];
  const wanted = targetOf(round);
  const had = round.seekerId === userId;
  round.seats = round.seats.filter((id) => id !== userId);
  round.cleared = round.cleared.filter((id) => id !== userId);
  for (const list of [round.hands, round.revealed, round.penalties, round.forfeits ?? {}, round.stats]) delete list[userId];
  (round.gone ??= []).push(card);
  round.log.push({ kind: 'out', userId, role: card, why, at: Date.now() });
  if (had) {
    if (targetOf(round) === null) round.phase = 'done';
    else {
      passOn(round);
      if (round.phase === 'reveal') round.revealed[round.seekerId] = round.step; // the first role always announces itself
    }
  } else endIfNobodyIsLeft(round);
  const changed = had || targetOf(round) !== wanted;
  if (changed) round.turn = turnOf(round) + 1;
  // The seeker looks for another card from now on: whoever was wrong before may well be the right one now.
  if (changed && !had) Object.assign(round, { cleared: [], misses: 0 });
  return changed;
}

const LOG = 30; // the latest moves are enough for every screen

/** Final per-player results for a finished round. */
export function roundResults(round) {
  return round.seats
    .map((uid) => {
      const idx = round.hands[uid];
      const role = round.deck[idx];
      const penalty = round.penalties[uid] ?? 0;
      const forfeit = !!round.forfeits?.[uid];
      return {
        userId: uid,
        roleIndex: idx,
        roleName: role.name,
        roleAmount: role.amount,
        penalty,
        forfeit,
        missedOut: forfeit && !!round.missedOut?.[uid],
        earned: forfeit ? 0 : role.amount - penalty,
        correct: round.stats[uid]?.correct ?? 0,
        wrong: round.stats[uid]?.wrong ?? 0,
      };
    })
    .sort((a, b) => a.roleIndex - b.roleIndex);
}

/**
 * The slice of a round one viewer is allowed to see. Hidden cards stay hidden
 * until the round is over; a spectator (not seated) sees only public data.
 */
export function viewRound(round, viewerId) {
  if (!round) return null;
  const done = round.phase === 'done';
  const isSeeker = round.seekerId === viewerId;
  const secret = isSecret(round);
  const shown = (id) => done || id === viewerId || id in round.revealed;
  // A turn that nobody was told about stays that way, also in the log.
  const open = (e) => (e.secret && !shown(e.seekerId) ? { ...e, seekerId: null } : e);
  return {
    number: round.number,
    deck: round.deck.map(({ id, name, amount, icon, color }) => ({ id, name, amount, icon, color })),
    seats: round.seats,
    myRole: viewerId in round.hands ? round.hands[viewerId] : null,
    revealed: done ? { ...round.hands } : { ...round.revealed },
    step: round.step,
    turn: turnOf(round),
    seekerId: secret && !isSeeker ? null : round.seekerId,
    secret, // the turn is with somebody the others don't know
    targetRole: done ? null : targetOf(round),
    gone: round.gone ?? [],
    candidates: isSeeker ? candidates(round) : [],
    cleared: round.cleared,
    misses: round.misses,
    penalties: round.penalties,
    forfeits: Object.fromEntries(Object.entries(round.forfeits ?? {}).filter(([id]) => shown(Number(id)))),
    log: round.log.slice(-LOG).map(open),
    logFrom: Math.max(0, round.log.length - LOG), // how many older entries are left out
    phase: round.phase,
    turnDeadline: round.turnDeadline,
  };
}
