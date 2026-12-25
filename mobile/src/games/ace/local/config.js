// COPY of server/src/games/ace/config.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: limits, the choices a host can make, and the cleaner that every incoming config passes
// through. Nothing here knows about sockets or the database.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

import { SETS } from './penalty.js';

export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 8,
  rounds: { min: 1, max: 52 }, // one penalty card each
  turnSeconds: { min: 10, max: 120 },
  limitCards: { min: 1, max: 12 },
};

/** How long each step is shown, in ms. */
export const PACE = {
  dealMs: 5400, // the cards go round, yours turn over, and there is a moment to look at them
  outMs: 1900, // everybody followed suit: the cards are shown and go out of the round
  cutMs: 2900, // somebody cut: the pile goes to whoever played the highest card
  resultMs: 21000, // the penalty card flies to the loser, and the result of the round stays up. The host can go on sooner.
  graceMs: 800, // after the clock reaches zero: online, a tap made just in time may still be on its way
};

/** Every rule the host can choose, with the words the app shows. The first option is the default. */
export const RULES = {
  limit: [
    { id: 'none', name: 'No limit', desc: 'Everyone plays every round, however many penalty cards they have.' },
    { id: 'cards', name: 'A number of penalty cards', desc: 'You choose how many are too many.' },
    { id: 'set', name: 'A set of penalty cards', desc: 'You choose which cards together are too many.' },
  ],
  atLimit: [
    { id: 'out', name: 'That player is out', desc: 'The others play on. If only one is left, they win.' },
    { id: 'end', name: 'The match ends', desc: 'The fewest penalty cards wins.' },
  ],
  limitSet: SETS.map(({ id, name, desc }) => ({ id, name, desc })),
};

export function defaultConfig() {
  return { maxPlayers: 5, rounds: 4, turnSeconds: 20, limit: 'none', limitCards: 3, limitSet: SETS[0].id, atLimit: 'out' };
}

export function sanitizeConfig(raw) {
  const errors = [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const config = defaultConfig();

  const number = (key, { min, max }, message) => {
    if (src[key] === undefined) return;
    const n = Math.round(Number(src[key]));
    if (n >= min && n <= max) config[key] = n;
    else errors.push(message);
  };
  number('maxPlayers', { min: LIMITS.minPlayers, max: LIMITS.maxPlayers }, `Players must be between ${LIMITS.minPlayers} and ${LIMITS.maxPlayers}.`);
  number('rounds', LIMITS.rounds, `Rounds must be between ${LIMITS.rounds.min} and ${LIMITS.rounds.max}.`);
  number('turnSeconds', LIMITS.turnSeconds, `The turn timer must be ${LIMITS.turnSeconds.min} to ${LIMITS.turnSeconds.max} seconds.`);
  number('limitCards', LIMITS.limitCards, `The limit must be ${LIMITS.limitCards.min} to ${LIMITS.limitCards.max} penalty cards.`);

  for (const [key, options] of Object.entries(RULES)) {
    if (src[key] === undefined) continue;
    if (options.some((o) => o.id === src[key])) config[key] = src[key];
    else errors.push('That rule is not available.');
  }
  return { config, errors };
}
