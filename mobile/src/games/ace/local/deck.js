// COPY of server/src/games/ace/deck.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: the deck, shuffling and dealing it, and which card beats which. A card is written as its
// rank and its suit: 'AS' is the Ace of Spades, '10H' the Ten of Hearts.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

export const SUITS = ['S', 'C', 'D', 'H']; // spades, clubs, diamonds, hearts: the order the penalty cards come in
export const RANKS = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']; // the highest first
/** All 52 cards. The deck is fixed: nothing in the game can change a card or its value. */
export const DECK = Object.freeze(SUITS.flatMap((s) => RANKS.map((r) => r + s)));

export const suitOf = (card) => card.slice(-1);
export const rankOf = (card) => card.slice(0, -1);
/** 13 for an Ace down to 1 for a Two. */
export const strength = (card) => RANKS.length - RANKS.indexOf(rankOf(card));

const SUIT_NAMES = { S: 'Spades', C: 'Clubs', D: 'Diamonds', H: 'Hearts' };
const RANK_NAMES = { A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack' };
export const suitName = (suit) => SUIT_NAMES[suit];
export const rankName = (rank) => RANK_NAMES[rank] ?? rank;
/** 'AS' → Ace of Spades */
export const cardName = (card) => `${rankName(rankOf(card))} of ${suitName(suitOf(card))}`;

/** A fair shuffle. `rng(n)` gives a random whole number from 0 up to, not including, n. */
export function shuffle(cards, rng) {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const HAND = ['S', 'H', 'C', 'D']; // in a hand black and red take turns, so the suits are easy to tell apart
/** A hand in order: suit by suit, each from high to low. */
export const sortHand = (cards) => [...cards].sort((a, b) => HAND.indexOf(suitOf(a)) - HAND.indexOf(suitOf(b)) || strength(b) - strength(a));

/** Deal the whole deck, one card at a time round the table. When it doesn't come out even, the first few get one card more. */
export function deal(playerIds, rng) {
  const hands = Object.fromEntries(playerIds.map((id) => [id, []]));
  shuffle(DECK, rng).forEach((card, i) => hands[playerIds[i % playerIds.length]].push(card));
  for (const id of playerIds) hands[id] = sortHand(hands[id]);
  return hands;
}

/**
 * The cards of a hand that may be played: one of the suit that was led, or any card without that suit.
 *
 * `pile`: the cards this player has just taken from the table after a cut, in the order they were played. They rest
 * for one turn: whoever took them leads with a card they already had. So a card never comes straight back to the
 * table. With nothing but the pile in the hand, the card that cut is led: the cut suit would only be cut again.
 */
export function playable(hand, lead, pile = []) {
  if (lead) {
    const same = hand.filter((card) => suitOf(card) === lead);
    return same.length ? same : hand;
  }
  const own = hand.filter((card) => !pile.includes(card));
  if (own.length) return own;
  const cutter = hand.filter((card) => card === pile.at(-1));
  return cutter.length ? cutter : hand;
}

/** The highest card of the suit that was led, out of [{ userId, card }]. Cards of another suit never count. */
export function highest(table) {
  const lead = table.length ? suitOf(table[0].card) : null;
  return table.filter((x) => suitOf(x.card) === lead).reduce((best, x) => (!best || strength(x.card) > strength(best.card) ? x : best), null);
}
