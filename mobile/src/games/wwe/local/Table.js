import { NoVoice } from '../../../state/voice';
import { WweCtx } from '../state';
import { phoneDeck } from './cards';
import * as match from './match';

/**
 * Lets the table screens play a match on this phone (see match.js) as if it were an online room.
 * `match`: what createLocalMatch() made; `phoneDeck(setId)`: the cards to deal again from.
 */
export function createLocalTable({ closeTable, currentTable, endNow, hold, localGame, pickStat, rematch, takePhone }, deck) {
  const MOVES = {
    pick: pickStat,
    end: endNow,
    leave: closeTable,
    again: async () => rematch(await deck(currentTable().config.setId)),
  };
  const table = {
    connected: true,
    now: Date.now,
    game: localGame,
    send: async (event, payload) => MOVES[event.split(':')[1]](payload),
    take: takePhone,
    pause: hold,
  };
  return function LocalTable({ children }) {
    return <WweCtx.Provider value={table}><NoVoice>{children}</NoVoice></WweCtx.Provider>;
  };
}

export default createLocalTable(match, phoneDeck);
