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

/**
 * A call: the number flies from whoever called it to the note in the middle, from there to every sheet
 * at once, and is crossed out. Then complete lines are coloured in, one after the other, and the
 * letters are crossed out. With the last letter it's BINGO.
 */
export function callTimes({ gained }) {
  const land = 560;
  const send = 940;
  const cross = 1330;
  const lines = cross + 400;
  const most = Math.max(1, ...Object.values(gained));
  const letters = lines + 330 + (most - 1) * 260;
  return { land, send, cross, lines, letters, win: letters + 520 };
}

/** The start: a sheet for everyone, the numbers are written on yours, and the pencil spins to pick who begins. */
export function startTimes(length) {
  return { deal: 150, write: 1000, spin: 2700, chosen: length - 1650, go: length - 1050, there: length - 420 };
}

const TURNS = 2;
/** Which way a place lies from the middle, clockwise from straight up. */
export const bearing = (from, to) => ((Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI + 360) % 360;

/** The spin: slower and slower, until it stops at the starter. `steps` says whom it points at from which moment on. */
export function spin(places, starter, from, to) {
  const round = [...places].sort((a, b) => a.angle - b.angle);
  const end = TURNS * 360 + places.find((p) => p.id === starter).angle;
  const when = (angle) => from + (1 - Math.cbrt(1 - Math.min(1, angle / end))) * (to - from);
  const steps = [];
  for (let turn = 0; turn <= TURNS; turn++) {
    round.forEach((p, i) => {
      const before = i ? round[i - 1].angle : round.at(-1).angle - 360;
      const at = turn * 360 + (before + p.angle) / 2; // halfway between two places it moves on
      if (at >= end) return;
      const t = at <= 0 ? from : when(at);
      if (steps.length && t - steps.at(-1).at < 50) steps.pop(); // too fast to see
      steps.push({ at: t, id: p.id });
    });
  }
  if (steps.at(-1)?.id !== starter) steps.push({ at: to, id: starter });
  return { end, steps };
}
