import { router } from 'expo-router';
import { BingoCtx } from '../state';
import { localGame } from '../local/match';
import { solo } from './match';

/** Whoever fills in their own sheet does that again first, on the page before the match. */
const again = () => (solo.currentTable()?.own ? router.dismissTo('/bingo/computer') : solo.again());

const MOVES = { 'bingo:call': solo.play, 'bingo:end': solo.endNow, 'bingo:leave': solo.close, 'bingo:again': again };
const table = {
  connected: true,
  now: Date.now,
  game: localGame,
  send: async (event, payload) => MOVES[event](payload),
  pause: solo.hold,
};

/** Lets the table screens play a match against the computer (see match.js) as if it were an online room. */
export default function SoloTable({ children }) {
  return <BingoCtx.Provider value={table}>{children}</BingoCtx.Provider>;
}
