/** Everything that is drawn by hand: the notebook page, the desk, doodles, crayon strokes and the pencil. */
import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import Text from '../../lib/Text';
import { reducedMotion } from '../../lib/motion';
import { CRAYONS, INK, NOTE, PAPER } from './theme';

const CRAYON = require('../../../assets/bingo/crayon.png');
const MARKER = require('../../../assets/bingo/marker.png');
const DESK = require('../../../assets/bingo/desk.jpg');

/* ---------- strokes */

/** A crayon stroke from left to right inside w x h. `draw` (0 to 1) draws it; without it, it is simply there. */
export function Stroke({ w, h, color, turn = 0, draw, marker, opacity = 1, style }) {
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: w, height: h, opacity, transformOrigin: 'left center', transform: draw ? [{ scaleX: draw }] : undefined }, turn && { transformOrigin: 'center', transform: [{ rotate: `${turn}deg` }] }, style]}>
      {turn && draw ? <Animated.View style={{ width: w, height: h, transformOrigin: 'left center', transform: [{ scaleX: draw }] }}><Image source={marker ? MARKER : CRAYON} tintColor={color} style={{ width: w, height: h }} resizeMode="stretch" /></Animated.View>
        : <Image source={marker ? MARKER : CRAYON} tintColor={color} style={{ width: w, height: h }} resizeMode="stretch" />}
    </Animated.View>
  );
}

/** 0 to 1 as soon as `on` becomes true. What is on from the start is simply there, unless `fresh`. */
export function useDraw(on, { ms = 260, delay = 0, fresh, easing = Easing.out(Easing.quad) } = {}) {
  const [a] = useState(() => new Animated.Value(on && !fresh ? 1 : 0));
  const [done, setDone] = useState(on && !fresh);
  useEffect(() => {
    if (on === done) return undefined;
    setDone(on);
    if (!on || reducedMotion()) {
      a.setValue(on ? 1 : 0);
      return undefined;
    }
    Animated.timing(a, { toValue: 1, duration: ms, delay, easing, useNativeDriver: true }).start();
    return undefined;
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return a;
}

/** The X over a called number: two quick strokes, never exactly alike. `seed` keeps each one as it was. */
export const Cross = memo(function Cross({ size, color, on, seed = 0, fresh }) {
  const one = useDraw(on, { ms: 150, fresh });
  const two = useDraw(on, { ms: 150, delay: 170, fresh });
  if (!on) return null;
  const w = size * 1.18;
  const h = size * 0.24;
  const at = { left: (size - w) / 2, top: (size - h) / 2 };
  const wobble = ((seed * 37) % 11) - 5;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size }}>
      <Stroke w={w} h={h} color={color} turn={43 + wobble} draw={one} opacity={0.82} style={at} />
      <Stroke w={w} h={h} color={color} turn={-46 + (wobble * 7) % 5} draw={two} opacity={0.82} style={at} />
    </View>
  );
});

/** A strip of sticky tape. */
export const Tape = ({ w = 74, turn = -3, style }) => <View pointerEvents="none" style={[{ position: 'absolute', width: w, height: 19, backgroundColor: 'rgba(255,214,102,0.62)', borderLeftWidth: 2, borderRightWidth: 2, borderColor: 'rgba(255,255,255,0.5)', transform: [{ rotate: `${turn}deg` }] }, style]} />;

/* ---------- backgrounds */

const DOODLES = {
  star: 'M0 -13L3.800 -4.500L13 -3.800L6 2.400L8.200 11.500L0 6.500L-8.200 11.500L-6 2.400L-13 -3.800L-3.800 -4.500Z',
  smile: 'M0 -13A13 13 0 1 1 -0.100 -13M-4.500 -4V-2.500M4.500 -4V-2.500M-6.500 3.500Q0 10 6.500 3.500',
  spiral: 'M0 0C2 -3 6 -1 5 3C4 8 -4 9 -7 4C-11 -3 -4 -12 4 -11C14 -9 16 4 10 11',
  heart: 'M0 10C-18 -4 -9 -19 0 -8C9 -19 18 -4 0 10',
  plane: 'M-16 2L17 -12L4 14L-2 5ZM-2 5L17 -12',
  bolt: 'M3 -15L-8 2H0L-3 15L8 -3H1Z',
  cloud: 'M-14 6A6 6 0 0 1 -11 -5A8 8 0 0 1 4 -8A6.500 6.500 0 0 1 14 0A4.500 4.500 0 0 1 12 6Z',
  toe: 'M-5 -14V14M5 -14V14M-14 -5H14M-14 5H14M-12 -12L-8 -8M-8 -12L-12 -8M8 8L12 12M12 8L8 12',
  sum: 'M-15 -5V5M-20 0H-10M-2 -7Q4 -10 4 -4Q3 0 -2 6H5M12 -2H20M12 3H20',
  cube: 'M-9 -4L3 -4L3 9L-9 9ZM-9 -4L-3 -11L9 -11L3 -4M9 -11V2L3 9',
};
// Where they are on the page: parts of its width and height, size and turn.
const SPOTS = [
  ['star', 0.9, 0.07, 1, 12], ['spiral', 0.1, 0.13, 0.9, 0], ['plane', 0.8, 0.27, 1.1, -8], ['heart', 0.06, 0.36, 0.8, -14], ['toe', 0.93, 0.46, 0.9, 6],
  ['smile', 0.09, 0.57, 1, -8], ['bolt', 0.9, 0.65, 0.9, 10], ['sum', 0.16, 0.77, 1, -4], ['cloud', 0.83, 0.83, 1.1, 0], ['cube', 0.08, 0.93, 1, 5], ['star', 0.5, 0.965, 0.7, -10],
];

