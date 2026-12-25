import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reducedMotion } from '../../lib/motion';
import { PlayingCard } from './PlayingCard';
import { RATIO } from './layout';

const CARDS = ['AS', 'KH', 'QC', 'JD', '10S', 'AH', 'KC', 'QD', 'JS', '10H', 'AC', 'KD', 'QS', 'JH', '10C', 'AD', 'KS', 'QH'];
const LENGTH = 6800;

/** The cards jump off the pack one after the other and bounce away, as in the old card game on the computer. */
export default function Cascade() {
  const { width, height } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(reducedMotion());
  const w = Math.min(58, width * 0.13);
  const paths = useMemo(() => {
    const floor = height - w * RATIO;
    return CARDS.map((card, i) => {
      const start = 260 + i * 235;
      let x = width / 2 - w / 2;
      let y = height * 0.2;
      let vx = (i % 2 ? 1 : -1) * (90 + Math.random() * 190);
      let vy = -160 - Math.random() * 260;
      const at = [start - 1, start];
      const xs = [x, x];
      const ys = [y, y];
      const dt = 0.055;
      for (let k = 1; x > -w * 1.3 && x < width + w * 0.3 && k < 70; k++) {
        vy += 1500 * dt;
        x += vx * dt;
        y += vy * dt;
        if (y > floor) { y = floor; vy = -vy * 0.74; vx *= 1.05; }
        at.push(start + k * dt * 1000);
        xs.push(x);
        ys.push(y);
      }
      return { card, at, xs, ys, start, end: at.at(-1), turn: (i % 2 ? 1 : -1) * (120 + Math.random() * 240) };
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (done) return undefined;
    const run = Animated.timing(t, { toValue: LENGTH, duration: LENGTH, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => finished && setDone(true));
    return () => run.stop();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 5, overflow: 'hidden' }]}>
      {paths.map(({ card, at, xs, ys, start, end, turn }) => {
        const go = (outputRange) => t.interpolate({ inputRange: at, outputRange, extrapolate: 'clamp' });
        return (
          <Animated.View key={card} style={{ position: 'absolute', left: 0, top: 0, opacity: t.interpolate({ inputRange: [start - 1, start, end - 1, end], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }), transform: [{ translateX: go(xs) }, { translateY: go(ys) }, { rotate: t.interpolate({ inputRange: [start, end], outputRange: ['0deg', `${turn}deg`], extrapolate: 'clamp' }) }] }}>
            <PlayingCard card={card} w={w} flat />
          </Animated.View>
        );
      })}
    </View>
  );
}
