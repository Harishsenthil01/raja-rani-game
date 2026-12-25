/** The cards on the table. Each one flies in from its player, and all of them go out together, or to whoever has to take them. */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { Avatar } from '../../kit';
import { tr } from '../../platform/language';
import { reducedMotion } from '../../lib/motion';
import { PlayingCard } from './PlayingCard';
import { fitLabel } from './fit';
import { centre, RATIO, trickPlaces } from './layout';
import { highest } from './local/deck';
import { FLY, track } from './motion';
import { BRIGHT, CLUB, IVORY } from './theme';
import { lineUp } from './view';
import { shortName } from '../../platform/computer/AIPlayerFactory';

const { c, f } = CLUB;
/** Nobody puts a card down quite straight. */
const tilt = (card) => (((card.charCodeAt(0) * 7 + card.charCodeAt(card.length - 1) * 3) % 7) - 3) * 0.7;

/**
 * from   where it comes from: { x, y, w } of a card, or a seat (then it arrives face down and turns over)
 * sweep  once the turn is over: how it leaves the table
 */
const TrickCard = memo(function TrickCard({ card, place, from, glow, sweep, z }) {
  const [go] = useState(() => new Animated.Value(from ? 0 : 1));
  useEffect(() => {
    if (from) Animated.timing(go, { toValue: 1, duration: FLY, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [start] = useState(from); // where it came from doesn't change any more
  const { x, y, w } = place;
  const h = w * RATIO;
  const down = start?.down;
  // A card that somebody has just played is seen by everybody, also when it ends the turn at once (a cut). So what turns
  // it open stays an animated value for as long as the card lies there. On Android a running animation draws by itself:
  // swapped for a fixed value in the middle of the flight, it can draw once more after that, and the card stayed face
  // down for good. A card that leaves face down gets a second back on top instead.
  const { move, face, back } = useMemo(() => {
    const on = (inputRange, outputRange) => go.interpolate({ inputRange, outputRange });
    const between = (from0, to0) => on([0, 1], [from0, to0]);
    const dx = start ? start.x + start.w / 2 - (x + w / 2) : 0;
    const dy = start ? start.y + (start.w * RATIO) / 2 - (y + h / 2) : 0;
    return {
      move: { transform: [
        { translateX: between(dx, 0) }, { translateY: between(dy, 0) }, { scale: between(start ? start.w / w : 1, 1) },
        { rotate: between(`${down ? -22 : 0}deg`, `${tilt(card)}deg`) }, { scaleX: down ? on([0, 0.3, 0.55, 0.8, 1], [1, 1, 0.02, 1, 1]) : 1 },
      ] },
      face: { opacity: down ? on([0, 0.549, 0.55, 1], [0, 0, 1, 1]) : 1 },
      back: down ? { opacity: on([0, 0.549, 0.55, 1], [1, 1, 0, 0]) } : null,
    };
  }, [go, start, down, card, x, y, w, h]);
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: w, height: h, zIndex: z }, sweep?.style]}>
      <Animated.View style={move}>
        <Animated.View style={[StyleSheet.absoluteFill, face]}><PlayingCard card={card} w={w} glow={glow} /></Animated.View>
        {back && <Animated.View style={[StyleSheet.absoluteFill, back]}><PlayingCard w={w} /></Animated.View>}
        {sweep?.back && <Animated.View style={[StyleSheet.absoluteFill, { opacity: sweep.back }]}><PlayingCard w={w} /></Animated.View>}
      </Animated.View>
    </Animated.View>
  );
});

/** How the cards leave: gathered at one place, then on to `to`. Cards that are out turn face down on the way. */
function leaving({ clock, times, place, at, to, hide }) {
  const p = centre({ ...place, h: place.w * RATIO });
  const q = centre({ ...at, h: at.w * RATIO });
  const { gather, go, there } = times;
  const turn = (go + there) / 2 - 90;
  return {
    back: hide ? track(clock, [[turn, 0], [turn + 1, 1]]) : null,
    style: {
      opacity: track(clock, [[there - 40, 1], [there, 0]]),
      transform: [
        { translateX: track(clock, [[gather, 0], [go, q.x - p.x, 'both'], [there, to.x - p.x, 'both']]) },
        { translateY: track(clock, [[gather, 0], [go, q.y - p.y, 'both'], [there, to.y - p.y, 'both']]) },
        { scale: track(clock, [[gather, 1], [go, 0.94, 'both'], [there, to.w / place.w, 'both']]) },
        { scaleX: hide ? track(clock, [[turn - 110, 1], [turn, 0.02], [turn + 110, 1]]) : 1 },
      ],
    },
  };
}