/** A page of squared paper with a red margin, and what gets drawn on it during a dull lesson. */
export const Notebook = memo(function Notebook() {
  const { width: w, height: h } = useWindowDimensions();
  const step = 25;
  let squares = '';
  for (let x = step; x < w; x += step) squares += `M${x} 0V${h}`;
  for (let y = step; y < h; y += step) squares += `M0 ${y}H${w}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: PAPER.c.bg }]}>
      <Svg width={w} height={h}>
        <Path d={squares} stroke="#cddfec" strokeWidth={1} />
        <Path d={`M33 0V${h}M37 0V${h}`} stroke="#ef9a9a" strokeWidth={1} opacity={0.75} />
        {SPOTS.map(([name, x, y, k, turn], i) => (
          <G key={i} transform={`translate(${x * w} ${y * h}) rotate(${turn}) scale(${k * 1.25})`}><Path d={DOODLES[name]} stroke={CRAYONS[i % 5]} strokeOpacity={0.42} strokeWidth={1.7} fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>
        ))}
      </Svg>
    </View>
  );
});

/** The school desk a match is played on. */
export const Desk = memo(function Desk() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#d3a05f' }]}>
      <Image source={DESK} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
    </View>
  );
});

/** Faint squares for a sheet of paper lying on the desk. */
export const Squares = memo(function Squares({ w, h, step = 17 }) {
  let d = '';
  for (let x = step; x < w; x += step) d += `M${x} 0V${h}`;
  for (let y = step; y < h; y += step) d += `M0 ${y}H${w}`;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width={w} height={h}><Path d={d} stroke="#d5e4ef" strokeWidth={0.9} /></Svg></View>;
});

/* ---------- things on the desk */

/** The pencil of whoever has the turn. It points to the left and lies on its side; turn it with a transform. */
export const Pencil = memo(function Pencil({ w = 74 }) {
  return (
    <Svg width={w} height={w * 0.2} viewBox="0 0 150 30">
      <Path d="M2 15L30 4V26Z" fill="#f6d7a8" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d="M2 15L12 11.100V18.900Z" fill={INK} />
      <Rect x={30} y={4} width={90} height={22} fill="#ffc928" stroke={INK} strokeWidth={2.6} />
      <Rect x={31} y={11.400} width={88} height={7.200} fill="#f0a800" />
      <Rect x={118} y={4} width={12} height={22} fill="#c9d3dd" stroke={INK} strokeWidth={2.6} />
      <Path d="M130 4H140A8 8 0 0 1 148 12V18A8 8 0 0 1 140 26H130Z" fill="#ff8fa3" stroke={INK} strokeWidth={2.6} />
    </Svg>
  );
});

/** A paper plane, for the winner. */
export const Plane = memo(function Plane({ size = 54, color = '#ffffff' }) {
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 60 48">
      <Path d="M2 25L58 3L38 45L25 31Z" fill={color} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
      <Path d="M58 3L25 31L23 44L31 36" fill="#dfe6f2" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    </Svg>
  );
});

/** A gold star like the ones teachers stick in. */
export const Star = memo(function Star({ size = 30, color = '#ffc928' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Path d="M20 3L25 14L37 15L28 23L31 35L20 28.500L9 35L12 23L3 15L15 14Z" fill={color} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
      <Circle cx={15.500} cy={18.500} r={1.700} fill={INK} /><Circle cx={24.500} cy={18.500} r={1.700} fill={INK} />
      <Path d="M15.500 23Q20 27 24.500 23" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
});

/** A yellow sticky note with something written on it. */
export function StickyNote({ size, children, turn = -4, color = NOTE, style, textStyle }) {
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: color, borderRadius: 3, borderBottomRightRadius: size * 0.2, borderWidth: 1.5, borderColor: 'rgba(43,42,90,0.35)', boxShadow: '2px 5px 7px rgba(43,42,90,0.32)', transform: [{ rotate: `${turn}deg` }] }, style]}>
      {typeof children === 'string' || typeof children === 'number' ? <Text style={[{ fontFamily: PAPER.f.display, fontSize: size * 0.58, lineHeight: size * 0.78, color: INK }, textStyle]}>{children}</Text> : children}
    </View>
  );
}
