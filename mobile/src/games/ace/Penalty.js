/** The penalty card of the round. Nobody sees it while they play: it turns up when the round is lost, and flies to the loser. */
import { Animated } from 'react-native';
import Text from '../../lib/Text';
import { tr } from '../../platform/language';
import { PlayingCard } from './PlayingCard';
import { cardName } from './labels';
import { RATIO, centre } from './layout';
import { RESULT, track } from './motion';
import { CLUB } from './theme';

/** `trick`: the middle of the table;  `to`: the seat of the loser */
export default function Penalty({ card, trick, clock, to }) {
  const w = Math.min(170, trick.h / RATIO);
  const c = centre(trick);
  const q = centre(to);
  const { lift, big, go, there } = RESULT;
  const flight = {
    opacity: track(clock, [[lift, 0], [lift + 130, 1], [there - 30, 1], [there + 60, 0]]),
    transform: [
      { translateX: track(clock, [[go, 0], [there, q.x - c.x, 'both']]) },
      { translateY: track(clock, [[lift, 40], [big, 0, 'out'], [go, 0], [there, q.y - c.y, 'both']]) },
      { scale: track(clock, [[lift, 0.6], [big, 1, 'back'], [go, 1], [there, 24 / w, 'both']]) },
      { scaleX: track(clock, [[lift, 0.05], [big, 1, 'out']]) },
      { rotate: track(clock, [[go, 0], [there, 12, 'both']], 'deg') },
    ],
  };
  const named = { opacity: track(clock, [[big - 100, 0], [big + 120, 1], [go - 60, 1], [go + 60, 0]]) };
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: c.x - w / 2, top: c.y - (w * RATIO) / 2, width: w, height: w * RATIO, zIndex: 45 }, flight]} accessibilityLabel={tr('ace.stake.label', { card: cardName(card) })}>
        <PlayingCard card={card} w={w} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: c.x + w / 2 + 12, top: c.y - 24, width: Math.max(90, trick.w / 2 - w / 2), height: 48, zIndex: 46, justifyContent: 'center' }, named]}>
        <Text style={{ fontFamily: CLUB.f.display, fontSize: 18, lineHeight: 23, color: '#fffaf0', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 3 }} numberOfLines={2}>{cardName(card)}</Text>
      </Animated.View>
    </>
  );
}