/** The word on the cutting card. */
function Cut({ place }) {
  const [a] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  useEffect(() => { Animated.spring(a, { toValue: 1, speed: 22, bounciness: 14, useNativeDriver: true }).start(); }, [a]);
  const size = Math.max(19, Math.min(34, place.w * 0.42));
  return (
    <Animated.View pointerEvents="none" style={[s.cut, { left: place.x + place.w / 2 - 60, top: place.y + place.w * 0.62, zIndex: 40, opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ rotate: '-11deg' }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [2.1, 1] }) }] }]}>
      <Text style={{ paddingHorizontal: size * 0.42, borderRadius: 5, overflow: 'hidden', backgroundColor: '#c3172b', borderWidth: 2, borderColor: IVORY, fontFamily: f.display, fontSize: size, lineHeight: size * 1.3, color: '#fff' }} allowFontScaling={false}>{tr('ace.say.cut.short')}</Text>
    </Animated.View>
  );
}

/**
 * spots   where each card of your hand was last, so your own card leaves from there
 * seatAt  (id) => the place of a seat, for the cards of the others
 */
export default function Trick({ table, geo, clock, times, step, name, spots, seatAt }) {
  const { match, me } = table;
  const { table: cards, phase, last } = match;
  const order = phase === 'play' || phase === 'sweep' ? lineUp(match) : [];
  const total = Math.max(2, order.length, cards.length);
  const places = trickPlaces(geo.trick, total);
  const high = highest(cards);
  // Cards that were there when this screen opened don't fly in again.
  const known = useRef(null);
  if (known.current === null) known.current = new Set(cards.map((x) => x.card));
  useEffect(() => { cards.forEach((x) => known.current.add(x.card)); if (!cards.length) known.current.clear(); });

  const sweeping = phase === 'sweep' && clock;
  const cut = sweeping && last.kind === 'cut';
  const at = cut ? places.at(cards.findIndex((x) => x.userId === last.highId)) : { ...places.at((cards.length - 1) / 2) };
  const goal = cut && seatAt(last.highId) ? { ...centre(seatAt(last.highId)), w: last.highId === me ? places.w * 0.8 : 24 } : { ...centre(geo.waste), w: geo.waste.w };
  const origin = (userId, card) => {
    if (known.current.has(card) || reducedMotion()) return undefined;
    if (spots.current[card] && userId === me) return spots.current[card];
    const seat = seatAt(userId);
    const p = seat && centre(seat);
    return p && { x: p.x - 13, y: p.y - 19, w: 26, down: userId !== me || !!table.local };
  };
  const room = places.step ? Math.min(places.step, places.w + 12) : places.w;
  const wide = room >= 62;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {phase === 'play' && order.length > cards.length && match.turnId !== null && <Next place={places.at(cards.length)} />}
      {cards.map(({ userId, card }, i) => (
        <TrickCard
          key={`${match.lap} ${card}`} // the same card may lie here again in the next turn: then it is a new one
          card={card}
          place={places.at(i)}
          z={i + 1}
          from={origin(userId, card)}
          glow={high?.card === card && cards.length > 1 && !(sweeping && !cut && step >= 1) ? (cut && step >= 1 ? '#ff6b74' : BRIGHT) : undefined}
          sweep={sweeping ? leaving({ clock, times, place: places.at(i), at, to: goal, hide: !cut }) : undefined}
        />
      ))}
      {cut && step >= 1 && step < 2 && <Cut place={places.at(cards.length - 1)} />}
      {!(sweeping && step >= 2) && order.map((id, i) => {
        const p = places.at(i);
        const who = shortName(name(id));
        const played = i < cards.length;
        const font = fitLabel(who, room - (wide ? 25 : 4), 12.5, 8.2);
        const now = phase === 'play' && match.turnId === id;
        return (
          <View key={id} style={[s.who, { left: p.x + (places.step && places.step < places.w ? 0 : (places.w - room) / 2), top: places.label, width: room, opacity: played || now ? 1 : 0.5 }]}>
            {wide && <Avatar name={id === me ? table.match.names[me] : name(id)} size={15} />}
            <Text style={{ flexShrink: 1, fontFamily: f.uiBold, fontSize: font, lineHeight: 15, color: now ? BRIGHT : c.text }} numberOfLines={1} allowFontScaling={false}>{who}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The empty place of whoever plays next. */
function Next({ place }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const to = (toValue) => Animated.timing(a, { toValue, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[s.next, { left: place.x, top: place.y, width: place.w, height: place.w * RATIO, borderRadius: Math.max(3, place.w * 0.075), opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }]} />;
}

const s = StyleSheet.create({
  who: { position: 'absolute', height: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  next: { position: 'absolute', borderWidth: 1.6, borderStyle: 'dashed', borderColor: BRIGHT, backgroundColor: 'rgba(243,214,146,0.09)' },
  cut: { position: 'absolute', width: 120, alignItems: 'center' },
});
