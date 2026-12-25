/** Before the first call: a sheet for everyone, and a pencil in the middle spins to pick who starts. */
import { useEffect, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { bump, tap } from '../../lib/haptics';
import { useMoments } from './clock';
import { centre } from './layout';
import { bearing, spin, track } from './motion';
import { Pencil } from './Paper';
import { INK } from './theme';

/** Blank sheets slide from the middle to every player. */
export function HandOut({ clock, times, geo }) {
  const from = centre(geo.middle);
  return geo.seats.map((seat, i) => {
    const to = centre(seat);
    const a = times.deal + i * 90;
    const b = a + 620;
    return (
      <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: to.x - 21, top: to.y - 26, width: 42, height: 52, borderRadius: 4, borderWidth: 1.6, borderColor: INK, backgroundColor: '#fffdf6', opacity: track(clock, [[a - 1, 0], [a, 1], [b, 1], [b + 180, 0]]), transform: [{ translateX: track(clock, [[a, from.x - to.x], [b, 0, 'both']]) }, { translateY: track(clock, [[a, from.y - to.y], [b, 0, 'both']]) }, { rotate: track(clock, [[a, 0], [b, i % 2 ? 190 : -170, 'out']], 'deg') }] }} />
    );
  });
}

/** The pencil spins while a light follows it from player to player. Then it flies to whoever starts. */
export function WhoStarts({ clock, times, match, geo, seatOf, spotOf, now, onPoint }) {
  const mid = centre(geo.sheet);
  const w = Math.min(geo.sheet.w * 0.86, 280);
  const { end, steps } = useMemo(() => {
    const places = match.seats.map((id) => ({ id, angle: bearing(mid, centre(seatOf(id))) }));
    return spin(places, match.starterId, times.spin, times.chosen);
  }, [match.seats, match.starterId, geo, times.spin, times.chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = useMoments(clock, useMemo(() => steps.map((x) => x.at), [steps]), now);
  const found = useMoments(clock, [times.chosen], now) > 0;
  const id = found ? match.starterId : n ? steps[n - 1].id : null;
  useEffect(() => {
    onPoint(id);
    if (found) bump();
    else if (n) tap();
  }, [id, found]); // eslint-disable-line react-hooks/exhaustive-deps
  const spot = spotOf(match.starterId);
  const { go, there } = times;
  // The drawing points to the left; straight up is where the angles start.
  const aim = end + 90;
  const home = Math.round((aim - spot.turn) / 360) * 360 + spot.turn;
  const style = useMemo(() => ({
    opacity: track(clock, [[times.spin - 240, 0], [times.spin - 60, 1]]),
    transform: [
      { translateX: track(clock, [[go, 0], [there, spot.x - mid.x, 'both']]) },
      { translateY: track(clock, [[go, 0], [there, spot.y - mid.y, 'both']]) },
      { scale: track(clock, [[times.spin - 240, 0.3], [times.spin, 1, 'back'], [times.chosen, 1], [times.chosen + 130, 1.13, 'out'], [times.chosen + 330, 1, 'both'], [go, 1], [there, spot.w / w, 'both']]) },
      { rotate: track(clock, [[times.spin, 90], [times.chosen, aim, 'out'], [go, aim], [there, home, 'both']], 'deg') },
    ],
  }), [clock, times, end, spot.x, spot.y, w]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 40 }]}>
      <Animated.View style={[{ position: 'absolute', left: mid.x - w / 2, top: mid.y - w * 0.1, width: w, height: w * 0.2 }, style]}><Pencil w={w} /></Animated.View>
    </View>
  );
}
