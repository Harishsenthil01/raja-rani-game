/** The card sets a match on this phone can be dealt from: the one in the app, and your own once they have been loaded. */
import { cacheGet } from '../../../db/repo';
import { cachedApi } from '../../../lib/cachedApi';
import { BUILT_IN } from './superstars';

const BASE = { id: null, name: BUILT_IN.name, attributes: BUILT_IN.attributes, cards: BUILT_IN.cards.map((c) => ({ ...c, id: c.no })) };
/** The set that comes with the app, as it appears in a list of sets. */
export const BASE_SET = { id: null, name: BASE.name, builtIn: true, cards: BASE.cards.length, enabled: BASE.cards.length };

const PATIENCE = 2500;

/** What the server has now; or, if it doesn't answer soon, the copy this phone kept the last time. */
async function latest(path) {
  const fresh = cachedApi(path);
  const copy = await cacheGet(`GET ${path}`).catch(() => null);
  if (!copy) return fresh;
  return Promise.race([fresh.catch(() => copy.value), new Promise((done) => { setTimeout(() => done(copy.value), PATIENCE); })]);
}

/** Your own sets with cards to play with. */
export async function ownSets() {
  const { sets } = await latest('/wwe/sets');
  return sets.filter((s) => !s.builtIn && s.enabled > 0);
}

/** Every card of a set that is switched on. */
export async function phoneDeck(setId) {
  if (setId === null) return BASE;
  const { set } = await latest(`/wwe/sets/${setId}`);
  return { id: set.id, name: set.name, attributes: set.attributes, cards: set.list.filter((c) => c.enabled) };
}
