/** The timing of a match. All of it is read off one clock that runs with the server's (see clock.js). */

const EASE = {
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  both: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
};
const STEPS = 7;

/** Keyframes on the clock: [[ms, value, ease?], …]. `ease` shapes the way to that keyframe. unit: 'deg' for turns. */
export function track(clock, frames, unit = '') {
  const at = [];
  const to = [];
  const add = (t, v) => {
    at.push(Math.max(t, (at.at(-1) ?? -Infinity) + 0.01)); // never two at the same moment
    to.push(unit ? `${v}${unit}` : v);
  };
  frames.forEach(([t, v, ease], i) => {
    if (i && ease) {
      const [t0, v0] = frames[i - 1];
      for (let s = 1; s < STEPS; s++) add(t0 + ((t - t0) * s) / STEPS, v0 + (v - v0) * EASE[ease](s / STEPS));
    }
    add(t, v);
  });
  return clock.t.interpolate({ inputRange: at, outputRange: to, extrapolate: 'clamp' });
}

/** How long a card takes from a hand to the table. */
export const FLY = 420;
export const WAVES = 3; // the cards are dealt in this many turns round the table, whatever the real number

/** A new round: the cards go round, yours turn over, there is a moment to look at them, and the Ace of Spades is asked for. */
export const dealTimes = (length) => ({ deal: 750, dealt: 2600, open: 2750, opened: 3400, ask: length - 1050 });

/** The cards on the table are cleared away: out of the round, or after a cut to whoever has to take them. */
export const sweepTimes = (kind) => (kind === 'cut'
  ? { tell: FLY + 60, took: 1250, gather: 1300, go: 1620, there: 2360 }
  : { tell: FLY + 60, took: 1000, gather: 880, go: 1120, there: 1640 });

/** The end of a round: its penalty card turns up in the middle and goes to the loser. Then the result is put up. */
export const RESULT = { lift: 650, big: 1250, go: 2450, there: 3150, panel: 3600 };
