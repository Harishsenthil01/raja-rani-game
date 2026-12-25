import { useEffect } from 'react';
import { router } from 'expo-router';

let next = null; // the room to go on to as soon as the game's first screen is there

/** Enter a game: its first screen, and a room on top if there is one, behind the curtain. */
export function openGame(curtain, game, code) {
  curtain(game, () => {
    next = code ? game.room(code) : null;
    router.push(game.home);
  });
}

/**
 * The second half, for a game's first screen (<DashboardButton /> does it): on to the room that was
 * asked for. Opening both at once would start a game in a folder of its own twice, and everything it
 * hears from the server would happen twice.
 */
export function useGoOn() {
  useEffect(() => {
    const room = next;
    next = null;
    if (room) setTimeout(() => router.push(room), 0);
  }, []);
}
