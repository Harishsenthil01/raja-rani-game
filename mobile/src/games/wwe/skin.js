/**
 * What makes a game at this table look, read and play like itself. WWE Cards' own is the default, so its screens need
 * nothing round them. Cricket Cards uses the same table, lobby, results and pages with a skin of its own
 * (games/cricket/skin.js, put round its pages in app/(app)/cricket/_layout.js):
 *
 *   gameId    the server's id. Its words come first too: tr('wwe.pot') says 'cricket.pot' there, if that exists
 *   base      where its pages live
 *   setsPath  where the server lists what can be dealt
 *   theme     colours and letters, as in theme.js
 *   parts     what it draws itself instead of WWE's version: MiniCard, SplitCard, TrumpCard, CardBack, Ring, Trophy;
 *             and what only it has: Formats (instead of card sets), Tag (what is being played, always in view),
 *             none (what a card without a figure says), tall (how much higher than wide a card is where it is looked at
 *             alone), strip (how much wider than high your card may be while somebody else chooses)
 *   sample    the cards of "How to play": { attributes, cards, show }
 *   credit    (card) => { artist, licence } of its photo;  confetti  the colours thrown for the winner
 *   phone     a match on one phone: what createLocalMatch() makes, its Table, readRules and saveRules, and its cards:
 *             deckOf(setId), firstSets (known without asking) and allSets() (with what the server adds)
 *   solo      a match against the computer: { host, Table }
 */
import { createContext, useContext } from 'react';
import { StyleSheet } from 'react-native';
import { has, tr } from '../../platform/language';
import SoloTable from './computer/Table';
import { solo } from './computer/match';
import { creditFor } from './credits';
import LocalTable from './local/Table';
import { BASE_SET, ownSets, phoneDeck } from './local/cards';
import * as match from './local/match';
import { readRules, saveRules } from './local/rules';
import { ARENA } from './theme';

const SkinCtx = createContext(null);
/** <Skin value={…}> round the pages of another game. */
export const Skin = SkinCtx.Provider;
const WWE = {
  gameId: 'wwe', base: '/wwe', setsPath: '/wwe/sets', theme: ARENA, parts: {}, tr, credit: creditFor, confetti: ['#e0202e', '#f7c948', '#ffffff', '#8f95a6', '#ff7d85'],
  phone: { ...match, Table: LocalTable, readRules, saveRules, deckOf: phoneDeck, firstSets: [BASE_SET], allSets: async () => [BASE_SET, ...await ownSets()] },
  solo: { host: solo, Table: SoloTable },
};

/** The words of a game at this table: its own where it has them, else WWE's. */
export const wordsOf = (gameId) => (key, ...rest) => {
  const own = key.startsWith('wwe.') && `${gameId}.${key.slice(4)}`;
  return tr(own && has(own) ? own : key, ...rest);
};

/**
 * Styles that follow the skin. `const useLook = themed((c, f) => ({ … }))` at the end of a file, and in a component
 * `const { c, f, s, tr } = useLook()`: colours, letters, the styles, and everything in the skin itself.
 */
export function themed(make, name = 's') {
  const made = new WeakMap();
  return function useLook() {
    const skin = useContext(SkinCtx) ?? WWE;
    let look = made.get(skin);
    if (!look) {
      const { c, f } = skin.theme;
      made.set(skin, look = { ...skin, c, f, [name]: StyleSheet.create(make(c, f)) });
    }
    return look;
  };
}
/** The same for a component without styles of its own. */
export const useSkin = themed(() => ({}));
