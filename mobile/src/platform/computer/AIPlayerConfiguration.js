/** What is chosen before a match against the computer: how many, and how good. */
import { DEFAULT_LEVEL, isLevel } from './AIDifficultyManager.js';

/** How many computers a game can have next to the one player. */
export const seatsFor = ({ minPlayers, maxPlayers }) => ({ min: Math.max(1, minPlayers - 1), max: maxPlayers - 1 });

/** A choice that fits the game, whatever was saved. `usual`: the level from the settings. */
export function cleanSetup(saved, game, usual = DEFAULT_LEVEL) {
  const { min, max } = seatsFor(game);
  const count = Math.round(Number(saved?.count));
  return {
    count: Number.isFinite(count) ? Math.max(min, Math.min(max, count)) : Math.min(max, Math.max(min, 3)),
    level: isLevel(saved?.level) ? saved.level : isLevel(usual) ? usual : DEFAULT_LEVEL,
  };
}
