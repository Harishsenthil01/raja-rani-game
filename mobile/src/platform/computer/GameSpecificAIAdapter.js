/**
 * What a game teaches the computer. Everything else (who the computers are, when it is their turn, how
 * long they think, saving) is the same for all games and lives in this folder.
 *
 * A computer never sees more than a person in its seat would: all it is given is `view`, which is what
 * the game's viewMatch() makes for that one player, and what it has noticed itself in views before.
 * The level changes how well it plays, never what it knows or what it may do.
 *
 * To add a game: extend this, put it in games/<id>/computer/, and hand it to createSoloMatch().
 */
export class GameSpecificAIAdapter {
  /** An empty notebook for one computer. Plain data: it is saved with the match. */
  memory() {
    return {};
  }

  /** Something happened at the table. Write down what somebody with a good memory would have noticed. */
  observe(memory, view, me) {} // eslint-disable-line no-unused-vars

  /** Every move the rules allow right now, as a list of plain values. */
  legal(view, me) { // eslint-disable-line no-unused-vars
    return [];
  }

  /**
   * One of the legal moves.
   *   level   'easy': anything that is allowed; 'medium': sensible; 'hard': as well as the view and the memory allow
   *   extra   whatever the game wants its computers to know from the start, if everybody can know it
   *   rng     a random number from 0 to 1
   */
  choose({ legal, rng }) {
    return pick(legal, rng);
  }
}

export const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length)];

/** The option with the highest score; one of them at random if several are level. */
export function best(list, score, rng = Math.random) {
  let top = -Infinity;
  let found = [];
  for (const x of list) {
    const v = score(x);
    if (v > top + 1e-9) {
      top = v;
      found = [x];
    } else if (v > top - 1e-9) found.push(x);
  }
  return pick(found, rng);
}
