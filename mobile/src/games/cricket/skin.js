/** Cricket Cards at the table of WWE Cards: its look, words, cards and players. What each part is for: games/wwe/skin.js. */
import { Skin, wordsOf } from '../wwe/skin';
import { CardBack, MiniCard, SplitCard, TrumpCard } from './Card';
import { Cup, Formats, Tag, Turf } from './Deco';
import './figures';
import { phone, solo } from './phone';
import { CREDITS } from './photos';
import { SAMPLE } from './samples';
import { GROUND } from './theme';

const CRICKET = {
  gameId: 'cricket', base: '/cricket', setsPath: '/cricket/formats', theme: GROUND, tr: wordsOf('cricket'),
  parts: { TrumpCard, SplitCard, MiniCard, CardBack, Ring: Turf, Trophy: Cup, Formats, Tag, none: 'N/A', strip: 6.4, tall: 1.62 },
  sample: SAMPLE,
  credit: (card) => (card && !card.photo ? CREDITS.find((x) => x.id === card.art?.stock) ?? null : null),
  confetti: ['#35b2ff', '#ff5570', '#ffffff', '#ffce47', '#7a5cff'],
  phone, solo,
};

export default function CricketSkin({ children }) {
  return <Skin value={CRICKET}>{children}</Skin>;
}
