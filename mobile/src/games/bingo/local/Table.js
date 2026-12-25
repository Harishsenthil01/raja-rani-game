import { NoVoice } from '../../../state/voice';
import { BingoCtx } from '../state';
import { callOut, closeTable, endNow, fillIn, hold, localGame, rematch, takePhone } from './match';

const MOVES = { 'bingo:sheet': fillIn, 'bingo:call': callOut, 'bingo:end': endNow, 'bingo:leave': closeTable, 'bingo:again': rematch };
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
  return <BingoCtx.Provider value={table}><NoVoice>{children}</NoVoice></BingoCtx.Provider>;
}
