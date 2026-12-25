/**
 * The timing of the match, all of it read off one clock that runs with the server's (see clock.js),
 * so every phone shows the same thing at the same moment and a phone that joins late is in step.
 */

const EASE = {
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  both: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
};
const STEPS = 7;

/**
 * Keyframes on the clock: [[ms, value, ease?], …]. `ease` shapes the way to that keyframe.
 * unit: 'deg' for turns.
 */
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

/* A comparison: the called stat stays on screen for a moment, the cards meet in the middle and turn
   over one by one, the winner lights up, all of them are gathered into one pile, and the pile goes
   to the winner. */
export const HOLD = 420;
export const FLY = 620;
const TURN_AT = HOLD + 800; // the first card turns
const TURN_GAP = 300;
export const TURN_MS = 340;
export const turnAt = (order) => TURN_AT + order * TURN_GAP;
export function revealTimes(cards, length) {
  const verdict = turnAt(cards) + 240;
  const land = Math.max(verdict + 900, length - 330); // the pile reaches the winner
  const leave = land - 640; // it leaves the middle
  const gather = Math.max(verdict + 100, leave - 560); // the cards start to come together
  return { verdict, gather, leave, land };
}

/** While the cards turn, when each player's card is the best so far: { userId: [[from, to], …] }. */
export function leadTimes(plays, attr, end) {
  const spans = Object.fromEntries(plays.map((p) => [p.userId, []]));
  let best = null;
  plays.forEach((p, i) => {
    if (p.value === null) return;
    const at = turnAt(i) + TURN_MS * 0.7;
    if (best !== null && (attr.better === 'low' ? p.value > best : p.value < best)) return;
    if (p.value !== best) for (const list of Object.values(spans)) if (list.length && list.at(-1)[1] === end) list.at(-1)[1] = at;
    best = p.value;
    spans[p.userId].push([at, end]);
  });
  return spans;
}

/* The start: shuffle, deal, then the arrow in the middle spins and stops at whoever starts. */
export function dealTimes(length) {
  return { deal: 900, dealt: 2350, spin: 2450, chosen: length - 1500 };
}

const TURNS = 2;
/** Which way a place lies from the middle, clockwise from straight up. */
export const bearing = (from, to) => ((Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI + 360) % 360;

/**
 * The spin: the arrow turns twice, slower and slower, and stops at the starter. `steps` says which
 * place it points at from which moment on.
 */
export function spin(places, starter, from, to) {
  const round = [...places].sort((a, b) => a.angle - b.angle);
  const end = TURNS * 360 + places.find((p) => p.id === starter).angle;
  const when = (angle) => from + (1 - Math.cbrt(1 - Math.min(1, angle / end))) * (to - from);
  const steps = [];
  for (let turn = 0; turn <= TURNS; turn++) {
    round.forEach((p, i) => {
      const before = i ? round[i - 1].angle : round.at(-1).angle - 360;
      const at = turn * 360 + (before + p.angle) / 2; // halfway between two places the light moves on
      if (at >= end) return;
      const t = at <= 0 ? from : when(at);
      if (steps.length && t - steps.at(-1).at < 50) steps.pop(); // too fast to see
      steps.push({ at: t, id: p.id });
    });
  }
  if (steps.at(-1)?.id !== starter) steps.push({ at: to, id: starter });
  return { end, steps };
}
