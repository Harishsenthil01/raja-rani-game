import { CREDITS } from './photos';

/** Whose photo a card shows, when it's one that came with the app. */
export const creditFor = (card) => (card && !card.photo && card.art?.stock ? CREDITS.find((x) => x.id === card.art.stock) ?? null : null);
