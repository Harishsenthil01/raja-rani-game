/**
 * The trump card, after the original playing cards: white border, number in an oval, the wrestler
 * filling the top and a silver-blue name plate. The stats are on a dark scoreboard: what it is on
 * the left, the number large and yellow on the right.
 * Measurements are in hundredths of the card's width (`u`), so it looks the same at any size.
 */
import { memo, useEffect, useId, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { BicepsFlexed, CalendarDays, Crown, Dumbbell, Ruler, Shirt, Star, Swords, Trophy, Weight, Zap } from 'lucide-react-native';
import Text from '../../lib/Text';
import { getServer } from '../../lib/api';
import { bump } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { scriptOf } from '../../lib/script';
import { widthOf } from '../../lib/measure';
import { tr } from '../../platform/language';
import { statName } from './labels';
import { useSkin } from './skin';
import { ARENA, PRINT } from './theme';
import { mix, portrait } from './portrait';
import { statParts, statText } from './format';
import { PHOTOS } from './photos';

export const RATIO = 1.46;
const F = ARENA.f;
const STAR = 'M50 18l9.400 19.700 21.600 2.800-15.800 15 4 21.400L50 66.500 30.800 76.900l4-21.400-15.800-15 21.600-2.800Z';

/** How wide a line is at size 1 in the card's bold font. */
export const span = (text) => widthOf(text, F.num);
/** The largest size, up to `max`, at which a line of capitals (set slightly apart) fits `width`. */
export const fit = (text, width, max) => Math.min(max, (width - text.length * 0.5) / (Math.max(0.5, widthOf(text.toUpperCase(), F.display)) * 1.04));

/** The number in full size with its unit after it, smaller. */
function Value({ attr, value, size, color, style }) {
  const [main, unit] = statParts(attr, value);
  return (
    <Text style={[st.value, { fontSize: size, lineHeight: size * 1.16, color }, style]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
      {main}{!!unit && <Text style={{ fontSize: size * 0.56 }}> {unit}</Text>}
    </Text>
  );
}

const valueSpan = (attr, value) => {
  const [main, unit] = statParts(attr, value);
  return span(main) + (unit ? 0.27 + span(unit) * 0.56 : 0);
};

export const photoUrl = (id) => `${getServer()}/api/wwe/photos/${id}`;

/* ---------- picture */

/**
 * The wrestler. A photo somebody uploaded comes first, then the photo that ships with the app,
 * then a drawn portrait in the card's own colours.
 * uri    a photo chosen on this phone but not saved yet
 * small  the picture is shown much smaller than it was made, so a smaller copy is decoded
 */
export const CardArt = memo(function CardArt({ photo, art, uri, small }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const [failed, setFailed] = useState(null);
  const src = uri ?? (photo ? photoUrl(photo) : null);
  const { look, tone = '#2a78c2', accent = '#ffb52e', stock } = art ?? {};
  const source = src && failed !== src ? { uri: src } : PHOTOS[stock];
  if (source) return <Image source={source} onError={source.uri === src ? () => setFailed(src) : undefined} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" resizeMethod={small ? 'resize' : 'auto'} fadeDuration={0} />;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 120 100" preserveAspectRatio="xMidYMin slice" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={`g${id}`} cx="60" cy="34" r="84" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={mix(tone, '#ffffff', 0.42)} />
          <Stop offset="0.42" stopColor={mix(tone, '#07070a', 0.32)} />
          <Stop offset="1" stopColor={mix(tone, '#07070a', 0.88)} />
        </RadialGradient>
      </Defs>
      <Rect width="120" height="100" fill={`url(#g${id})`} />
      <Path d="M8 -4 18 -4 52 104 14 104ZM112 -4 102 -4 68 104 106 104ZM56 -4 64 -4 84 104 36 104Z" fill="#ffffff" opacity={0.09} />
      {portrait({ look, tone, accent }).map((p, i) => (
        <Path key={i} d={p.d} fill={p.fill} fillRule={p.rule} stroke={p.line} strokeWidth={p.w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={p.dash} opacity={p.o ?? 1} />
      ))}
    </Svg>
  );
});

function Plate({ u, card, plain, style }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <View style={{ height: 21 * u, marginTop: -15 * u, marginHorizontal: 1.5 * u, paddingBottom: 1.7 * u, zIndex: 2, alignItems: 'center', justifyContent: 'center', ...style }}>
      <Svg width="100%" height="100%" viewBox="0 0 91 20" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGradient id={`p${id}`} x1="0" y1="0" x2="0" y2="1">
            {PRINT.plate.map((c, i) => <Stop key={c} offset={[0, 0.18, 0.62, 1][i]} stopColor={c} />)}
          </SvgGradient>
        </Defs>
        <Path d="M10 1.500H81C86.500 1.500 90 5 90 10S86.500 18.500 81 18.500H10C4.500 18.500 1 15 1 10S4.500 1.500 10 1.500Z" fill={`url(#p${id})`} stroke="#0f1a2c" strokeWidth={0.9} />
        <Path d="M11 3.300H80C84.500 3.300 88 6 88 10S84.500 16.700 80 16.700H11C6.500 16.700 3 14 3 10S6.500 3.300 11 3.300Z" fill="#16294a" fillOpacity={0.55} stroke="#dfe9f6" strokeOpacity={0.55} strokeWidth={0.5} />
      </Svg>
      <Text style={[st.plateName, { fontSize: fit(card.name, 78 * u, 10.8 * u), lineHeight: 11 * u, textShadowOffset: { width: 0, height: 0.55 * u }, maxWidth: 80 * u }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{card.name}</Text>
      {!!card.subtitle && !plain && <Text style={[st.plateNick, { fontSize: 4.6 * u, lineHeight: 5.4 * u, maxWidth: 80 * u }]} numberOfLines={1}>{card.subtitle}</Text>}
    </View>
  );
}

/* ---------- stats */

const ICONS = [
  [/^rank/i, Trophy], [/fight|match|bout/i, Swords], [/chest/i, Shirt], [/bicep|arm/i, BicepsFlexed], [/height|tall|reach/i, Ruler], [/weight|heavy/i, Weight],
  [/title|champion|belt|win/i, Crown], [/age|year|debut/i, CalendarDays], [/speed|quick/i, Zap], [/strength|power|lift|bench/i, Dumbbell],
];
/** A picture for a stat. Stats are made up by whoever builds a card set, so it goes by the name. */
export const iconFor = (attr) => ICONS.find(([is]) => is.test(attr.name))?.[1] ?? Star;

const blank = (value) => value === null || value === undefined;
const nameSpan = (attr) => { const name = statName(attr).toUpperCase(); return span(name) + (scriptOf(name) ? 0 : name.length * 0.045); };

/**
 * One size for every name and one for every number on a card, so it reads like a scoreboard.
 * A wide, low plate has the icon and the name on one line; otherwise the icon is above the name.
 */
function statSizes(attributes, stats, w, h) {
  const line = w > h * 3;
  const pad = Math.max(4, Math.min(14, w * 0.065));
  const name = line ? Math.min(h * 0.42, 20) : Math.min(h * 0.27, 21);
  const icon = line ? name * 1.05 : name * 1.12;
  const value = h * (line ? 0.66 : 0.54);
  const room = w - pad * 2 - 4;
  const k = Math.min(1, ...attributes.map((a) => {
    const label = line ? icon + 5 + nameSpan(a) * name : Math.max(icon, nameSpan(a) * name);
    return room / (label + 6 + valueSpan(a, stats?.[a.key]) * value * 1.03);
  }));
  return { line, pad, name: name * Math.max(k, 0.74), icon: icon * Math.max(k, 0.74), value: value * k };
}

/**
 * One stat. On your turn it is a raised, gold-edged button, and a light runs across all of them: each
 * one lifts a little as it passes, so it's plain that they can be tapped.
 * state  'picked' once it has been called, 'other' for the ones that weren't
 */
function Stat({ attr, value, w, h, size, radius, onPick, state, order }) {
  const picked = state === 'picked';
  const live = Boolean(onPick) && !blank(value);
  const Icon = iconFor(attr);
  const [glow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live || picked || reducedMotion()) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(250 + order * 190),
      Animated.timing(glow, { toValue: 1, duration: 210, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(Math.max(0, 1700 - order * 190)),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow, order, live, picked]);
  const ink = picked ? '#ffffff' : PRINT.label;
  const label = (
    <View style={size.line ? st.nameLine : { gap: size.name * 0.12 }}>
      <Icon size={size.icon} color={picked ? '#ffffff' : PRINT.value} strokeWidth={2.4} />
      <Text style={[st.label, { fontSize: size.name, lineHeight: size.name * 1.14, letterSpacing: size.name * 0.045, color: ink }]} numberOfLines={1}>{statName(attr)}</Text>
    </View>
  );
  const box = [st.stat, { width: w, height: h, borderRadius: radius, paddingHorizontal: size.pad, opacity: state === 'other' ? 0.36 : 1 }];
  const body = (
    <>
      <LinearGradient colors={picked ? PRINT.statCalled : live ? PRINT.statLive : PRINT.stat} style={StyleSheet.absoluteFill} />
      {live && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff', opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.26] }) }]} />}
      {label}
      <Value attr={attr} value={value} size={size.value} color={picked ? '#ffffff' : PRINT.value} style={{ fontFamily: size.value > 19 ? F.card : F.num }} />
    </>
  );
  if (!live) return <View style={[box, { borderColor: picked ? '#ffb3b8' : 'rgba(255,255,255,0.13)', borderWidth: 1 }]}>{body}</View>;
  return (
    <Animated.View style={{ transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) }] }}>
      <Pressable
        onPress={() => { bump(); onPick(attr.key); }}
        accessibilityRole="button"
        accessibilityLabel={tr('wwe.call.label', { stat: statName(attr), value: statText(attr, value) })}
        style={({ pressed }) => [box, { borderColor: PRINT.value, borderWidth: 1.5, borderBottomWidth: pressed ? 1.5 : 4, borderBottomColor: '#b98a12', transform: [{ translateY: pressed ? 2 : 0 }, { scale: pressed ? 0.96 : 1 }] }]}
      >
        {body}
      </Pressable>
    </Animated.View>
  );
}

/** The stats of a card in a grid. */
function Board({ card, attributes, w, h, cols, gap, radius, onPick, can, picked, again }) {
  const rows = Math.ceil(attributes.length / cols);
  const cw = (w - gap * (cols - 1)) / cols;
  const ch = (h - gap * (rows - 1)) / rows;
  const size = statSizes(attributes, card.stats, cw, ch);
  const last = attributes.length % cols; // an odd one at the end takes the whole row
  const wide = last ? (w - gap * (last - 1)) / last : cw;
  const open = (a) => onPick && (!can || can.includes(a.key)) && !blank(card.stats?.[a.key]);
  return (
    <View style={{ width: w, height: h, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {attributes.map((a, i) => (
        <Stat
          key={a.key} attr={a} value={card.stats?.[a.key]} w={(last && i >= attributes.length - last ? wide : cw) - 0.01} h={ch} size={size} radius={radius} order={i}
          onPick={open(a) ? onPick : null} state={picked === a.key ? 'picked' : picked && !again ? 'other' : null}
        />
      ))}
    </View>
  );
}

const spoken = (card, attributes) => `${card.name}. ${attributes.map((a) => `${statName(a)} ${statText(a, card.stats?.[a.key])}`).join(', ')}`;

/**
 * The full card.
 * onPick(key)  makes the stats tappable; `can` limits which ones
 * picked       the stat that has been called: it lights up and the rest step back
 */
function WweTrumpCard({ card, attributes, width, height = width * RATIO, onPick, can, picked, uri, style }) {
  const u = width / 100;
  const rows = Math.ceil(attributes.length / 2);
  const gap = (onPick ? 1.7 : 1.3) * u;
  const pad = 1.9 * u;
  const rowH = Math.max((rows > 3 ? 12 : 13.6) * u, onPick ? 44 : 0);
  return (
    <View style={[st.paper, { width, height, borderRadius: 5.5 * u, padding: 3 * u }, style]} accessible={!onPick} accessibilityLabel={spoken(card, attributes)}>
      <View style={[st.inner, { borderRadius: 3.2 * u }]}>
        <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#101015' }}>
          <CardArt photo={card.photo} uri={uri} art={card.art} />
          <Oval u={u} no={card.no} />
        </View>
        <Plate u={u} card={card} />
        <View style={{ backgroundColor: PRINT.board, paddingTop: 4.6 * u, marginTop: -4 * u, paddingBottom: pad, paddingHorizontal: pad }}>
          <Board card={card} attributes={attributes} w={width - 6 * u - pad * 2} h={rows * rowH + (rows - 1) * gap} cols={2} gap={gap} radius={1.9 * u} onPick={onPick} can={can} picked={picked} />
        </View>
      </View>
    </View>
  );
}

/** The card's number, top left like on a playing card. */
function Oval({ u, no }) {
  if (!no) return null;
  return (
    <View style={[st.oval, { top: 2.5 * u, left: 2.5 * u, minWidth: 17 * u, height: 12 * u, borderRadius: 7 * u, paddingHorizontal: 2.6 * u, gap: 1 * u }]}>
      <Svg width={5 * u} height={5 * u} viewBox="15 14 70 66"><Path d={STAR} fill="#17120a" /></Svg>
      <Text style={{ fontFamily: F.card, fontSize: 8.6 * u, lineHeight: 10.4 * u, color: '#17120a' }}>{no}</Text>
    </View>
  );
}

/** The card for a sideways phone, split in two: the wrestler on the left, the stats on the right. `again`: after one stat, another can be tapped. */
function WweSplitCard({ card, attributes, width, height, onPick, can, picked, again }) {
  const edge = Math.max(3, Math.min(5, height * 0.02));
  const inner = { w: width - edge * 2, h: height - edge * 2 };
  const photo = Math.min(inner.w * 0.37, inner.h * 0.82);
  const u = photo / 94;
  const low = width > height * 3; // your card while others play: a low strip, with three stats in a row
  const pad = low ? 5 : 8;
  return (
    <View style={[st.paper, { width, height, borderRadius: 14, padding: edge }]} accessible={!onPick} accessibilityLabel={spoken(card, attributes)}>
      <View style={[st.inner, { borderRadius: 14 - edge, flexDirection: 'row' }]}>
        <View style={{ width: photo, overflow: 'hidden', backgroundColor: '#101015' }}>
          <CardArt photo={card.photo} art={card.art} />
          <Oval u={u} no={card.no} />
          <Plate u={u} card={card} plain={u < 1.3} style={{ position: 'absolute', left: 0, right: 0, bottom: 2 * u, marginTop: 0 }} />
        </View>
        <View style={{ padding: pad }}>
          <Board card={card} attributes={attributes} w={inner.w - photo - pad * 2} h={inner.h - pad * 2} cols={low ? 3 : 2} gap={low ? 4 : 7} radius={low ? 6 : 9} onPick={onPick} can={can} picked={picked} again={again} />
        </View>
      </View>
    </View>
  );
}

/** A small card: picture and name, and the called stat in large print when there is one. `hide`: not yet. */
function WweMiniCard({ card, attr, hide, width, height = width * RATIO, tone, style }) {
  const u = width / 100;
  const value = attr ? card.stats?.[attr.key] : null;
  const [main, unit] = attr ? statParts(attr, value) : ['', ''];
  const size = Math.min(25 * u, (84 * u) / (span(main) + (unit ? 0.27 + span(unit) * 0.56 : 0) || 1));
  return (
    <View style={[st.paper, { width, height, borderRadius: 7 * u, padding: 3.6 * u }, tone === 'win' && { backgroundColor: ARENA.c.gold }, style]} accessible accessibilityLabel={attr && !hide ? `${card.name}, ${attr.name} ${statText(attr, value)}` : card.name}>
      <View style={[st.inner, { borderRadius: 4 * u }]}>
        <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#101015' }}>
          <CardArt photo={card.photo} art={card.art} small />
        </View>
        <View style={{ backgroundColor: '#16294a', paddingVertical: 2 * u, paddingHorizontal: 2 * u, borderTopWidth: 1, borderTopColor: '#9fb6d3' }}>
          <Text style={[st.smallName, { fontSize: fit(card.name, 83 * u, 14 * u), lineHeight: 16.5 * u }]} numberOfLines={1}>{card.name}</Text>
        </View>
        {attr && (
          <View style={[st.miniStat, tone === 'win' && { backgroundColor: ARENA.c.gold }]}>
            <Value attr={attr} value={value} size={size} color={tone === 'win' ? '#17120a' : PRINT.value} style={{ fontFamily: F.card, textAlign: 'center', opacity: hide ? 0 : 1 }} />
          </View>
        )}
      </View>
    </View>
  );
}

const BACK = require('../../../assets/card-back.jpg'), WIDE_BACK = require('../../../assets/card-back-wide.jpg');

/** The back of a card. It's a picture, so a whole deck can fly across the table without slowing the phone. */
const WweCardBack = memo(function CardBack({ width, height = width * RATIO, flat, style }) {
  const wide = width > height;
  const u = (wide ? height : width) / 100;
  return (
    <View style={[flat ? st.flat : st.paper, { width, height, borderRadius: wide ? 14 : 6.5 * u, padding: 3.6 * u }, style]}>
      <View style={[st.inner, { borderRadius: 4 * u, backgroundColor: '#9b1420' }]}>
        <Image source={wide ? WIDE_BACK : BACK} style={{ width: '100%', height: '100%' }} resizeMode="cover" fadeDuration={0} />
      </View>
    </View>
  );
});

/* ---------- what the table puts down: these cards, or those of the game whose skin is on (skin.js) */

const drawn = (name, Wwe) => function CardFace(props) {
  const Own = useSkin().parts[name] ?? Wwe;
  return <Own {...props} />;
};
export const TrumpCard = drawn('TrumpCard', WweTrumpCard);
export const SplitCard = drawn('SplitCard', WweSplitCard);
export const MiniCard = drawn('MiniCard', WweMiniCard);
export const CardBack = drawn('CardBack', WweCardBack);

/** Turns a card over in 3D: edge-on, swap the side, and round again. `start`: it already lies face up. */
export function Flip({ up, start = false, front, back, delay = 0, duration = 440, style }) {
  const [shown, setShown] = useState(start);
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (up === shown) return undefined;
    let live = true;
    Animated.timing(a, { toValue: 1, duration: duration / 2, delay, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
      if (!finished || !live) return;
      setShown(up);
      a.setValue(-1);
      Animated.timing(a, { toValue: 0, duration: duration * 0.7, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    });
    return () => { live = false; };
  }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={[style, { transform: [{ perspective: 1000 }, { rotateY: a.interpolate({ inputRange: [-1, 1], outputRange: ['-90deg', '90deg'] }) }] }]}>
      {shown ? front : back}
    </Animated.View>
  );
}

const st = StyleSheet.create({
  paper: { backgroundColor: PRINT.paper, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 9 },
  flat: { backgroundColor: PRINT.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.4)' },
  inner: { flex: 1, overflow: 'hidden', backgroundColor: PRINT.board },
  oval: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: 'rgba(0,0,0,0.35)' },
  plateName: { fontFamily: F.card, color: PRINT.plateName, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center', textShadowColor: '#1c0b00', textShadowRadius: 1.5 },
  smallName: { fontFamily: F.card, color: PRINT.plateName, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center' }, // no glow: with many cards on the screen it costs more time than everything else
  plateNick: { fontFamily: F.numSemi, color: PRINT.plateNick, letterSpacing: 0.3, textAlign: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  label: { fontFamily: F.numSemi, textTransform: 'uppercase' },
  value: { fontFamily: F.num },
  miniStat: { backgroundColor: PRINT.board, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
});
