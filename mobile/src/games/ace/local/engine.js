// COPY of server/src/games/ace/engine.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards' rules: rounds, turns, following suit and cutting, who loses a round and which penalty card
// that costs. Pure functions over a plain (JSON-safe) match object. No clocks, sockets or database here,
// and nothing shared with any other game. The app runs a copy of this file for Pass & Play: after a
// change, run `npm run copy-rules`.
//
// A round is one deal of all 52 cards. The Ace of Spades goes first. Everyone plays one card of the suit
// that was led, and the highest card leads next. The cards of such a turn round the table go out of the
// round. Whoever has no card of that suit cuts with any other card: that stops the turn at once, and
// whoever played the highest card of the suit takes all the cards on the table into their hand and leads
// next, with a card they already had: what they have just taken rests for that one turn. (Only the very
// first turn of a round can't be cut.) With no cards left you are safe, and the first one safe wins the round. The
// last one still holding cards loses it and gets its penalty card.
//
//   hands      userId -> their cards. Only their owner is ever sent them: see viewMatch.
//   table      what has been played in this turn round the table, in order: [{ userId, card }]
//   waste      the cards that are out of the round
//   pile       what the leader has just taken after a cut, until they have led: see playable() in deck.js
//   safe       who has got rid of all their cards in this round, in that order
//   penalties  userId -> the numbers of the rounds they lost. The card follows from the number (penalty.js).
//   log        one entry for every finished round

import { LIMITS } from './config.js';
import { deal, highest, playable, sortHand, suitOf } from './deck.js';
import { PlayError, randomInt } from './host.js';
import { afterRound, standings } from './winner.js';

const OPENING = 'AS';
const LONGEST = 300; // turns round the table: far more than any real round needs, so that every round ends

const isOut = (match, id) => match.out.some((o) => o.userId === id);
/** Everyone who is still in the match, in turn order. */
export const playing = (match) => match.seats.filter((id) => !isOut(match, id));
const holders = (match) => playing(match).filter((id) => match.hands[id].length);
/** The suit everyone has to follow, or null before the first card. */
export const leadSuit = (match) => (match.table.length ? suitOf(match.table[0].card) : null);
const each = (ids, value) => Object.fromEntries(ids.map((id) => [id, typeof value === 'function' ? value(id) : value]));

/** The first of `pool` who sits after `from`, clockwise. */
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

