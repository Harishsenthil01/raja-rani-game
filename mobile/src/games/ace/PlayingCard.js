/** Everything made of card: faces, backs, the little ones next to a name, and a hand of backs. */
import { memo } from 'react';
import { Image, View } from 'react-native';
import Text from '../../lib/Text';
import Suit from './Suit';
import { BACK, FACES } from './faces';
import { cardName, rankOf, suitOf } from './local/deck';
import { CLUB, IVORY, suitInk } from './theme';
import { tr } from '../../platform/language';

export const RATIO = 1.5; // a card is this much higher than it is wide
const corner = (w) => Math.max(2.5, w * 0.075);

/**
 * One card, face up, or face down without a `card`.
 * dim   it can't be played now
 * glow  a ring in this colour
 * flat  a fine edge instead of a soft shadow, which is easier on the phone where there are many cards
 */
export const PlayingCard = memo(function PlayingCard({ card, w, dim, glow, flat, style }) {
  const h = w * RATIO;
  const borderRadius = corner(w);
  const shadow = flat ? [] : [`0px ${(w * 0.03).toFixed(1)}px ${(w * 0.09).toFixed(1)}px rgba(0,0,0,0.42)`];
  if (glow) shadow.unshift(`0px 0px 0px ${Math.max(2, w * 0.035).toFixed(1)}px ${glow}`);
  return (
    <View style={[{ width: w, height: h, borderRadius, backgroundColor: IVORY }, shadow.length > 0 && { boxShadow: shadow.join(', ') }, style]} accessible accessibilityRole="image" accessibilityLabel={card ? cardName(card) : tr('ace.card.down')}>
      <Image source={card ? FACES[card] : BACK} style={{ width: w, height: h, borderRadius }} resizeMode="stretch" fadeDuration={0} />
      {(dim || flat) && <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius, borderWidth: flat ? 0.8 : 0, borderColor: 'rgba(20,24,18,0.55)', backgroundColor: dim ? 'rgba(4,24,17,0.4)' : undefined }} />}
    </View>
  );
});

/** A penalty card next to a name: only what matters, so it can be read at any size. */
export const MiniCard = memo(function MiniCard({ card, w = 22, glow, style }) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  return (
    <View style={[{ width: w, height: w * 1.4, borderRadius: Math.max(2.5, w * 0.12), backgroundColor: IVORY, alignItems: 'center', justifyContent: 'center', borderWidth: 0.8, borderColor: 'rgba(23,23,28,0.35)', boxShadow: `${glow ? `0px 0px 0px 2px ${glow}, ` : ''}0px 1px 2px rgba(0,0,0,0.4)` }, style]} accessible accessibilityRole="image" accessibilityLabel={cardName(card)}>
      <Text style={{ fontFamily: CLUB.f.display, fontSize: w * 0.66, lineHeight: w * 0.76, letterSpacing: rank === '10' ? -w * 0.06 : 0, color: suitInk(suit) }} allowFontScaling={false}>{rank}</Text>
      <View style={{ marginTop: -w * 0.04 }}><Suit suit={suit} size={w * 0.44} /></View>
    </View>
  );
});

/** Penalty cards in a row, one over the other where there is little room. The last one is on top. */
export function MiniCards({ cards, w = 22, room = 200, fresh }) {
  if (!cards.length) return null;
  const least = w * 0.42;
  const fits = Math.max(1, Math.floor((room - w) / least) + 1);
  const shown = cards.length > fits ? cards.slice(-Math.max(1, fits - 1)) : cards;
  const more = cards.length - shown.length;
  const step = shown.length > 1 ? Math.min(w + 3, (room - w - (more ? w * 0.8 : 0)) / (shown.length - 1)) : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: w * 1.4 }} accessible accessibilityLabel={tr('ace.labelled', { cards: cards.map(cardName).join(', ') })}>
      {more > 0 && <Text style={{ fontFamily: CLUB.f.uiX, fontSize: w * 0.55, color: CLUB.c.text, marginRight: 3 }}>+{more}</Text>}
      {shown.map((card, i) => <MiniCard key={card} card={card} w={w} glow={fresh === card ? '#ff6b74' : undefined} style={i > 0 && { marginLeft: step - w }} />)}
    </View>
  );
}

/** The cards somebody still has: a little fan of backs. The number is written next to it. */
export function Backs({ count, w = 13 }) {
  const n = Math.min(count, 5);
  return (
    <View style={{ width: w + (Math.max(1, n) - 1) * w * 0.36, height: w * 1.45 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: i * w * 0.36, top: 0, width: w, height: w * 1.45, borderRadius: 2, borderWidth: 1.1, borderColor: IVORY, backgroundColor: '#a51226', transform: [{ rotate: `${(i - (n - 1) / 2) * 5}deg` }], boxShadow: '0px 1px 1px rgba(0,0,0,0.35)' }} />
      ))}
      {n === 0 && <View style={{ width: w, height: w * 1.45, borderRadius: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(249,242,223,0.4)' }} />}
    </View>
  );
}
