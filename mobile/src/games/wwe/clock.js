import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

/**
 * Runs a value from 0 to the length of the current step (in ms), in time with the server.
 * A phone that joins halfway starts halfway. Every movement in the step is read off this one value.
 * Returns { t, length, start }, or null while there is no step running.
 */
export function useStepClock(key, opened, deadline, now) {
  const [clock, setClock] = useState(null);
  const latest = useRef(null);
  latest.current = { opened, deadline };
  useEffect(() => {
    if (key === null) {
      setClock(null);
      return undefined;
    }
    const { opened: from, deadline: to } = latest.current;
    const start = from ?? now();
    const length = Math.max(800, (to ?? start + 5000) - start);
    const at = Math.min(length, Math.max(0, now() - start));
    const t = new Animated.Value(at);
    setClock({ key, t, length, start });
    const run = Animated.timing(t, { toValue: length, duration: length - at, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [key, now]);
  return clock?.key === key ? clock : null;
}

/**
 * Keeps the clock running. An Animated value stops as soon as nothing on screen reads it any more, and
 * for an instant nothing does when one part of a step makes way for the next. This always reads it.
 */
export function ClockKeeper({ clock }) {
  const [opacity] = useState(() => clock.t.interpolate({ inputRange: [0, 1], outputRange: [0, 0] }));
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity }} />;
}

/** How many of the given moments (ms into the step) have passed. */
export function useMoments(clock, moments, now) {
  const [n, setN] = useState(0);
  const list = moments.join();
  useEffect(() => {
    if (!clock) {
      setN(0);
      return undefined;
    }
    const passed = () => moments.filter((m) => now() - clock.start >= m - 8).length;
    setN(passed());
    const timers = moments.map((m) => clock.start + m - now()).filter((ms) => ms > 0).map((ms) => setTimeout(() => setN(passed()), ms));
    return () => timers.forEach(clearTimeout);
  }, [clock, list, now]); // eslint-disable-line react-hooks/exhaustive-deps
  return clock ? n : 0;
}

/** Between two moments of the step, go from one value to another. */
export const between = (clock, [a, b], [from, to]) => clock.t.interpolate({ inputRange: [a, b], outputRange: [from, to], extrapolate: 'clamp' });

/** Whole seconds left until the server's deadline. */
export function useSeconds(deadline, now) {
  const left = () => (deadline ? Math.max(0, Math.ceil((deadline - now()) / 1000)) : null);
  const [s, setS] = useState(left);
  useEffect(() => {
    setS(left());
    if (!deadline) return undefined;
    const t = setInterval(() => setS(left()), 250);
    return () => clearInterval(t);
  }, [deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}
