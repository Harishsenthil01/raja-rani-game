import { WweCtx } from '../state';
import { localGame } from '../local/match';
import { solo } from './match';

/** Lets the table screens play a match against the computer (see match.js) as if it were an online room. */
export function createSoloTable(host, game) {
  const MOVES = { pick: host.play, end: host.endNow, leave: host.close, again: host.again };
  const table = {
    connected: true,
    now: Date.now,
    game,
    send: async (event, payload) => MOVES[event.split(':')[1]](payload),
    pause: host.hold,
  };
  return function SoloTable({ children }) {
    return <WweCtx.Provider value={table}>{children}</WweCtx.Provider>;
  };
}

export default createSoloTable(solo, localGame);
