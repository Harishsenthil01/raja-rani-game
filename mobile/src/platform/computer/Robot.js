/** The faces of the computers, and how a screen knows who is one. */
import { createContext, useContext, useEffect, useId, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { hueFor } from '../../lib/format';
import { reducedMotion } from '../../lib/motion';

const CompanyCtx = createContext(null);
/** Who is a computer in the match on screen: { faces: a Map from its name to its colour, thinking: the id of the one whose turn it is }. */
export const Company = CompanyCtx.Provider;
export const facesOf = (players) => new Map(players.filter((p) => p.computer).map((p) => [p.username ?? p.name, p.hue ?? hueFor(p.username ?? p.name)]));
/** Every face in the app asks this, so a computer looks like one wherever its name appears: its colour, or undefined for a person. */
export const useRobot = (name) => useContext(CompanyCtx)?.faces.get(name);
export const useThinking = (id) => {
  const company = useContext(CompanyCtx);
  return id != null && company?.thinking === id;
};

/** The face of a computer. */
export function Robot({ hue, size = 40, ring }) {
  const id = useId().replace(/\W/g, ''); // in a browser every drawing on the page shares these names
  const dark = `hsl(${hue}, 45%, 20%)`;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1"><Stop offset="0" stopColor={`hsl(${hue}, 68%, 62%)`} /><Stop offset="1" stopColor={`hsl(${(hue + 40) % 360}, 58%, 36%)`} /></LinearGradient>
        <ClipPath id={`${id}c`}><Circle cx={24} cy={24} r={24} /></ClipPath>
      </Defs>
      <Circle cx={24} cy={24} r={24} fill={`url(#${id})`} />
      <G clipPath={`url(#${id}c)`}>
        <Path d="M9 48 C9 39.5 15 36.6 24 36.6 C33 36.6 39 39.5 39 48 Z" fill="#dfe4ee" />
        <Rect x={20.6} y={33} width={6.8} height={5.5} fill="#aab2c5" />
        <Line x1={24} y1={7.6} x2={24} y2={13.5} stroke="#f4f6fb" strokeWidth={2} />
        <Circle cx={24} cy={7.2} r={2.7} fill="#ffd75e" />
        <Rect x={6.9} y={20.4} width={4.6} height={8.6} rx={2.1} fill="#c9d0de" />
        <Rect x={36.5} y={20.4} width={4.6} height={8.6} rx={2.1} fill="#c9d0de" />
        <Rect x={10} y={12.8} width={28} height={22.4} rx={7.4} fill="#f4f6fb" />
        <Rect x={13.4} y={17.6} width={21.2} height={10.6} rx={5.2} fill={dark} />
        <Circle cx={19.3} cy={22.9} r={2.55} fill="#8df5ff" />
        <Circle cx={28.7} cy={22.9} r={2.55} fill="#8df5ff" />
        <Rect x={19.2} y={30.4} width={9.6} height={1.9} rx={0.95} fill={dark} />
      </G>
      {ring && <Circle cx={24} cy={24} r={22.7} fill="none" stroke={ring} strokeWidth={2.7} />}
    </Svg>
  );
}

/** A person, to stand next to a robot where the two ways to play are shown. */
export function Person({ hue = 20, size = 40, ring }) {
  const id = useId().replace(/\W/g, '');
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1"><Stop offset="0" stopColor={`hsl(${hue}, 78%, 64%)`} /><Stop offset="1" stopColor={`hsl(${(hue + 30) % 360}, 66%, 40%)`} /></LinearGradient>
        <ClipPath id={`${id}c`}><Circle cx={24} cy={24} r={24} /></ClipPath>
      </Defs>
      <Circle cx={24} cy={24} r={24} fill={`url(#${id})`} />
      <G clipPath={`url(#${id}c)`} fill="#fffaf0">
        <Circle cx={24} cy={19} r={8.2} />
        <Path d="M7.5 48 C7.5 36 14 31 24 31 C34 31 40.5 36 40.5 48 Z" />
      </G>
      {ring && <Circle cx={24} cy={24} r={22.7} fill="none" stroke={ring} strokeWidth={2.7} />}
    </Svg>
  );
}

/** Three dots that come and go: this computer is thinking. */
export function ThinkingDots({ size = 20, color = '#1b1a22', back = '#ffd75e', style }) {
  const [go] = useState(() => new Animated.Value(reducedMotion() ? 0.5 : 0));
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const loop = Animated.loop(Animated.timing(go, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [go]);
  const dot = size * 0.2;
  return (
    <View pointerEvents="none" style={[{ height: size, width: size * 1.55, borderRadius: size / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.12, backgroundColor: back }, style]}>
      {[0, 1, 2].map((i) => {
        const at = 0.08 + i * 0.2;
        return <Animated.View key={i} style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: color, opacity: go.interpolate({ inputRange: [0, at, at + 0.14, at + 0.34, 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25] }) }} />;
      })}
    </View>
  );
}
