import { listNames as join, tr } from '../../platform/language';
import { rankOf, suitOf } from './local/deck';
import { penaltyFor } from './local/penalty';

export const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const oneOf = (suit) => tr(`ace.one.${suit}`);
export const manyOf = (suit) => tr(`ace.many.${suit}`);
/** 'AS' → Ace of Spades. Numbers stay numbers in every language. */
export function cardName(card) {
  const rank = rankOf(card);
  return tr(rank === 'Q' ? 'ace.card.name.Q' : 'ace.card.name', { value: tr(`ace.face.${rank}`, undefined, rank), suit: upper(manyOf(suitOf(card))) });
}
export { suitOf };

/** You, Priya and Ravi */
export const listNames = (all) => join([...all].sort((a, b) => (b === tr('common.you')) - (a === tr('common.you'))));

/** The penalty cards of a match, in words: 'the four Aces', 'Aces to Queens', or its last card. */
export function stakes(rounds) {
  const last = penaltyFor(rounds);
  const rank = rankOf(last);
  if (rounds === 52) return tr('ace.stakes.all');
  if (rounds === 4) return tr('ace.stakes.aces');
  if (rounds % 4 === 0) return 'KQJ'.includes(rank) ? tr('ace.stakes.to', { faces: tr(`ace.faces.${rank}`) }) : tr('ace.stakes.toNumber', { faces: rank });
  return tr('ace.stakes.upTo', { card: cardName(last) });
}

/** The limit in a few words, or null without one. */
export function limitLabel(config) {
  if (config.limit === 'none') return null;
  const cards = config.limit === 'cards';
  const what = cards ? tr('ace.penalties', { n: config.limitCards }) : tr(`ace.rule.limitSet.${config.limitSet}`).toLowerCase();
  return tr(`ace.limit.${config.atLimit === 'out' ? 'out' : 'ends'}${cards ? 'At' : 'With'}`, { what });
}

/** A room's rules in a few short labels. */
export function ruleLabels(config) {
  return [
    tr('common.rounds', { n: config.rounds }),
    stakes(config.rounds),
    tr('common.upTo', { n: config.maxPlayers }),
    config.turnSeconds ? tr('common.turns', { n: config.turnSeconds }) : tr('common.noTimer'),
    limitLabel(config) ?? tr('ace.limit.none'),
  ];
}

/** Why a match ended. */
export const ended = ({ reason, rounds }) => tr(`ace.ended.${reason}`, { n: rounds }, '');
