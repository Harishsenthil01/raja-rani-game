import { choices, language, listNames as join, tr } from '../../platform/language';

const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
/** 23 → Twenty-three. In the other languages the numbers up to 64 have a word, as many as the biggest sheet has. */
export function inWords(n) {
  if (language() !== 'en') return tr('bingo.words').split(',')[n - 1] ?? String(n);
  return n < 20 ? WORDS[n - 1] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${WORDS[(n % 10) - 1].toLowerCase()}` : ''}`;
}

/** You, Priya and Ravi */
export const listNames = (all) => join([...all].sort((a, b) => (b === tr('common.you')) - (a === tr('common.you'))));

/** A room's rules in a few short labels. */
export function ruleLabels(config, game) {
  const mode = game?.modes?.find((m) => m.id === config.mode);
  return [
    mode && tr('bingo.label.sheet', mode),
    tr('common.upTo', { n: config.maxPlayers }),
    config.turnSeconds ? tr('common.turns', { n: config.turnSeconds }) : tr('common.noTimer'),
    tr('bingo.label.tie', { rule: choices('bingo', 'tieRule', game?.rules?.tieRule).find((o) => o.id === config.tieRule)?.name.toLowerCase() ?? '' }),
    config.starter === 'first' && tr('bingo.label.first'),
  ].filter(Boolean);
}
