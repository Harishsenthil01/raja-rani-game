// COPY of server/src/games/wwe/engine.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// WWE Cards rules: shuffling, dealing, comparing and collecting.
// Pure functions over a plain (JSON-safe) match object. No clocks, sockets or database here,
// and nothing shared with any other game. The app runs a copy of this file for Pass & Play:
// after a change, run `npm run copy-rules`.
//
// Who holds what:
//   decks[userId]  that player's cards, top card first. Set by the shuffle, then only ever
//                  changed by taking the top card and adding won cards to the bottom.
//                  Decks never leave the server: see viewMatch.
//   pot            cards in the middle, waiting for the next winner.
// Every card is always in exactly one deck or in the pot, so a finished match adds up.

import { LIMITS } from './config.js';
import { PlayError, randomInt } from './host.js';

export function shuffle(list, rng = randomInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A card's number for a stat, or null when the card has none (it then can't be called and can't win). */
export const valueOf = (card, key) => {
  const v = card?.stats?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Cards that can be played with these stats. */
export const playable = (cards, attributes) => cards.filter((c) => attributes.some((a) => valueOf(c, a.key) !== null));

export const holders = (match) => match.seats.filter((id) => match.decks[id].length > 0);
const isOut = (match, id) => match.out.some((o) => o.userId === id);
const cardCounts = (match) => Object.fromEntries(match.seats.map((id) => [id, match.decks[id].length]));

/** The first of `pool` sitting after `from`, going round the table. */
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
 * Shuffle, deal and choose who calls first. `cards` are the enabled cards of the chosen set;
 * their values are copied in, so editing the set later never changes a running match.
 */
export function createMatch({ playerIds, cards, attributes, config, rng = randomInt }) {
  if (playerIds.length < LIMITS.minPlayers) throw new PlayError(`You need at least ${LIMITS.minPlayers} players to start.`);
  const usable = playable(cards, attributes);
  const need = playerIds.length * LIMITS.minCardsEach;
  if (usable.length < need) {
    throw new PlayError(`This card set has ${usable.length} cards switched on. ${playerIds.length} players need at least ${need}.`);
  }

  // Shuffled first, then cut to size, so a big set gives a different mix of cards every match.
  const size = Math.min(config.cardLimit || LIMITS.maxDeck, LIMITS.maxDeck);
  const deck = shuffle(usable, rng).slice(0, Math.max(size, need));

  const seats = [...playerIds];
  const first = rng(seats.length);
  const decks = Object.fromEntries(seats.map((id) => [id, []]));
  // Dealt one at a time round the table, starting after the player who calls first. When the cards
  // don't divide equally, that same order decides who gets the extras (or they go to the pot), so
  // the first caller never gets both the first call and an extra card unless everyone else has one.
  const even = Math.floor(deck.length / seats.length) * seats.length;
  deck.forEach((card, i) => {
    if (i < even || config.leftover === 'deal') decks[seats[(first + 1 + i) % seats.length]].push(card.id);
  });
  const pot = config.leftover === 'pot' ? deck.slice(even).map((c) => c.id) : [];

  return {
    seats,
    attributes: structuredClone(attributes),
    cards: Object.fromEntries(deck.map((c) => [c.id, structuredClone(c)])),
    total: deck.length,
    config: structuredClone(config),
    decks,
    pot,
    out: [], // players with no cards left, in the order they went out
    round: 1,
    turn: 0, // goes up every time someone new has to call, so a late tap can't play the next turn
    tieBreak: 0, // how many tie-breaks into this round we are
    tie: null, // { ids, stat } while a tie waits for its next cards
    passes: 0,
    openerId: seats[first], // who called first this round
    callerId: seats[first],
    contenders: [...seats],
    lastWinnerId: null,
    phase: 'deal',
    deadline: null,
    showdown: null,
    event: null,
    log: [],
    scores: Object.fromEntries(seats.map((id) => [id, { won: 0, calls: 0, callsWon: 0, biggest: 0, peak: decks[id].length, stats: {} }])),
    result: null,
  };
}

// ---------- turns

function openTurn(match, callerId) {
  match.phase = 'choose';
  match.turn += 1;
  match.callerId = callerId;
  match.showdown = null;
  match.deadline = null;
}

/** After the deal: everyone's first card opens and the first player calls. */
export function begin(match) {
  if (match.phase !== 'deal') return;
  openTurn(match, match.callerId);
}

function note(match, kind, data = {}) {
  match.event = { id: (match.event?.id ?? 0) + 1, kind, ...data };
}

const attribute = (match, key) => match.attributes.find((a) => a.key === key) ?? null;
const topCard = (match, id) => match.cards[match.decks[id][0]] ?? null;

/** The stats a player's top card can call. */
export function callable(match, id) {
  const card = topCard(match, id);
  return match.attributes.filter((a) => valueOf(card, a.key) !== null).map((a) => a.key);
}

/**
 * The active player calls a stat. Everything about the call is checked here: that it is this
 * player's turn, that it is this exact turn (not a repeat or late tap), and that their card has the stat.
 */
export function callStat(match, { userId, stat, turn, cause = 'player' }) {
  if (match.phase === 'reveal' && turn === match.turn) throw new PlayError('The stat has already been called.');
  if (match.phase !== 'choose') throw new PlayError('Wait for the next round.');
  if (!match.seats.includes(userId)) throw new PlayError('You are not playing in this match.');
  if (userId !== match.callerId) throw new PlayError('It is not your turn.');
  if (Number(turn) !== match.turn) throw new PlayError('That turn is already over.');
  if (!attribute(match, stat)) throw new PlayError('Pick one of the stats on your card.');
  if (!callable(match, userId).includes(stat)) throw new PlayError('Your card has no value for that. Pick another stat.');
  const score = match.scores[userId];
  score.calls += 1;
  if (cause === 'player') score.stats[stat] = (score.stats[stat] ?? 0) + 1;
  return showdown(match, stat, cause);
}

/** Who has the best value. No value never beats a value; if nobody has one, everybody ties. */
function best(plays, attr) {
  const values = plays.map((p) => p.value).filter((v) => v !== null);
  if (!values.length) return plays.map((p) => p.userId);
  const top = attr.better === 'low' ? Math.min(...values) : Math.max(...values);
  return plays.filter((p) => p.value === top).map((p) => p.userId);
}

/** Every contender's top card is compared on one stat, and the cards move. */
function showdown(match, stat, cause) {
  const attr = attribute(match, stat);
  const before = cardCounts(match);
  const potBefore = match.pot.length;
  const plays = match.contenders.map((userId) => {
    const cardId = match.decks[userId].shift();
    return { userId, cardId, value: valueOf(match.cards[cardId], stat) };
  });

  const tied = best(plays, attr);
  let winnerId = tied.length === 1 ? tied[0] : null;
  let by = 'stat';
  let decider = null;
  let again = [];
  if (winnerId === null) {
    // A tie: whoever still has a card plays on for the pot. Someone whose last card tied has none
    // left to play, so they are out unless nobody at all can play on.
    const pool = match.config.tieRule === 'tied' ? tied : match.contenders;
    again = pool.filter((id) => match.decks[id].length > 0);
    if (again.length === 1) {
      winnerId = again[0];
      by = 'last';
    } else if (again.length === 0) {
      ({ winnerId, decider } = countBack(match, plays, tied, stat));
      by = 'countback';
    }
  }

  const table = plays.map((p) => p.cardId);
  if (winnerId === null) {
    match.pot.push(...table);
    match.tie = { ids: again, stat };
  } else {
    // Fixed order: the winner's own card, the others going round the table, then the pot.
    const start = plays.findIndex((p) => p.userId === winnerId);
    collect(match, winnerId, [...table.slice(start), ...table.slice(0, start)]);
    match.tie = null;
  }

  const entry = {
    n: (match.log.at(-1)?.n ?? 0) + 1, // comparisons so far, counting tie-breaks
    turn: match.turn,
    round: match.round,
    tieBreak: match.tieBreak,
    callerId: match.callerId,
    stat,
    cause,
    plays,
    tied: tied.length > 1 ? tied : [],
    winnerId,
    by,
    decider,
    collected: winnerId === null ? 0 : table.length + potBefore,
    pot: match.pot.length,
  };
  match.log.push(entry);
  match.showdown = { ...entry, before, potBefore };
  match.phase = 'reveal';
  match.deadline = null;
  match.passes = 0;
  markEmpty(match);
  return entry;
}

/** The winner takes the table and the pot, added to the bottom of their deck. */
function collect(match, winnerId, table) {
  const haul = [...table, ...match.pot];
  match.pot = [];
  match.lastWinnerId = winnerId;
  match.decks[winnerId].push(...haul);
  const s = match.scores[winnerId];
  s.won += 1;
  if (winnerId === match.callerId && table.length) s.callsWon += 1;
  s.biggest = Math.max(s.biggest, haul.length);
  s.peak = Math.max(s.peak, match.decks[winnerId].length);
}

/**
 * Nobody in the tie has another card. The cards just shown decide it: the other stats are compared
 * in the order printed on the card, and if every one is level the caller takes it.
 */
function countBack(match, plays, tied, stat) {
  let left = tied;
  for (const attr of match.attributes) {
    if (attr.key === stat) continue;
    left = best(plays.filter((p) => left.includes(p.userId)).map((p) => ({ userId: p.userId, value: valueOf(match.cards[p.cardId], attr.key) })), attr);
    if (left.length === 1) return { winnerId: left[0], decider: attr.key };
  }
  return { winnerId: left.includes(match.callerId) ? match.callerId : nextSeat(match, match.callerId, left), decider: null };
}

function markEmpty(match) {
  for (const id of match.seats) {
    if (!match.decks[id].length && !isOut(match, id)) match.out.push({ userId: id, round: match.round, reason: 'cards' });
  }
}

/** Move on from a shown result: the next tie-break card, the next round, or the end of the match. */
export function advance(match) {
  if (match.phase !== 'reveal') return;
  if (endIfWon(match)) return;

  if (match.tie) {
    const { stat } = match.tie;
    const ids = match.tie.ids.filter((id) => match.decks[id].length > 0); // someone may have left meanwhile
    match.tie = null;
    if (ids.length > 1) {
      match.tieBreak += 1;
      match.contenders = ids;
      openTurn(match, ids.includes(match.callerId) ? match.callerId : nextSeat(match, match.callerId, ids));
      if (match.config.tieRule === 'same') showdown(match, stat, 'tie');
      return;
    }
    if (ids.length === 1) award(match, ids[0]);
    if (endIfWon(match)) return;
  }
  nextRound(match);
}

/** One player gets the pot because nobody is left to play against them for it. */
function award(match, id) {
  const cards = match.pot.length;
  collect(match, id, []);
  note(match, 'pot', { userId: id, cards });
}

function nextRound(match) {
  const alive = holders(match);
  if (match.config.maxRounds && match.round >= match.config.maxRounds) return finish(match, 'round_limit');
  // The round's winner calls next, or the turn moves round the table from whoever opened this round.
  const from = match.config.nextTurn === 'winner' ? match.lastWinnerId ?? match.callerId : match.openerId;
  const callerId = match.config.nextTurn === 'winner' && alive.includes(from) ? from : nextSeat(match, from, alive);
  match.round += 1;
  match.tieBreak = 0;
  match.passes = 0;
  match.contenders = alive;
  match.openerId = callerId;
  openTurn(match, callerId);
}

/** With one player holding cards there is nobody left to play: they take the pot and win. */
function endIfWon(match) {
  const alive = holders(match);
  if (alive.length > 1) return false;
  if (alive.length === 1 && match.pot.length) match.decks[alive[0]].push(...match.pot.splice(0));
  finish(match, match.out.at(-1)?.reason === 'left' ? 'last_player' : 'all_cards');
  return true;
}

// ---------- when someone doesn't call

/** The caller ran out of time (or is offline). Follows the host's timeout rule. */
export function timeUp(match, { cause = 'timeout', rng = randomInt } = {}) {
  if (match.phase !== 'choose') return;
  const userId = match.callerId;
  const rule = match.config.timeoutRule;

  if (rule === 'forfeit') {
    match.pot.push(match.decks[userId].shift());
    note(match, 'forfeit', { userId, cause });
    markEmpty(match);
    if (!match.decks[userId].length) match.contenders = match.contenders.filter((id) => id !== userId);
    if (endIfWon(match)) return;
    if (match.contenders.length === 1) {
      // Only in a tied-players tie-break: the other player gets the pot unopposed.
      award(match, match.contenders[0]);
      return nextRound(match);
    }
    return openTurn(match, nextSeat(match, userId, match.contenders));
  }

  if (rule === 'pass' && match.passes < match.contenders.length - 1) {
    match.passes += 1;
    note(match, 'pass', { userId, cause });
    return openTurn(match, nextSeat(match, userId, match.contenders));
  }

  const options = callable(match, userId);
  callStat(match, { userId, stat: options[rng(options.length)], turn: match.turn, cause });
}

/** A player leaves for good: their cards go to the pot, so the rest can still collect them all. */
export function removePlayer(match, userId, why = 'left') {
  if (match.phase === 'done' || !match.seats.includes(userId) || isOut(match, userId)) return;
  // They have just collected the last card: the win stands even if they leave before the final screen.
  if (match.phase === 'reveal' && holders(match).length === 1 && match.decks[userId].length) return;
  const cards = match.decks[userId].length;
  match.pot.push(...match.decks[userId].splice(0));
  match.out.push({ userId, round: match.round, reason: 'left', ...(why !== 'left' && { why }) });
  match.contenders = match.contenders.filter((id) => id !== userId);
  if (match.tie) match.tie.ids = match.tie.ids.filter((id) => id !== userId);
  note(match, 'left', { userId, cards, why });

  if (match.phase === 'reveal') return; // the result on screen stands; advance() sorts out the rest
  if (endIfWon(match)) return;
  if (match.contenders.length === 1) {
    award(match, match.contenders[0]);
    return nextRound(match);
  }
  if (match.openerId === userId) match.openerId = nextSeat(match, userId, match.contenders);
  if (match.callerId === userId) {
    const next = nextSeat(match, userId, match.contenders);
    if (match.phase === 'deal') match.callerId = next;
    else openTurn(match, next);
  }
}

// ---------- the end

/** Stop now: most cards wins. */
export function endMatch(match, reason = 'host') {
  if (match.phase !== 'done') finish(match, reason);
}

function finish(match, reason) {
  const outAt = new Map(match.out.map((o, i) => [o.userId, { ...o, at: i }]));
  const rows = match.seats.map((userId) => ({ userId, cards: match.decks[userId].length, out: outAt.get(userId) ?? null }));
  // Most cards first; then whoever lasted longest.
  const order = (a, b) => b.cards - a.cards || (b.out?.round ?? Infinity) - (a.out?.round ?? Infinity) || (b.out?.reason === 'cards') - (a.out?.reason === 'cards');
  rows.sort((a, b) => order(a, b) || 0);
  let rank = 0;
  const standings = rows.map((r, i) => {
    if (i === 0 || order(rows[i - 1], r) !== 0) rank = i + 1;
    const { stats, ...score } = match.scores[r.userId];
    const favourite = Object.entries(stats).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { userId: r.userId, rank, cards: r.cards, outRound: r.out?.round ?? null, left: r.out?.reason === 'left', ...score, favourite };
  });
  const winners = standings.filter((s) => s.rank === 1).map((s) => s.userId);
  match.phase = 'done';
  match.deadline = null;
  match.tie = null;
  match.contenders = [];
  match.result = { reason, winnerIds: winners, winnerId: winners.length === 1 ? winners[0] : null, rounds: match.log.length ? match.log.at(-1).round : 0, standings };
}

// ---------- what a player may see

const RECENT = 8;

/**
 * The match as one player may see it. Only face-up cards are ever included: during a turn that is
 * the viewer's own top card (or everyone's, if the host plays with open cards), and at the
 * showdown the cards just compared. Deck order, coming cards and hidden cards are left out for
 * everybody, their owner included.
 */
export function viewMatch(match, viewerId) {
  const cards = {};
  if (match.phase === 'choose') {
    for (const id of match.contenders) if (id === viewerId || match.config.openCards) cards[id] = topCard(match, id);
  } else if (match.phase === 'reveal') {
    for (const p of match.showdown.plays) cards[p.userId] = match.cards[p.cardId];
  }
  const mine = match.phase === 'choose' && match.callerId === viewerId;
  return {
    phase: match.phase,
    attributes: match.attributes,
    total: match.total,
    seats: match.seats,
    counts: cardCounts(match),
    pot: match.pot.length,
    out: match.out,
    round: match.round,
    turn: match.turn,
    tieBreak: match.tieBreak,
    callerId: match.callerId,
    contenders: match.contenders,
    opened: match.opened ?? null,
    deadline: match.deadline,
    cards,
    callable: mine ? callable(match, viewerId) : [],
    showdown: match.phase === 'reveal' ? match.showdown : null,
    event: match.event,
    recent: match.log.slice(-RECENT).map(({ round, turn, callerId, stat, winnerId, collected, tied, cause }) => ({ round, turn, callerId, stat, winnerId, collected, tie: tied.length > 0, cause })),
    result: match.result,
    // The match is over, so the winner's collection can be shown.
    winnerCards: match.phase === 'done' && match.result.winnerId ? [...match.decks[match.result.winnerId]].map((id) => match.cards[id]).sort((a, b) => a.no - b.no) : null,
  };
}
