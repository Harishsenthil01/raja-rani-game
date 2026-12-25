import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reducedMotion } from '../../lib/motion';
import { Plane } from './Paper';
import { CRAYONS, NOTE } from './theme';

const COLOURS = [...CRAYONS, NOTE, '#ffffff'];

/** Torn-up paper, thrown from above. Each bit falls once and drifts. `planes`: and two paper planes cross the screen. */
export default function Confetti({ planes }) {
  const { width, height } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(reducedMotion());
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    x: Math.random() * width, drift: (Math.random() - 0.5) * 170, at: Math.random() * 0.4, size: 7 + Math.random() * 9, spin: (Math.random() - 0.5) * 1700, color: COLOURS[i % COLOURS.length], round: i % 4 === 0,
  })), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (done) return undefined;
    const run = Animated.timing(t, { toValue: 1, duration: 5400, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => finished && setDone(true));
    return () => run.stop();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done) return null;
  const fly = (a, b, right, top, sink) => ({
    position: 'absolute', left: 0, top,
    transform: [{ translateX: t.interpolate({ inputRange: [a, b], outputRange: right ? [-90, width + 90] : [width + 90, -90], extrapolate: 'clamp' }) }, { translateY: t.interpolate({ inputRange: [a, (a + b) / 2, b], outputRange: [40, -30, sink], extrapolate: 'clamp' }) }, { scaleX: right ? 1 : -1 }, { rotate: t.interpolate({ inputRange: [a, b], outputRange: ['8deg', '20deg'], extrapolate: 'clamp' }) }],
  });
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 5, overflow: 'hidden' }]}>
      {bits.map((b, i) => {
        const range = { inputRange: [b.at, b.at + 0.58], extrapolate: 'clamp' };
        return <Animated.View key={i} style={{ position: 'absolute', left: b.x, top: -20, width: b.size, height: b.round ? b.size : b.size * 1.5, borderRadius: b.round ? b.size : 1.5, backgroundColor: b.color, borderWidth: 0.8, borderColor: 'rgba(43,42,90,0.35)', transform: [{ translateY: t.interpolate({ ...range, outputRange: [-20, height + 60] }) }, { translateX: t.interpolate({ ...range, outputRange: [0, b.drift] }) }, { rotate: t.interpolate({ ...range, outputRange: ['0deg', `${b.spin}deg`] }) }, { rotateX: t.interpolate({ ...range, outputRange: ['0deg', `${b.spin * 1.6}deg`] }) }] }} />;
      })}
      {planes && <Animated.View style={fly(0.02, 0.5, true, height * 0.2, 60)}><Plane size={62} /></Animated.View>}
      {planes && <Animated.View style={fly(0.28, 0.82, false, height * 0.34, -80)}><Plane size={48} color="#ffe98f" /></Animated.View>}
    </View>
  );
}
