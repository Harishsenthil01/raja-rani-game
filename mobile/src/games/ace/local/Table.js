import { NoVoice } from '../../../state/voice';
import { AceCtx } from '../state';
import { closeTable, endNow, goOn, hold, localGame, playOut, rematch, takePhone } from './match';

const MOVES = { 'ace:play': playOut, 'ace:next': goOn, 'ace:end': endNow, 'ace:leave': closeTable, 'ace:again': rematch };
const table = {
  connected: true,
  now: Date.now,
  game: localGame,
  send: async (event, payload) => MOVES[event](payload),
  take: takePhone,
  pause: hold,
};

/** Lets the table screens play a match on this phone (see match.js) as if it were an online room. */
export default function LocalTable({ children }) {
  return <AceCtx.Provider value={table}><NoVoice>{children}</NoVoice></AceCtx.Provider>;
}
