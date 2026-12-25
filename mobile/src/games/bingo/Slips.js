/** The slips of paper with every number. On your turn they jump up: tap one to call it. Called ones are crossed out. */
import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import Text from '../../lib/Text';
import { reducedMotion } from '../../lib/motion';
import { tr } from '../../platform/language';
import { Cross } from './Paper';
import { slipRect } from './layout';
import { INK, NOTE, PAPER, RED } from './theme';

const Slip = memo(function Slip({ n, rect, on, live, chosen, onPick, wave, at }) {
  const { x, y, w, h } = rect;
  const size = Math.min(h * 0.62, w * 0.52, 30);
  const look = on ? { backgroundColor: 'rgba(255,253,246,0.5)', borderColor: 'rgba(43,42,90,0.3)' } : live ? { backgroundColor: NOTE, borderColor: INK, boxShadow: '0px 3px 0px #2b2a5a' } : { backgroundColor: '#fffdf6', borderColor: 'rgba(43,42,90,0.55)' };
  const jump = { inputRange: [at, at + 0.12, at + 0.3], extrapolate: 'clamp' };
  const high = on ? 0 : 1; // a called one stays where it is
  return (
    <Animated.View style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform: [{ translateY: wave.interpolate({ ...jump, outputRange: [0, -5 * high, 0] }) }, { scale: wave.interpolate({ ...jump, outputRange: [1, 1 + 0.08 * high, 1] }) }] }}>
      <Pressable
        onPress={() => onPick(n)}
        disabled={on || !live}
        hitSlop={2}
        accessibilityRole="button"
        accessibilityLabel={tr(on ? 'bingo.call.done' : 'bingo.call.label', { n })}
        accessibilityState={{ disabled: on || !live }}
        style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderTopRightRadius: 3, borderWidth: 1.6 }, look, (pressed || chosen) && { backgroundColor: '#ffc928', transform: [{ translateY: 3 }], boxShadow: '0px 0px 0px #2b2a5a' }]}
      >
        <Text style={{ fontFamily: PAPER.f.uiX, fontSize: size, lineHeight: size * 1.25, color: INK, opacity: on ? 0.38 : 1 }}>{n}</Text>
      </Pressable>
      {on && <View pointerEvents="none" style={{ position: 'absolute', left: (w - h * 0.8) / 2, top: h * 0.1, opacity: 0.75 }}><Cross size={h * 0.8} color={RED} on={on} seed={n} /></View>}
    </Animated.View>
  );
});

export default function Slips({ geo, count, called, live, chosen, onPick }) {
  const done = useMemo(() => new Set(called), [called]);
  const rects = useMemo(() => Array.from({ length: count }, (_, i) => slipRect(geo, i + 1)), [geo, count]);
  const [wave] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live || reducedMotion()) return undefined;
    // They jump one after the other when your turn starts, and again every few seconds.
    const run = Animated.loop(Animated.sequence([Animated.timing(wave, { toValue: 1, duration: 1150, easing: Easing.linear, useNativeDriver: true }), Animated.delay(3600), Animated.timing(wave, { toValue: 0, duration: 0, useNativeDriver: true })]));
    wave.setValue(0);
    run.start();
    return () => { run.stop(); wave.setValue(0); }; // all of them down again
  }, [live, wave]);
  return rects.map((rect, i) => <Slip key={i} n={i + 1} rect={rect} on={done.has(i + 1)} live={live} chosen={chosen === i + 1} onPick={onPick} wave={wave} at={(i / count) * 0.68} />);
}
