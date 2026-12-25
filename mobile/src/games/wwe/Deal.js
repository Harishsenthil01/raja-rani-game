/** Before the first round: the deck is shuffled and dealt, and an arrow picks who starts. */
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { bump, tap } from '../../lib/haptics';
import { CardBack } from './Card';
import { useMoments } from './clock';
import { centre } from './layout';
import { bearing, spin, track } from './motion';
import { useSkin } from './skin';

/** The deck is riffled, then thrown round the table one card at a time, onto each player's pile. */
export function Dealing({ clock, times, match, geo, pileOf }) {
  const { deal, dealt } = times;
  const { deck, area } = geo;
  const width = Math.min(96, (area.h * 0.5) / 1.46);
  const h = width * 1.46;
  const throws = useMemo(() => {
    const first = match.seats.indexOf(match.callerId);
    const seats = [...match.seats.slice(first + 1), ...match.seats.slice(0, first + 1)];
    const each = Math.min(4, Math.ceil(match.total / seats.length));
    return Array.from({ length: each * seats.length }, (_, i) => seats[i % seats.length]);
  }, [match.seats, match.callerId, match.total]);
  const step = (dealt - deal - 360) / throws.length;
  const riffle = (dir) => track(clock, [[0, 0], [150, dir * width * 0.62, 'out'], [330, 0, 'in'], [480, dir * width * 0.62, 'out'], [660, 0, 'in']]);
  const tilt = (dir) => track(clock, [[0, 0], [150, dir * 11, 'out'], [330, 0, 'in'], [480, dir * 11, 'out'], [660, 0, 'in']], 'deg');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {throws.map((id, i) => {
        const pile = pileOf(id);
        const to = centre(pile);
        const go = deal + i * step;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: deck.x - width / 2, top: deck.y - h / 2, opacity: track(clock, [[go - 1, 0], [go, 1]]),
              transform: [{ translateX: track(clock, [[go, 0], [go + 360, to.x - deck.x, 'out']]) }, { translateY: track(clock, [[go, 0], [go + 360, to.y - deck.y, 'out']]) }, { rotate: track(clock, [[go, 0], [go + 360, 180, 'out']], 'deg') }, { scale: track(clock, [[go, 1], [go + 360, pile.w / width, 'out']]) }],
            }}
          >
            <CardBack flat width={width} />
          </Animated.View>
        );
      })}
      {[-1, 1].map((dir) => (
        <Animated.View key={dir} style={{ position: 'absolute', left: deck.x - width / 2, top: deck.y - h / 2, opacity: track(clock, [[dealt - 420, 1], [dealt - 360, 0]]), transform: [{ translateX: riffle(dir) }, { rotate: tilt(dir) }] }}>
          <CardBack flat width={width} style={{ position: 'absolute', left: dir * 2, top: -3 }} />
          <CardBack flat width={width} />
        </Animated.View>
      ))}
    </View>
  );
}

/** The arrow spins in the middle while a light follows it from player to player. It stops at whoever the server drew. */
export function WhoStarts({ clock, times, match, geo, spotOf, now }) {
  const { c } = useSkin();
  const { deck, area } = geo;
  const { end, steps } = useMemo(() => {
    const places = match.seats.map((id) => ({ id, angle: bearing(deck, centre(spotOf(id))) }));
    return spin(places, match.callerId, times.spin, times.chosen);
  }, [match.seats, match.callerId, geo, times.spin, times.chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = useMoments(clock, useMemo(() => steps.map((s) => s.at), [steps]), now);
  const found = useMoments(clock, [times.chosen], now) > 0;
  const id = found ? match.callerId : n ? steps[n - 1].id : null;
  useEffect(() => { if (found) bump(); else if (n) tap(); }, [n, found]);

  const size = Math.min(area.h * 0.86, area.w * 0.6, 210);
  const { scale, rotate } = useMemo(() => ({
    scale: track(clock, [[times.spin - 180, 0], [times.spin + 60, 1, 'out'], [times.chosen, 1], [times.chosen + 140, 1.14, 'out'], [times.chosen + 360, 1, 'both'], [clock.length - 220, 1], [clock.length - 20, 0, 'in']]),
    rotate: track(clock, [[times.spin, 0], [times.chosen, end, 'out']], 'deg'),
  }), [clock, times, end]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {id !== null && <Light rect={spotOf(id)} found={found} />}
      <Animated.View style={{ position: 'absolute', left: deck.x - size / 2, top: deck.y - size / 2, width: size, height: size, transform: [{ scale }, { rotate }] }}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defs><LinearGradient id="needle" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#fff0bd" /><Stop offset="0.5" stopColor="#f7c948" /><Stop offset="0.5" stopColor="#c98a12" /><Stop offset="1" stopColor="#8f5d08" /></LinearGradient></Defs>
          <Circle cx="100" cy="100" r="93" fill="rgba(8,8,11,0.42)" stroke="rgba(247,201,72,0.35)" strokeWidth={2} strokeDasharray="3 9" />
          <Path d="M100 12 124 62H110L112 100H88L90 62H76Z" fill="url(#needle)" stroke="#3b2602" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M92 100H108L105 162H95Z" fill="#8f5d08" stroke="#3b2602" strokeWidth={2} strokeLinejoin="round" />
          <Circle cx="100" cy="100" r="25" fill={c.accent} stroke="#fff0bd" strokeWidth={3} />
          <Path d="M50 18l9.400 19.700 21.600 2.800-15.800 15 4 21.400L50 66.500 30.800 76.900l4-21.400-15.800-15 21.600-2.800Z" transform="translate(75 75.500) scale(0.5)" fill="#ffffff" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Light({ rect, found }) {
  const { c } = useSkin();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!found) return undefined;
    const to = (toValue) => Animated.timing(a, { toValue, duration: 230, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const run = Animated.loop(Animated.sequence([to(1), to(0)]));
    run.start();
    return () => run.stop();
  }, [a, found]);
  return (
    <Animated.View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: 14, borderWidth: 3, borderColor: c.gold, backgroundColor: 'rgba(247,201,72,0.2)', transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }} />
  );
}
