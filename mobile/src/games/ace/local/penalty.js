// COPY of server/src/games/ace/penalty.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: the penalty cards. Which one a round costs depends on the number of the round alone, never
// on the player. What happens to somebody who has collected a lot of them is up to the host.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

import { RANKS, SUITS, rankOf, suitOf } from './deck.js';

/** Round 1 costs the Ace of Spades, then Clubs, Diamonds and Hearts, then the four Kings, down to the Two of Hearts. */
export const SEQUENCE = Object.freeze(RANKS.flatMap((r) => SUITS.map((s) => r + s)));
export const penaltyFor = (round) => SEQUENCE[round - 1];
/** The cards behind a list of lost rounds. */
export const penaltyCards = (rounds) => rounds.map(penaltyFor);

/** The most cards that share a rank, or a suit. */
const most = (cards, part) => Math.max(0, ...cards.map((a) => cards.filter((b) => part(b) === part(a)).length));
/**
 * Sets of penalty cards that can put a player out (or end the match). `held` looks at all the penalty
 * cards somebody has. A new set is one more line here.
 */
export const SETS = [
  { id: 'pair', name: 'Two of a kind', desc: 'Such as two Aces.', held: (cards) => most(cards, rankOf) >= 2 },
  { id: 'three', name: 'Three of a kind', desc: 'Such as three Aces.', held: (cards) => most(cards, rankOf) >= 3 },
  { id: 'four', name: 'All four of a kind', desc: 'Such as all four Aces.', held: (cards) => most(cards, rankOf) >= 4 },
  { id: 'suit', name: 'Two of the same suit', desc: 'Such as the Ace and the King of Spades.', held: (cards) => most(cards, suitOf) >= 2 },
  { id: 'every', name: 'One of every suit', desc: 'A Spade, a Club, a Diamond and a Heart.', held: (cards) => new Set(cards.map(suitOf)).size === SUITS.length },
];

/** Whether somebody with these penalty cards has reached the limit the host set. Without a limit nobody ever does. */
export function reachedLimit(cards, config) {
  if (config.limit === 'cards') return cards.length >= config.limitCards;
  if (config.limit === 'set') return SETS.find((x) => x.id === config.limitSet)?.held(cards) ?? false;
  return false;
}
