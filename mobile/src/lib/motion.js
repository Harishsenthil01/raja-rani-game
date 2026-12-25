import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

// People who turned on "reduce motion" in their phone's settings get cuts instead of movement.
let reduced = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduced = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduced = v; });
export const reducedMotion = () => reduced;

/** A value that drifts between 0 and 1 for ever, for things that gently float. */
export function useDrift(ms = 2600, delay = 0) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return undefined;
    const go = (toValue) => Animated.timing(a, { toValue, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([go(1), go(0)]));
    const t = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(t); loop.stop(); };
  }, [a, ms, delay]);
  return a;
}

/** Runs once on arrival: 0 → 1 with a little spring. */
export function useArrive(delay = 0) {
  const [a] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (!reduced) Animated.spring(a, { toValue: 1, friction: 8, tension: 55, delay, useNativeDriver: true }).start();
  }, [a, delay]);
  return a;
}