/** `playerIds` are in turn order, clockwise round the table. */
export function createMatch({ playerIds, config, rng = randomInt }) {
  if (playerIds.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
  const seats = [...playerIds];
  const match = {
    config: { ...config },
    seats,
    out: [], // who may not go on, in that order: { userId, round, why: 'limit' or 'left' }
    round: 0,
    dealer: rng(seats.length), // gets the first card, and with it maybe one more than the others; moves on every round
    phase: 'deal',
    turn: 0, // goes up with every card, so a late or second tap can't play the next turn
    hands: each(seats, () => []),
    table: [],
    waste: [],
    pile: [],
    safe: [],
    lap: 0, // turns round the table in this round
    leaderId: null,
    turnId: null,
    last: null, // how the turn round the table on screen ended
    left: null, // who has just left while they still had cards; forgotten as soon as the others go on
    penalties: each(seats, () => []),
    won: each(seats, 0),
    tally: each(seats, () => ({ rounds: 0, lost: 0, cuts: 0, piles: 0, taken: 0, most: 0 })),
    log: [],
    opened: null,
    deadline: null,
    event: null,
    result: null,
  };
  openRound(match, rng);
  return match;
}

function openRound(match, rng) {
  const here = playing(match);
  match.round += 1;
  match.dealer = match.seats.indexOf(nextSeat(match, match.seats[match.dealer], here));
  const from = here.indexOf(match.seats[match.dealer]);
  match.hands = { ...each(match.seats, () => []), ...deal([...here.slice(from), ...here.slice(0, from)], rng) };
  Object.assign(match, { phase: 'deal', table: [], waste: [], pile: [], safe: [], lap: 0, leaderId: null, turnId: null, last: null, left: null, deadline: null });
  for (const id of here) {
    match.tally[id].rounds += 1;
    match.tally[id].most = Math.max(match.tally[id].most, match.hands[id].length);
  }
}

/** The cards are dealt: the Ace of Spades goes to the middle by itself, and the next player follows. */
export function begin(match) {
  if (match.phase !== 'deal') return;
  // If its owner has just left, the highest spade anyone still has opens instead.
  const cards = holders(match).flatMap((userId) => match.hands[userId].map((card) => ({ userId, card })));
  const open = cards.find((x) => x.card === OPENING) ?? highest(cards.filter((x) => suitOf(x.card) === suitOf(OPENING))) ?? cards[0];
  openLap(match, open.userId);
  lay(match, open.userId, open.card);
  goOn(match);
}

// ---------- turns

/** `pile`: the cards the leader has just taken after a cut. */
function openLap(match, leaderId, pile = []) {
  match.phase = 'play';
  match.pile = pile;
  match.lap += 1;
  match.leaderId = leaderId;
  match.turnId = leaderId;
  match.table = [];
  match.last = null;
  match.left = null;
  match.turn += 1;
  match.deadline = null;
}

/** Put a card on the table. */
function lay(match, userId, card) {
  match.hands[userId] = match.hands[userId].filter((x) => x !== card);
  match.table.push({ userId, card });
  match.pile = [];
}

/** The cards a player may play now. (A match that was saved by an older version has no pile.) */
const allowed = (match, userId) => playable(match.hands[userId], leadSuit(match), match.pile ?? []);

/** Whose turn it is after a card, or what becomes of the cards on the table. */
function goOn(match) {
  const top = match.table.at(-1);
  const cut = match.lap > 1 && suitOf(top.card) !== leadSuit(match);
  const waiting = holders(match).filter((id) => !match.table.some((x) => x.userId === id));
  if (!cut && waiting.length) {
    match.phase = 'play';
    match.turnId = nextSeat(match, match.turnId, waiting);
    match.turn += 1;
    match.deadline = null;
    return;
  }
  const high = highest(match.table);
  match.phase = 'sweep';
  match.deadline = null;
  match.last = {
    kind: cut ? 'cut' : match.lap === 1 ? 'first' : 'out',
    cutId: cut ? top.userId : null,
    highId: high.userId,
    cards: match.table.length,
  };
  if (cut) match.tally[top.userId].cuts += 1;
}

/**
 * The player whose turn it is plays a card. Everything about it is checked here: that it is their turn,
 * that it is this exact turn (not a second tap or a late one), that they have the card, and that they
 * follow the suit if they can.
 */
export function playCard(match, { userId, card, turn }) {
  if (match.phase !== 'play') throw new PlayError('Wait for the next turn.');
  if (!match.seats.includes(userId)) throw new PlayError('You are not playing in this match.');
  if (userId !== match.turnId) throw new PlayError('It is not your turn.');
  if (Number(turn) !== match.turn) throw new PlayError('That turn is already over.');
  const hand = match.hands[userId];
  if (typeof card !== 'string' || !hand.includes(card)) throw new PlayError('You don’t have that card.');
  const lead = leadSuit(match);
  if (!allowed(match, userId).includes(card)) throw new PlayError(lead ? `You still have a ${SUIT[lead]}. Play one of those.` : 'You have just taken that card. Play another one first.');
  lay(match, userId, card);
  goOn(match);
}
const SUIT = { S: 'spade', H: 'heart', C: 'club', D: 'diamond' };

/** The player ran out of time: a random card that they may play is played. Whoever isn't there at all is waited for (platform/absence.js). */
export function timeUp(match, { rng = randomInt } = {}) {
  if (match.phase !== 'play') return;
  const cards = allowed(match, match.turnId);
  playCard(match, { userId: match.turnId, card: cards[rng(cards.length)], turn: match.turn });
}

/** Go on from what was shown: the cards on the table are cleared away, or the next round is dealt. */
export function advance(match, { rng = randomInt } = {}) {
  if (match.phase === 'result') return nextRound(match, { rng });
  if (match.phase !== 'sweep') return;
  const { kind, highId } = match.last;
  const cards = match.table.map((x) => x.card);
  const order = match.table.map((x) => x.userId);
  const taken = kind === 'cut' && !isOut(match, highId);
  if (taken) {
    match.hands[highId] = sortHand([...match.hands[highId], ...cards]);
    const t = match.tally[highId];
    t.piles += 1;
    t.taken += cards.length;
    t.most = Math.max(t.most, match.hands[highId].length);
  } else match.waste.push(...cards);
  match.table = [];

  // Whoever has nothing left is safe. If that goes for several, the one who played first was first.
  for (const id of order) if (!isOut(match, id) && !match.hands[id].length && !match.safe.includes(id)) match.safe.push(id);
  settle(match, highId, taken ? cards : []);
}

/** Between two turns round the table: the next one starts, or the round is over. `from` led or would lead; `pile`: what they have just taken. */
function settle(match, from, pile) {
  const here = holders(match);
  if (here.length > 1 && match.lap < LONGEST) return here.includes(from) ? openLap(match, from, pile) : openLap(match, nextSeat(match, from, here));
  // The last one with cards loses, unless the only other one has just left: then it was them.
  if (here.length === 1) return closeRound(match, match.left ?? here[0]);
  // Never in real play: the round would go on for ever, so the most cards lose it.
  if (here.length) return closeRound(match, here.reduce((a, b) => (match.hands[b].length > match.hands[a].length ? b : a)));
  // The last ones ran out together: whoever had the highest card would have to go on, and loses.
  match.safe = match.safe.filter((id) => id !== from);
  closeRound(match, isOut(match, from) ? match.left ?? match.safe.pop() : from);
}

// ---------- the end of a round

/** The loser gets the penalty card of this round. A round is closed only once, so no card is given twice. */
function closeRound(match, loserId) {
  if (match.log.at(-1)?.round === match.round) return;
  const winnerId = match.safe[0] ?? null;
  match.penalties[loserId].push(match.round);
  match.tally[loserId].lost += 1;
  if (winnerId !== null) match.won[winnerId] += 1;
  const { out, ends } = afterRound({ config: match.config, round: match.round, stillIn: playing(match), loserId, penalties: match.penalties });
  match.log.push({ round: match.round, winnerId, loserId, order: match.safe.filter((id) => id !== loserId), left: match.hands[loserId], laps: match.lap, out, ends });
  if (out) match.out.push({ userId: loserId, round: match.round, why: 'limit' });
  match.phase = 'result';
  match.turnId = null;
  match.turn += 1;
  match.deadline = null;
  match.last = null;
}

/** On to the next round, or to the end. The turn makes sure that it is done once, however many ask for it. */
export function nextRound(match, { turn = match.turn, rng = randomInt } = {}) {
  if (match.phase !== 'result' || Number(turn) !== match.turn) throw new PlayError('The next round has already started.');
  const { ends } = match.log.at(-1);
  if (ends) return finish(match, ends);
  if (playing(match).length < LIMITS.minPlayers) return finish(match, 'last_player');
  openRound(match, rng);
}

/**
 * A player leaves for good. Their cards go out of the round and the others play on. If only one other
 * player still had cards, the one who left has lost the round.
 */
export function removePlayer(match, userId, why = 'left') {
  if (match.phase === 'done' || !match.seats.includes(userId) || isOut(match, userId)) return;
  const had = match.hands[userId].length > 0;
  match.out.push({ userId, round: match.round, why: 'left' });
  match.event = { id: (match.event?.id ?? 0) + 1, kind: 'left', userId, why };
  match.waste.push(...match.hands[userId]);
  match.hands[userId] = [];
  if (match.phase === 'result') return; // the result on screen stands; nextRound() sorts out the rest
  if (had || match.table.some((x) => x.userId === userId)) match.left = userId;
  if (playing(match).length < LIMITS.minPlayers) return finish(match, 'last_player');
  if (match.phase === 'sweep') return; // advance() sorts out the rest
  if (match.phase === 'deal') return;
  if (!match.table.length) {
    if (match.turnId === userId || holders(match).length < 2) settle(match, userId);
  } else if (match.turnId === userId) goOnWithout(match);
}

/** The player whose turn it was is gone: the next one follows, or the cards on the table are settled. */
function goOnWithout(match) {
  const waiting = holders(match).filter((id) => !match.table.some((x) => x.userId === id));
  if (waiting.length) {
    match.turnId = nextSeat(match, match.turnId, waiting);
    match.turn += 1;
    match.deadline = null;
  } else goOn(match);
}

/** How long the current step is shown, in ms. Null while a player is choosing: that is up to the turn timer. */
export function stepMs(match, pace) {
  if (match.phase === 'deal') return pace.dealMs;
  if (match.phase === 'result') return pace.resultMs;
  if (match.phase === 'sweep') return match.last.kind === 'cut' ? pace.cutMs : pace.outMs;
  return null;
}

// ---------- the end of the match

/** Stop now. Only finished rounds count. */
export function endMatch(match, reason = 'host') {
  if (match.phase !== 'done') finish(match, match.log.at(-1)?.ends ?? reason);
}

function finish(match, reason) {
  const table = standings(match);
  match.phase = 'done';
  match.turnId = null;
  match.deadline = null;
  match.last = null;
  match.table = [];
  const winnerIds = table.filter((r) => r.rank === 1 && r.out !== 'left').map((r) => r.userId);
  match.result = {
    reason,
    winnerIds,
    winnerId: winnerIds.length === 1 ? winnerIds[0] : null,
    rounds: match.log.length,
    standings: table.map((r) => ({ ...r, ...match.tally[r.userId] })),
  };
}

// ---------- what a player may see

/**
 * The match as one player may see it. It is put together from nothing, so no hidden card can slip
 * through: the only hand in it is the viewer's own. Of the others it says how many cards they have.
 */
export function viewMatch(match, viewerId) {
  const count = (id) => match.hands[id].length;
  return {
    phase: match.phase,
    rounds: match.config.rounds,
    seats: match.seats,
    out: match.out,
    round: match.round,
    turn: match.turn,
    lap: match.lap,
    leaderId: match.leaderId,
    turnId: match.turnId,
    opened: match.opened ?? null,
    deadline: match.deadline,
    table: match.table,
    counts: each(match.seats, count),
    hand: match.seats.includes(viewerId) ? match.hands[viewerId] : null,
    pile: match.phase === 'play' && match.turnId === viewerId ? match.pile ?? [] : [],
    waste: match.waste.length,
    safe: match.safe,
    last: match.last,
    idle: [], // apps up to 2.1.0 read this list
    penalties: match.penalties,
    won: match.won,
    log: match.log,
    event: match.event,
    result: match.result,
  };
}
