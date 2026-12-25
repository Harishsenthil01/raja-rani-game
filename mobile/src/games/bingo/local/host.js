// The two things the rules need, for a match on one phone. The server has its own version of this
// file (server/src/games/bingo/host.js), so it is not copied from there.

/** A mistake the player can fix. Its message is written for them. */
export class PlayError extends Error {}

/** A random whole number from 0 up to, not including, n. */
export const randomInt = (n) => Math.floor(Math.random() * n);
