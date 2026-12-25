import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { LOGO, NIGHT, PARTS, START } from './logo';
import { RETRO } from './theme';

/** How long the logo takes to build itself, and how long it then stays. In milliseconds. */
const BUILD = 1750;
const STAY = 350;
const LEAVE = 420;
/** The width of `splash-icon.png` on the phone's own start screen: `imageWidth` in app.json. */
const START_WIDTH = 192;
const BAR = 12;

const pop = Easing.out(Easing.back(1.7));
const soft = Easing.out(Easing.cubic);

/**
 * One clock drives every part, so the phone can play it all by itself while the app is still busy loading.
 * The phone only knows straight lines between points, so a curve is handed over as fifteen short ones.
 */
function move(clock, start, end, from, to, ease = soft) {
  const steps = Array.from({ length: 16 }, (_, i) => i / 15);
  const unit = typeof from === 'string' ? 'deg' : '';
  const [a, b] = [parseFloat(from), parseFloat(to)];
  const value = (v) => (unit ? `${v}${unit}` : v);
  return clock.interpolate({ inputRange: steps.map((s) => start + (end - start) * s), outputRange: steps.map((s) => value(a + (b - a) * ease(s))), extrapolate: 'clamp' });
}

/**
 * The app's opening. The phone shows the console, switched off, while the app starts; this takes over from
 * exactly that picture: the console switches on, the four stripes rise behind it, RETRO bursts out of its
 * screen, a die and a card land beside it, and the whole picture lifts off the first page.
 * It never holds anyone up: a tap skips it, and people who asked their phone for less movement get the finished logo.
 */
export function Splash({ ready, onDone }) {
  const { width, height } = useWindowDimensions();
  const [clock] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));
  const [painted, setPainted] = useState(false);
  const [built, setBuilt] = useState(false);
  const [calm, setCalm] = useState(false);
  const started = useRef(false);
  const leaving = useRef(false);

  // The logo's own pixels, as a whole number of the phone's: that keeps them sharp.
  const px = PixelRatio.roundToNearestPixel(Math.min((width * 0.82) / LOGO.w, (height * 0.62) / LOGO.h, 4));
  const left = PixelRatio.roundToNearestPixel((width - LOGO.w * px) / 2);
  const top = PixelRatio.roundToNearestPixel((height - LOGO.h * px) * 0.45);

  // Begin once the console is painted, so nothing flashes between the phone's picture and this one.
  // A picture that never reports back must not leave anyone at a closed door, so it begins anyway after a while.
  useEffect(() => {
    const t = setTimeout(() => setPainted(true), 1500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!painted || started.current) return;
    started.current = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((less) => {
      setCalm(less);
      if (less) clock.setValue(BUILD);
      SplashScreen.hideAsync().catch(() => {});
      if (less) setTimeout(() => setBuilt(true), 900);
      else Animated.timing(clock, { toValue: BUILD + STAY, duration: BUILD + STAY, easing: Easing.linear, useNativeDriver: true }).start(() => setBuilt(true));
    });
  }, [painted, clock]);

  useEffect(() => {
    if (!built || !ready || leaving.current) return;
    leaving.current = true;
    Animated.timing(exit, { toValue: 1, duration: LEAVE, easing: calm ? Easing.linear : Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onDone());
  }, [built, ready, calm, exit, onDone]);

  const parts = useMemo(() => {
    const { console: pad, screen } = PARTS;
    // from the middle of the window, at the size of the phone's own picture, to its place in the logo
    const small = START_WIDTH / START / px;
    const padX = left + (pad.x + pad.w / 2) * px, padY = top + (pad.y + pad.h / 2) * px;
    const settle = [
      { translateX: move(clock, 60, 460, width / 2 - padX, 0) },
      { translateY: move(clock, 60, 460, height / 2 - padY, 0) },
      { scale: move(clock, 60, 460, small, 1, pop) },
    ];
    const rise = (n) => [{ translateY: move(clock, 420 + n * 70, 900 + n * 70, (PARTS.arch0.h - 14) * px, 0, pop) }];
    const seen = (n) => clock.interpolate({ inputRange: [420 + n * 70, 421 + n * 70], outputRange: [0, 1], extrapolate: 'clamp' });
    const burst = (n) => {
      const p = PARTS[`letter${n}`], at = 720 + n * 90;
      return {
        opacity: clock.interpolate({ inputRange: [at, at + 40], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [
          { translateX: move(clock, at, at + 380, (screen.x + screen.w / 2 - p.x - p.w / 2) * px, 0) },
          { translateY: move(clock, at, at + 380, (screen.y + screen.h / 2 - p.y - p.h / 2) * px, 0, pop) },
          { scale: move(clock, at, at + 380, 0.15, 1, pop) },
        ],
      };
    };
    const land = (side, at) => ({
      opacity: clock.interpolate({ inputRange: [at, at + 60], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [
        { translateX: move(clock, at, at + 400, side * 34 * px, 0) },
        { translateY: move(clock, at, at + 400, -46 * px, 0, Easing.bounce) },
        { rotate: move(clock, at, at + 400, `${side * 220}deg`, '0deg') },
      ],
    });
    return {
      // The screen flickers the way an old one does before the picture stands.
      screen: { opacity: clock.interpolate({ inputRange: [0, 400, 410, 470, 480, 540, 550, 610, 620], outputRange: [0, 0, 0.9, 0.9, 0.15, 0.15, 1, 1, 1] }), transform: settle },
      console: { transform: settle },
      arches: [0, 1, 2, 3, 4].map((n) => ({ opacity: seen(n), transform: rise(n) })),
      letters: [0, 1, 2, 3, 4].map(burst),
      die: land(-1, 1240),
      card: land(1, 1330),
      night: { opacity: move(clock, 60, 700, 0, 1) },
    };
  }, [clock, px, left, top, width, height]);

  const part = (name, style, onLoad) => {
    const p = PARTS[name];
    return <Animated.Image key={name} source={p.src} onLoad={onLoad} fadeDuration={0} style={[{ position: 'absolute', left: left + p.x * px, top: top + p.y * px, width: p.w * px, height: p.h * px }, style]} resizeMode="stretch" />;
  };
  // It lifts like the curtain between the games: the four stripes are its hem.
  const lift = calm ? { opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) } : { transform: [{ translateY: exit.interpolate({ inputRange: [0, 1], outputRange: [0, -(height + BAR * 4)] }) }] };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, lift]} onStartShouldSetResponder={() => true} onResponderRelease={() => setBuilt(true)} accessible accessibilityRole="image" accessibilityLabel="Retro Game">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: RETRO.c.bg, overflow: 'hidden' }]}>
        <Animated.View style={[StyleSheet.absoluteFill, parts.night]}><Image source={NIGHT} style={s.night} resizeMode="cover" fadeDuration={0} /></Animated.View>
        {/* cut off behind the console, so the stripes rise out of it and never show below */}
        <View style={[s.sky, { height: top + (PARTS.console.y + 30) * px }]}>{parts.arches.map((a, n) => part(`arch${n}`, a))}</View>
        {part('die', parts.die)}
        {part('card', parts.card)}
        {part('console', parts.console, () => setPainted(true))}
        {part('screen', parts.screen)}
        {parts.letters.map((l, n) => part(`letter${n}`, l))}
      </View>
      <View style={s.hem}>{RETRO.c.stripes.map((c) => <View key={c} style={{ height: BAR, backgroundColor: c }} />)}</View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  night: { width: '100%', height: '100%' },
  sky: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  hem: { position: 'absolute', left: 0, right: 0, top: '100%' },
});
