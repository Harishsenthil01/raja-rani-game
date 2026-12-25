// COPY of server/src/games/wwe/config.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Match rules for WWE Cards: limits, the choices a host can make, and the cleaner that
// every incoming config passes through. Nothing here knows about sockets or the database.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 8,
  minCardsEach: 2, // the smallest deck a player can start with
  maxDeck: 48, // the most cards one match is played with; a bigger set is dealt from at random
  turnSeconds: { min: 10, max: 120 },
  maxRounds: { min: 5, max: 500 },
};

/** How long each step of a match is shown, in ms. */
export const PACE = {
  dealMs: 6200, // the cards are shuffled and dealt, and everyone sees who was picked to start
  revealMs: 4800, // the cards meet in the middle, are compared and go to the winner
  cardMs: 300, // they turn over one by one, so every card adds a little
  graceMs: 800, // after the clock reaches zero: online, a tap made just in time may still be on its way
};

/** Every rule the host can choose, with the words the app shows. The first option is the default. */
export const RULES = {
  timeoutRule: [
    { id: 'random', name: 'Random stat', desc: 'A random stat from their card is called.' },
    { id: 'pass', name: 'Lose the turn', desc: 'The next player calls instead. If everyone runs out of time, a random stat is called.' },
    { id: 'forfeit', name: 'Lose the card', desc: 'Their top card goes to the pot and the next player calls.' },
  ],
  tieRule: [
    { id: 'repick', name: 'Next card, new stat', desc: 'The cards go to the pot. Everyone plays their next card and the same player calls again.' },
    { id: 'same', name: 'Next card, same stat', desc: 'The cards go to the pot. Everyone’s next card is compared on the same stat straight away.' },
    { id: 'tied', name: 'Tied players only', desc: 'The cards go to the pot. Only the tied players play their next card for it.' },
  ],
  nextTurn: [
    { id: 'winner', name: 'Round winner', desc: 'Whoever wins the round calls the next stat.' },
    { id: 'rotate', name: 'Around the table', desc: 'The turn moves to the next player each round.' },
  ],
  leftover: [
    { id: 'deal', name: 'Dealt out', desc: 'Extra cards go one each, starting with the player after the first caller.' },
    { id: 'pot', name: 'Into the pot', desc: 'Everyone starts equal. The first round’s winner takes the extra cards.' },
  ],
};

export function defaultConfig() {
  return {
    setId: null, // null = the built-in set
    maxPlayers: LIMITS.maxPlayers,
    turnSeconds: 45,
    timeoutRule: 'random',
    tieRule: 'repick',
    nextTurn: 'winner',
    leftover: 'deal',
    openCards: false, // false: a card is seen only by its owner until the stat is called
    cardLimit: 0, // 0 = as many of the set's enabled cards as a match takes (maxDeck)
    maxRounds: 0, // 0 = play until one player has every card
  };
}

const int = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : NaN);

export function sanitizeConfig(raw) {
  const errors = [];
  const base = defaultConfig();
  const src = raw && typeof raw === 'object' ? raw : {};
  const config = { ...base };

  if (src.setId != null) {
    const id = int(src.setId);
    if (id > 0) config.setId = id;
    else errors.push('Choose a card set.');
  }

  const number = (key, lo, hi, message, zeroOk = false) => {
    if (src[key] === undefined) return;
    const n = int(src[key]);
    if ((zeroOk && n === 0) || (n >= lo && n <= hi)) config[key] = n;
    else errors.push(message);
  };
  number('maxPlayers', LIMITS.minPlayers, LIMITS.maxPlayers, `Players must be between ${LIMITS.minPlayers} and ${LIMITS.maxPlayers}.`);
  number('turnSeconds', LIMITS.turnSeconds.min, LIMITS.turnSeconds.max, `The turn timer must be ${LIMITS.turnSeconds.min} to ${LIMITS.turnSeconds.max} seconds.`);
  const fewest = LIMITS.minPlayers * LIMITS.minCardsEach;
  number('cardLimit', fewest, LIMITS.maxDeck, `A match uses ${fewest} to ${LIMITS.maxDeck} cards.`, true);
  number('maxRounds', LIMITS.maxRounds.min, LIMITS.maxRounds.max, `A round limit must be ${LIMITS.maxRounds.min} to ${LIMITS.maxRounds.max} rounds.`, true);

  for (const key of Object.keys(RULES)) {
    if (src[key] === undefined) continue;
    if (RULES[key].some((o) => o.id === src[key])) config[key] = src[key];
    else errors.push('That rule is not available.');
  }
  if (src.openCards !== undefined) config.openCards = Boolean(src.openCards);

  return { config, errors };
}
