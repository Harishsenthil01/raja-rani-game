import { AceCtx } from '../state';
import { localGame } from '../local/match';
import { solo } from './match';

const MOVES = { 'ace:play': solo.play, 'ace:next': solo.next, 'ace:end': solo.endNow, 'ace:leave': solo.close, 'ace:again': solo.again };
const table = {
  connected: true,
  now: Date.now,
  game: localGame,
  send: async (event, payload) => MOVES[event](payload),
  pause: solo.hold,
};

/** Lets the table screens play a match against the computer (see match.js) as if it were an online room. */
export default function SoloTable({ children }) {
  return <AceCtx.Provider value={table}>{children}</AceCtx.Provider>;
}
