/** A new round: the cards go round the table, from the pack in the middle to everybody. */
import { useMemo } from 'react';
import { Animated, View } from 'react-native';
import { PlayingCard } from './PlayingCard';
import { centre, RATIO } from './layout';
import { WAVES, track } from './motion';

export default function Dealing({ clock, times, geo, to }) {
  const w = 42;
  const from = { x: geo.middle.x + geo.middle.w / 2, y: geo.middle.y + geo.middle.h / 2 + 10 };
  const flights = useMemo(() => {
    const all = Array.from({ length: WAVES }, (_, k) => to.map((r) => ({ ...centre(r), k }))).flat();
    const gap = (times.dealt - times.deal - 330) / Math.max(1, all.length - 1);
    return all.map((p, i) => ({ ...p, at: times.deal + gap * i }));
  }, [to, times]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: from.x - w / 2, top: from.y - (w * RATIO) / 2, width: w, height: w * RATIO, zIndex: 30 }}>
      <Animated.View style={{ opacity: track(clock, [[times.deal - 200, 0], [times.deal, 1], [times.dealt - 60, 1], [times.dealt + 60, 0]]) }}>
        {[2, 1, 0].map((i) => <PlayingCard key={i} w={w} style={{ position: 'absolute', left: -i * 1.4, top: -i * 1.4 }} />)}
      </Animated.View>
      {flights.map(({ x, y, at }, i) => (
        <Animated.View key={i} style={{ position: 'absolute', opacity: track(clock, [[at - 1, 0], [at, 1], [at + 290, 1], [at + 330, 0]]), transform: [{ translateX: track(clock, [[at, 0], [at + 330, x - from.x, 'out']]) }, { translateY: track(clock, [[at, 0], [at + 330, y - from.y, 'out']]) }, { rotate: track(clock, [[at, 0], [at + 330, i % 2 ? 200 : -160]], 'deg') }, { scale: 0.78 }] }}><PlayingCard w={w} flat /></Animated.View>
      ))}
    </View>
  );
}
