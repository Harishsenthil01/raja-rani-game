/** What makes Cricket Cards look like a match at night: the ground behind every screen, the turf the cards lie on, the cup, and the choice of the two formats. */
import { memo } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Check } from 'lucide-react-native';
import Text from '../../lib/Text';
import Fit from '../../lib/Fit';
import { tap } from '../../lib/haptics';
import { Row, T } from '../../kit';
import { tr } from '../../platform/language';
import { Mark } from './Card';
import { formatKey, formatName } from './figures';
import { CORAL, GROUND, NEON } from './theme';

const { c, f } = GROUND;
const GROUND_PHOTO = require('../../../assets/cricket-ground.jpg');
const WIDE_GROUND = require('../../../assets/cricket-ground-wide.jpg');

/** The ground at night, behind every Cricket Cards screen. */
export function Ground() {
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      <Image source={wide ? WIDE_GROUND : GROUND_PHOTO} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />
      <LinearGradient colors={['rgba(9,9,32,0.1)', 'rgba(9,9,32,0.3)', 'rgba(9,9,32,0.66)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Where the cards lie: mown grass at night with a rope of light round it, and the pitch with its creases and glowing stumps. */
export const Turf = memo(function Turf({ rect }) {
  const { w, h } = rect;
  const across = w >= h;
  const bands = Math.max(5, Math.round((across ? w : h) / 62));
  const pitch = { l: (across ? w : h) * 0.9, b: Math.min((across ? h : w) * 0.34, 96) };
  const crease = (at) => <Path key={at} d={`M${at} ${-pitch.b / 2 + 4}V${pitch.b / 2 - 4}`} stroke="#cfe8ff" strokeOpacity="0.55" strokeWidth={2} />;
  const stumps = (at) => [-7, 0, 7].flatMap((d) => [<Circle key={`g${at}${d}`} cx={at} cy={d} r={6} fill={NEON} fillOpacity={0.28} />, <Circle key={`${at}${d}`} cx={at} cy={d} r={2.2} fill="#e6f6ff" />]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: rect.x, top: rect.y, width: w, height: h, borderRadius: 16, overflow: 'hidden' }}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id="turfLight" cx="50%" cy="46%" r="75%"><Stop offset="0" stopColor="#4d8dff" stopOpacity="0.24" /><Stop offset="0.62" stopColor="#3a1a6e" stopOpacity="0.12" /><Stop offset="1" stopColor="#05051c" stopOpacity="0.66" /></RadialGradient>
        </Defs>
        {Array.from({ length: bands }, (_, i) => <Rect key={i} x={across ? (w / bands) * i : 0} y={across ? 0 : (h / bands) * i} width={(across ? w / bands : w) + 1} height={(across ? h : h / bands) + 1} fill={i % 2 ? '#1a2468' : '#141a52'} fillOpacity={0.9} />)}
        <G transform={`translate(${w / 2} ${h / 2})${across ? '' : ' rotate(90)'}`}>
          <Rect x={-pitch.l / 2} y={-pitch.b / 2} width={pitch.l} height={pitch.b} rx={5} fill="#a99bf0" fillOpacity={0.15} />
          {crease(-pitch.l / 2 + 22)}{crease(pitch.l / 2 - 22)}
          {stumps(-pitch.l / 2 + 10)}{stumps(pitch.l / 2 - 10)}
        </G>
        <Rect x={0} y={0} width={w} height={h} fill="url(#turfLight)" />
        {[[11, 0.12], [7, 0.24], [3.6, 0.95]].map(([width, opacity]) => <Rect key={width} x={6} y={6} width={w - 12} height={h - 12} rx={12} fill="none" stroke={NEON} strokeOpacity={opacity} strokeWidth={width} />)}
        <Rect x={6} y={6} width={w - 12} height={h - 12} rx={12} fill="none" stroke="#e9f7ff" strokeOpacity={0.9} strokeWidth={1.2} />
      </Svg>
    </View>
  );
});

/** A cup of our own with a ball on it, for the winner. */
export function Cup({ width = 300 }) {
  const w = width * 0.5;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={tr('cricket.belt')} style={{ width, alignItems: 'center' }}>
      <Svg width={w} height={w * 1.12} viewBox="0 0 200 224">
        <Defs>
          <SvgGradient id="cupGold" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#a86c08" /><Stop offset="0.28" stopColor="#ffe08a" /><Stop offset="0.55" stopColor="#f2b52c" /><Stop offset="1" stopColor="#8f5a05" /></SvgGradient>
          <RadialGradient id="cupBall" cx="0.62" cy="0.3" r="0.9"><Stop offset="0" stopColor="#ff7257" /><Stop offset="0.5" stopColor="#cc2220" /><Stop offset="1" stopColor="#70100f" /></RadialGradient>
        </Defs>
        <Path d="M52 78C16 70 10 128 66 134M148 78C184 70 190 128 134 134" fill="none" stroke="url(#cupGold)" strokeWidth={11} strokeLinecap="round" />
        <Path d="M46 66H154C154 116 140 150 112 158V176H88V158C60 150 46 116 46 66Z" fill="url(#cupGold)" stroke="#6d4303" strokeWidth={2.5} />
        <Ellipse cx="100" cy="66" rx="54" ry="10" fill="#8f5a05" stroke="#ffe9a8" strokeWidth={3} />
        <Path d="M66 176H134L142 194H58Z" fill="url(#cupGold)" stroke="#6d4303" strokeWidth={2.5} /><Rect x="50" y="193" width="100" height="22" rx="5" fill="#17174a" stroke="#ffce47" strokeWidth={2.5} />
        <Circle cx="100" cy="38" r="29" fill="url(#cupBall)" stroke="#5e0b0c" strokeWidth={2} />
        <Path d="M91 11Q112 38 91 65M98 9.500Q119 38 98 66.500" fill="none" stroke="#fff3e6" strokeWidth={2.2} />
        <Path d="M64 84C66 116 76 138 92 146" fill="none" stroke="#fff6d0" strokeOpacity={0.75} strokeWidth={5} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const LOOKS = {
  ipl: { colours: [CORAL, '#a51c5c', '#34145c'], marks: ['CSK', 'MI', 'RCB'].map((team) => ({ art: { format: 'ipl', team } })) },
  odi: { colours: ['#2fb4ff', '#1566d6', '#161a5e'], marks: ['India', 'Australia', 'England'].map((country) => ({ art: { format: 'odi', country } })) },
};

/** What is being played, always in view: a small label in the title bar. */
export function Tag({ setId, size = 'md' }) {
  const key = formatKey(setId);
  const big = size === 'lg';
  return (
    <View accessible accessibilityLabel={tr('cricket.format.played', { format: formatName(key) })} style={{ height: big ? 26 : 22, paddingHorizontal: big ? 11 : 8, borderRadius: 7, overflow: 'hidden', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }}>
      <LinearGradient colors={LOOKS[key].colours} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={{ fontFamily: f.num, fontSize: big ? 17 : 15, lineHeight: big ? 21 : 18, color: '#ffffff' }}>{formatName(key, true)}</Text>
    </View>
  );
}

/**
 * IPL or ODI / World Cup: which players, figures and cards. The same choice for a room, for one phone and against the
 * computer. `sets`: the two formats with how many players can be dealt; `value`: the id of the chosen one.
 */
export function Formats({ value, sets, onChange, title = true }) {
  const { width } = useWindowDimensions();
  const marks = title && width < 420 ? 2 : 3; // inside a panel on a narrow phone, the tick needs the room
  return (
    <View style={{ gap: 9 }} accessibilityRole="radiogroup" accessibilityLabel={tr('cricket.format')}>
      {title && <T v="bold">{tr('cricket.format.choose')}</T>}
      <Row gap={10} style={{ alignItems: 'stretch' }}>
        {(sets ?? []).map((x) => {
          const key = formatKey(x.id);
          const on = formatKey(value) === key;
          const name = formatName(key);
          const text = tr(`cricket.format.${key}.text`, { n: x.enabled });
          return (
            <Pressable
              key={key} onPress={() => { tap(); if (!on) onChange(x.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name}. ${text}`}
              style={({ pressed }) => [s.format, on && { borderColor: c.gold }, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <LinearGradient colors={LOOKS[key].colours} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, !on && { opacity: 0.42 }]} />
              <Row gap={5} style={!on && { opacity: 0.7 }}>{LOOKS[key].marks.slice(0, marks).map((card, i) => <Mark key={i} card={card} h={19} />)}</Row>
              <View>
                <Fit style={s.name} min={0.6}>{name}</Fit>
                <Fit style={s.text} min={0.75}>{text}</Fit>
              </View>
              {on && <View style={s.check}><Check size={14} color={c.goldInk} strokeWidth={3.6} /></View>}
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

const s = StyleSheet.create({
  format: { flex: 1, minWidth: 0, minHeight: 104, justifyContent: 'space-between', gap: 10, padding: 12, borderRadius: 14, borderWidth: 2.4, borderColor: c.line2, backgroundColor: '#15153f', overflow: 'hidden' },
  name: { fontFamily: f.display, fontSize: 22, lineHeight: 26, color: '#ffffff' },
  text: { fontFamily: f.uiBold, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.92)' },
  check: { position: 'absolute', right: 9, top: 9, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold },
});
