/** Easy, Medium and Hard: how long a computer thinks. How well it plays is up to each game's adapter. */
export const LEVELS = [
  { id: 'easy', think: [1900, 3200] },
  { id: 'medium', think: [1300, 2300] },
  { id: 'hard', think: [900, 1700] },
];
export const DEFAULT_LEVEL = 'medium';
export const isLevel = (id) => LEVELS.some((l) => l.id === id);

/** How quickly the computers play altogether: a setting of the player. */
export const SPEEDS = [
  { id: 'relaxed', factor: 1.5 },
  { id: 'normal', factor: 1 },
  { id: 'quick', factor: 0.55 },
];
export const DEFAULT_SPEED = 'normal';

/** How long a computer thinks about this turn, in ms. `pace`: games with many short turns think less about each. */
export function thinkMs({ level, speed = DEFAULT_SPEED, pace = 1, rng = Math.random }) {
  const [from, to] = (LEVELS.find((l) => l.id === level) ?? LEVELS[1]).think;
  const factor = SPEEDS.find((s) => s.id === speed)?.factor ?? 1;
  return Math.round((from + (to - from) * rng()) * factor * pace);
}
