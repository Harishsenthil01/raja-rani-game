/** Your cards. Those you may play stand up; one tap plays one. */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { reducedMotion } from '../../lib/motion';
import { PlayingCard } from './PlayingCard';
import { RATIO, handPlaces } from './layout';
import { tr } from '../../platform/language';
import { cardName } from './labels';
import { track } from './motion';
import { BRIGHT } from './theme';

/**
 * raise  how far it stands up;  start  where it comes from, if it has just been taken
 * deal   { clock, times, i, n } while the cards are dealt
 */
const HandCard = memo(function HandCard({ card, x, y, w, raise, dim, live, start, deal, onPlay }) {
  const [px] = useState(() => new Animated.Value(start ? start.x : x));
  const [py] = useState(() => new Animated.Value(start ? start.y : y));
  const [up] = useState(() => new Animated.Value(0));
  const [taken, setTaken] = useState(!!start);
  const first = useRef(true);
  useEffect(() => {
    const duration = first.current && start ? 460 : 240;
    first.current = false;
    const to = (v, toValue) => Animated.timing(v, { toValue, duration: reducedMotion() ? 0 : duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    const run = Animated.parallel([to(px, x), to(py, y)]);
    run.start();
    return () => run.stop();
  }, [x, y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { Animated.spring(up, { toValue: -raise, speed: 24, bounciness: 7, useNativeDriver: true }).start(); }, [raise, up]);
  useEffect(() => {
    if (!start) return undefined;
    const t = setTimeout(() => setTaken(false), 1900);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const down = !card;
  let turn = null;
  if (deal) {
    const { clock, times, i, n } = deal;
    const wave = times.deal + 330 + ((times.dealt - times.deal - 330) * i) / Math.max(1, n - 1);
    const flip = times.open + ((times.opened - times.open - 260) * i) / Math.max(1, n - 1);
    turn = {
      opacity: track(clock, [[wave - 60, 0], [wave, 1]]),
      scaleX: down ? 1 : track(clock, [[flip, 1], [flip + 130, 0.02], [flip + 260, 1]]),
      face: down ? 0 : track(clock, [[flip + 130, 0], [flip + 131, 1]]),
      back: down ? 1 : track(clock, [[flip + 130, 1], [flip + 131, 0]]),
    };
  }
  // After the deal the card is drawn afresh: nothing of an animation that was broken off (the app was minimised) can stay on it.
  return (
    <Animated.View key={turn ? 'dealt' : 'held'} style={{ position: 'absolute', left: 0, top: 0, width: w, height: w * RATIO, opacity: turn?.opacity ?? 1, transform: [{ translateX: px }, { translateY: py }, { translateY: up }, { scaleX: turn?.scaleX ?? 1 }] }} pointerEvents={live ? 'auto' : 'none'}>
      <Pressable onPress={live ? () => onPlay(card) : undefined} disabled={!live} accessibilityRole={live ? 'button' : 'image'} accessibilityLabel={down ? tr('ace.card.down') : live ? tr('ace.card.play', { card: cardName(card) }) : cardName(card)}>
        {turn && !down ? (
          <View style={{ width: w, height: w * RATIO }}>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: turn.back }]}><PlayingCard w={w} flat /></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: turn.face }]}><PlayingCard card={card} w={w} flat /></Animated.View>
          </View>
        ) : <PlayingCard card={card} w={w} flat dim={dim} glow={taken ? '#ff8f95' : live ? BRIGHT : undefined} />}
      </Pressable>
    </Animated.View>
  );
});

/**
 * cards  your hand, or null while it is hidden: then `count` backs are shown
 * can    the cards you may play now (null when it isn't your turn);  chosen  the one you have just tapped
 * spots  remembers where every card is, for its way to the table
 */
export default function Hand({ rect, cards, count, can, chosen, onPlay, spots, deal, from }) {
  const hidden = !cards;
  const list = useMemo(() => cards ?? Array.from({ length: count }, () => '?S'), [cards, count]);
  const places = useMemo(() => handPlaces(rect, list), [rect, list]);
  const lift = Math.min(20, Math.max(9, rect.h * 0.1));
  // Cards that weren't in this hand before have been taken from the table.
  const had = useRef(null);
  const before = had.current;
  const fresh = !hidden && before && !deal ? list.filter((card) => !before.has(card)) : [];
  useEffect(() => { had.current = hidden ? null : new Set(list); }, [hidden, list]);

  const choice = can && can.length < list.length;
  const raised = (card) => (chosen ? (card === chosen ? lift * 1.5 : 0) : can?.includes(card) ? (choice ? lift : lift * 0.45) : 0);
  useEffect(() => {
    const now = {};
    if (!hidden) places.forEach((p) => { now[p.card] = { x: p.x, y: p.y - raised(p.card), w: p.w }; });
    spots.current = { ...spots.current, ...now };
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const play = useCallback((card) => onPlay(card), [onPlay]);

  return places.map((p, i) => (
    <HandCard
      key={hidden ? `back${i}` : p.card}
      card={hidden ? null : p.card}
      x={p.x}
      y={p.y}
      w={p.w}
      raise={raised(p.card)}
      dim={!hidden && (chosen ? p.card !== chosen : !!can && !can.includes(p.card))}
      live={!hidden && !chosen && !!can?.includes(p.card)}
      start={fresh.includes(p.card) && !reducedMotion() ? { x: from.x - p.w / 2, y: from.y - p.w * 0.75 } : undefined}
      deal={deal ? { ...deal, i, n: places.length } : undefined}
      onPlay={play}
    />
  ));
}
