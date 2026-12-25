/**
 * The cricket cards. Two kinds, after the printed ones: IPL cards in the colours of the team, with the figures on dark
 * plates; ODI cards on white paper with the colours and the flag of the country, and the figures in a white table.
 *
 * Everything on them has to be readable without zooming in (guidelines.md, "Cricket cards"):
 * - No letters on the photo. The side, the format and the number stand in a bar over it, the name and the role under it.
 * - Letters always have a plain colour behind them, with a contrast of at least 4.5 to 1.
 * - A long name takes two lines instead of getting tiny, and a small card has the last name only.
 * Measurements are in hundredths of the card's width (`u`), so a card looks the same at any size.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Trophy } from 'lucide-react-native';
import Text from '../../lib/Text';
import { getServer } from '../../lib/api';
import { bump } from '../../lib/haptics';
import { widthOf } from '../../lib/measure';
import { reducedMotion } from '../../lib/motion';
import { real } from '../../lib/type';
import { tr } from '../../platform/language';
import { statParts, statText } from '../wwe/format';
import { statName } from '../wwe/labels';
import { calledFor, roleName, shortName, tinyName } from './figures';
import { FORMATS } from './local/formats';
import { ORIGINALS } from './local/players';
import { PHOTOS } from './photos';
import { CARD, countrySide, FLAGS, teamName, teamSide } from './sides';
import { GROUND } from './theme';

const RATIO = 1.46; // the same shape as every card at this table
const F = GROUND.f;
const { paper: PAPER, ink: INK, dark: DARK, figure: FIGURE } = CARD;
const SHAPE = 1.12; // the photos are this much wider than high

const isIpl = (card) => card.art?.format !== 'odi';
const sideOf = (card) => (isIpl(card) ? teamSide(card.art?.team) : countrySide(card.art?.country));
const blank = (v) => v === null || v === undefined;
/** The largest size, up to `max`, at which a line fits `width`. */
const fitted = (text, font, width, max) => Math.min(max, width / Math.max(0.5, widthOf(text, font) * 1.06)); // Android draws small letters a little wider
/** The size a text is really seen at: some of the lettering is drawn smaller than its number says (lib/type.js). */
const seen = (size, font) => size * real(font)[1];
const READABLE = 10; // in points: smaller than this, a line is left out rather than printed

/* ---------- picture */

export const photoUrl = (id) => `${getServer()}/api/cricket/photos/${id}`;

/** The player: the photo an admin has uploaded, else the one that comes with the app, else a figure in a cap. `uri`: chosen on this phone, not saved yet. */
/** `room`: { w, h }, the place it has. If that is flatter than the photo, the upper part is shown, because that is where the face is. */
export const Photo = memo(function Photo({ card, uri, small, room }) {
  const [failed, setFailed] = useState(null);
  const src = uri ?? (card.photo ? photoUrl(card.photo) : null);
  const source = src && failed !== src ? { uri: src } : PHOTOS[card.art?.stock];
  const whole = room && room.w / SHAPE; // how high all of it would be
  const place = whole > room?.h ? { position: 'absolute', left: 0, top: -(whole - room.h) * 0.12, width: room.w, height: whole } : [StyleSheet.absoluteFill, { width: '100%', height: '100%' }];
  if (source) return <Image source={source} onError={source.uri === src ? () => setFailed(src) : undefined} style={place} resizeMode="cover" resizeMethod={small ? 'resize' : 'auto'} fadeDuration={0} />;
  const side = sideOf(card);
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['#dbe9f8', side.main]} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" viewBox="0 0 112 100" preserveAspectRatio="xMidYMax slice" style={StyleSheet.absoluteFill}>
        <Path d="M20 100C20 78 36 70 56 70S92 78 92 100Z" fill={side.deep} />
        <Circle cx="56" cy="48" r="19" fill="#c99a6d" />
        <Path d="M36 44C36 26 76 26 76 44Q92 45 94 50L60 47Z" fill={side.trim} />
      </Svg>
    </View>
  );
});

/* ---------- marks */

/** The team in letters on our own badge, or the country's flag. */
export function Mark({ card, h }) {
  const side = sideOf(card);
  const { team, country } = card.art ?? {};
  if (!isIpl(card) && FLAGS[country]) return <Image source={FLAGS[country]} style={{ width: h * 1.33, height: h, borderRadius: h * 0.12 }} accessibilityLabel={country} />;
  const letters = isIpl(card) ? team ?? 'IPL' : country === 'West Indies' ? 'WI' : (country ?? '').slice(0, 3).toUpperCase();
  const w = h * 1.62;
  return (
    <View style={{ width: w, height: h, borderRadius: h * 0.24, borderBottomLeftRadius: h * 0.5, borderBottomRightRadius: h * 0.5, borderWidth: Math.max(1, h * 0.07), borderColor: side.trim, backgroundColor: side.deep, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.card, fontSize: fitted(letters, F.card, w * 0.86, h * 0.7), lineHeight: h * 0.8, color: side.trim }} numberOfLines={1}>{letters}</Text>
    </View>
  );
}

const cupsOf = (card) => (!isIpl(card) && card.art?.cups?.length ? card.art.cups.join(', ') : '');
const sideName = (card) => (isIpl(card) ? teamName(card.art?.team) : card.art?.country) ?? '';

/** The bar over the photo: the badge of the team or the flag, whose side it is, and the format with the card's number. */
function Bar({ card, w, h }) {
  const ipl = isIpl(card);
  const side = sideOf(card);
  const tag = `${ipl ? 'IPL' : 'ODI'}${card.no > 1000 ? '' : ` ${card.no}`}`;
  const font = Math.min(h * 0.6, 19);
  const pill = widthOf(tag, F.num) * font * 1.06 + h * 0.44;
  const mark = ipl ? h * 0.82 * 1.62 : FLAGS[card.art?.country] ? h * 0.62 * 1.33 : 0;
  const who = sideName(card);
  const size = fitted(who, F.num, w - mark - pill - h * 0.92, h * 0.66);
  return (
    <View style={{ width: w, height: h, flexDirection: 'row', alignItems: 'center', paddingLeft: h * 0.24, paddingRight: h * 0.14, gap: h * 0.26, backgroundColor: side.deep }}>
      {mark > 0 && <Mark card={card} h={ipl ? h * 0.82 : h * 0.62} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        {(seen(size, F.num) >= READABLE || !mark) && <Text style={{ fontFamily: F.num, fontSize: size, lineHeight: h * 0.86, color: '#ffffff' }} numberOfLines={1}>{who}</Text>}
      </View>
      <View style={{ height: h * 0.74, width: pill, borderRadius: h * 0.18, alignItems: 'center', justifyContent: 'center', backgroundColor: ipl ? side.trim : PAPER }}>
        <Text style={{ fontFamily: F.num, fontSize: font, lineHeight: h * 0.74, color: ipl ? DARK : INK }} numberOfLines={1}>{tag}</Text>
      </View>
    </View>
  );
}

/** The name on one line or on two, whichever comes out larger. `short`: what the player is called for short. */
function nameLines(card, room, h, short) {
  const name = (short ? calledFor(card.name) : card.name).toUpperCase();
  let best = { lines: [name], size: fitted(name, F.card, room, h * 0.68) };
  const words = name.split(' ');
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const size = Math.min(h * 0.44, ...lines.map((line) => fitted(line, F.card, room, h)));
    if (size > best.size * 1.05) best = { lines, size };
  }
  return best;
}
/** The letters of a name, one or two lines of the same size, in the dark colour of the side. */
function Name({ card, room, h, short, least = 0 }) {
  const full = nameLines(card, room, h, short);
  const { lines, size } = !short && seen(full.size, F.card) < least ? nameLines(card, room, h, true) : full;
  const line = lines.length > 1 ? Math.min(size * 1.1, h * 0.49) : h * 0.92;
  return lines.map((text) => <Text key={text} style={{ fontFamily: F.card, fontSize: size, lineHeight: line, color: isIpl(card) ? sideOf(card).deep : INK, textAlign: 'center' }} numberOfLines={1}>{text}</Text>);
}

/** The name on its slanted white strip, with a line in the colour of the side below it. */
function NameStrip({ card, w, h, short }) {
  const side = sideOf(card);
  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[StyleSheet.absoluteFill, { marginHorizontal: h * 0.1, backgroundColor: PAPER, borderRadius: Math.min(5, h * 0.14), transform: [{ skewX: '-7deg' }], borderBottomWidth: Math.max(1.5, h * 0.08), borderBottomColor: isIpl(card) ? side.trim : side.main }]} />
      <Name card={card} room={w - h * 0.42} h={h * 0.92} short={short} />
    </View>
  );
}

/** Under the name: what the player does, the years, and the World Cups won. What there is no room for in readable letters is left out, from the end. */
function About({ card, w, h }) {
  const ipl = isIpl(card);
  const side = sideOf(card);
  const cups = cupsOf(card);
  const [role, years] = [roleName(card.subtitle), card.art?.years];
  const font = Math.min(h * 0.76, 17);
  const room = w - h * 1.1;
  const start = [role, years].filter(Boolean).join(' · ');
  const ways = [cups && [`${start} · ${tr('cricket.card.cup', { years: cups })}`], cups && [start, cups], [start], [role]].filter(Boolean);
  const sizeOf = (way) => fitted(way.join(''), F.num, room - (way.length > 1 ? font * 1.7 : 0), font);
  const way = ways.find((x) => seen(sizeOf(x), F.num) >= Math.min(seen(font, F.num), READABLE)) ?? [role];
  const size = sizeOf(way);
  if (!role && !years) return null;
  const letters = { fontFamily: F.num, fontSize: size, lineHeight: h * 0.94, color: ipl ? DARK : '#ffffff' };
  return (
    <View style={{ height: h, maxWidth: w, paddingHorizontal: h * 0.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ipl ? side.trim : side.deep, borderRadius: Math.min(4, h * 0.2), transform: [{ skewX: '-7deg' }] }]} />
      <Text style={letters} numberOfLines={1}>{way[0]}</Text>
      {way.length > 1 && <View style={{ marginLeft: size * 0.45 }}><Trophy size={size} color="#ffd45c" strokeWidth={2.6} /></View>}
      {way.length > 1 && <Text style={[letters, { marginLeft: size * 0.25 }]} numberOfLines={1}>{way[1]}</Text>}
    </View>
  );
}

/* ---------- figures */

/** In two columns the batting is on the left and the bowling on the right, with the big scores in the last row, as on printed cards. */
const PAIRED = ['matches', 'wickets', 'runs', 'bowling', 'top', 'economy', 'average', 'best', 'strike', 'catches', 'hundreds', 'fifties', 'sixes'];
const LAST_ROW = ['hundreds', 'fifties', 'sixes'];

/** Every figure of the card's format, also one that isn't played (see played() in formats.js). A sample shows only what it is given. */
const printed = (card, attributes) => (card.art?.brief ? attributes : FORMATS.find((x) => x.key === (card.art?.format ?? 'ipl')).attributes);

/** How wide each figure gets at most among the cards of a format. The plates are laid out for that, so a figure is in the same place on every card. */
const widest = {};
const widestOf = (format) => (widest[format] ??= Object.fromEntries(FORMATS.find((x) => x.key === format).attributes.map((a) => [a.key, Math.max(...ORIGINALS.filter((p) => p[format]).map((p) => widthOf(statParts(a, p[format].stats[a.key])[0], F.num)))])));

/**
 * How to lay the figures out: the rows that keep names and numbers largest, and no plate too small for a finger. Where
 * they don't divide evenly the first rows get one more, so no plate is ever alone. `low`: a strip, where cricket's own
 * short forms (SR, HS) may be used if that makes them larger.
 */
function layOut({ list, stats, format, w, h, gap, live, pairs, low }) {
  const most = widestOf(format);
  const values = list.map((a) => Math.max(widthOf(statParts(a, stats?.[a.key])[0], F.num), most[a.key] ?? 0));
  const [lk, vk] = [seen(1, F.numSemi), seen(1, F.num)];
  const n = list.length;
  const tail = pairs ? list.filter((a) => LAST_ROW.includes(a.key)).length : 0;
  const plans = pairs ? [[...Array.from({ length: Math.ceil((n - tail) / 2) }, () => 2), ...(tail ? [tail] : [])]]
    : [2, 3, 4, 5, 6].filter((rows) => rows <= n / 2).map((rows) => Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0)));
  let best = null;
  for (const name of low ? [shortName, tinyName] : [shortName]) {
    const labels = list.map((a) => widthOf(name(a), F.numSemi));
    for (const rows of plans) {
      const wide = (w - gap * (rows[0] - 1)) / rows[0];
      const ch = (h - gap * (rows.length - 1)) / rows.length;
      const pad = Math.max(2.5, Math.min(10, wide * 0.036));
      // the room on each plate: in a row with more of them they are narrower
      const rooms = rows.flatMap((count) => Array.from({ length: count }, () => (w - gap * (count - 1)) / count - pad * 2 - 3));
      const tight = (f) => Math.min(...rooms.map((room, i) => room / f(i)));
      const over = { line: false, label: Math.min(ch * 0.31 / lk, 14.5 / lk, tight((i) => labels[i] * 1.05)), value: Math.min(ch * 0.46 / vk, 28 / vk, tight((i) => values[i] * 1.05)) };
      const [L, V] = [Math.min(ch * 0.48, 15) / lk, Math.min(ch * 0.66, 26) / vk];
      const k = Math.min(1, tight((i) => labels[i] * L * 1.05 + 5 + values[i] * V * 1.05));
      const beside = { line: true, label: L * k, value: V * k };
      for (const way of [over, beside]) {
        // Past a comfortable size nothing is gained, so the fewer rows win.
        const score = Math.min(Math.min(way.label * lk, 13) / 9, Math.min(way.value * vk, 21) / 13) * (live ? Math.min(1, Math.min(wide, ch) / 40) : 1);
        if (!best || score > best.score * 1.02) best = { ...way, rows, ch, pad, name, score };
      }
    }
  }
  return best;
}

/**
 * One figure. On your turn it is a raised button, and a light runs across all of them, so it's plain that they can be
 * tapped. state: 'picked' once it has been called, 'other' for the ones that weren't.
 */
function Figure({ attr, value, w, size, radius, card, onPick, state, order }) {
  const ipl = isIpl(card);
  const side = sideOf(card);
  const picked = state === 'picked';
  const live = Boolean(onPick) && !blank(value);
  const [glow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live || picked || reducedMotion()) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(250 + order * 110),
      Animated.timing(glow, { toValue: 1, duration: 210, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(Math.max(0, 2100 - order * 110)),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow, order, live, picked]);
  const colours = picked ? ['#ffd45c', '#f0a51c'] : ipl ? (live ? ['rgba(10,8,34,0.6)', 'rgba(10,8,34,0.76)'] : ['rgba(0,0,0,0.5)', 'rgba(0,0,0,0.62)']) : live ? ['#ffffff', '#e4eefb'] : ['#f5f8fc', '#eaf0f8'];
  const ink = picked ? '#221000' : ipl ? '#ffffff' : INK;
  const edge = picked ? '#fff3cf' : ipl ? (live ? side.trim : 'rgba(255,255,255,0.26)') : live ? side.main : 'rgba(13,33,55,0.24)';
  const none = blank(value);
  const box = [s.figure, { width: w, height: size.ch, borderRadius: radius, paddingHorizontal: size.pad, borderColor: edge, borderWidth: live || picked ? 1.5 : 1, opacity: state === 'other' ? 0.36 : 1 }, size.line ? s.line : s.over];
  const body = (
    <>
      <LinearGradient colors={colours} style={StyleSheet.absoluteFill} />
      {live && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ipl ? '#ffffff' : side.main, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.24] }) }]} />}
      <Text style={{ fontFamily: F.numSemi, fontSize: size.label, lineHeight: seen(size.label, F.numSemi) * 1.26, color: ink }} numberOfLines={1}>{size.name(attr)}</Text>
      <Text style={{ fontFamily: F.num, fontSize: size.value, lineHeight: seen(size.value, F.num) * 1.2, color: picked ? '#221000' : none ? (ipl ? 'rgba(255,255,255,0.8)' : 'rgba(13,33,55,0.74)') : ipl ? FIGURE : INK }} numberOfLines={1}>{statParts(attr, value)[0]}</Text>
    </>
  );
  if (!live) return <View style={box}>{body}</View>;
  return (
    <Animated.View style={{ transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }}>
      <Pressable
        onPress={() => { bump(); onPick(attr.key); }}
        accessibilityRole="button"
        accessibilityLabel={tr('wwe.call.label', { stat: statName(attr), value: statText(attr, value) })}
        style={({ pressed }) => [...box, { borderBottomWidth: pressed ? 1.5 : 3.5, transform: [{ translateY: pressed ? 2 : 0 }, { scale: pressed ? 0.96 : 1 }] }]}
      >
        {body}
      </Pressable>
    </Animated.View>
  );
}

function Figures({ card, attributes, w, h, gap, radius, onPick, can, picked, again, pairs, low }) {
  const list = useMemo(() => {
    const all = printed(card, attributes);
    return pairs ? [...all].sort((a, b) => PAIRED.indexOf(a.key) - PAIRED.indexOf(b.key)) : all;
  }, [card, attributes, pairs]);
  const size = layOut({ list, stats: card.stats, format: isIpl(card) ? 'ipl' : 'odi', w, h, gap, live: Boolean(onPick), pairs, low });
  const playable = (a) => attributes.some((x) => x.key === a.key);
  const open = (a) => onPick && playable(a) && (!can || can.includes(a.key)) && !blank(card.stats?.[a.key]);
  const widths = size.rows.flatMap((count) => Array.from({ length: count }, () => (w - gap * (count - 1)) / count - 0.01));
  return (
    <View style={{ width: w, height: h, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {list.map((a, i) => (
        <Figure key={a.key} attr={a} value={card.stats?.[a.key]} w={widths[i]} size={size} radius={radius} card={card} order={i} onPick={open(a) ? onPick : null} state={picked === a.key ? 'picked' : picked && !again ? 'other' : null} />
      ))}
    </View>
  );
}

/* ---------- the cards */

const spoken = (card, attributes) => [
  card.name, roleName(card.subtitle), isIpl(card) ? teamName(card.art?.team) : card.art?.country, cupsOf(card) && tr('cricket.card.cup.label', { years: cupsOf(card) }),
  ...printed(card, attributes).map((a) => `${statName(a)} ${statText(a, card.stats?.[a.key])}`),
].filter(Boolean).join(', ');

/** The body of a card: a coloured one with thin stripes for the IPL, white paper with a coloured frame for ODIs. */
function Stock({ card, width, height, round, edge, style, children, ...rest }) {
  const ipl = isIpl(card);
  const side = sideOf(card);
  return (
    <View style={[s.shadow, { width, height, borderRadius: round, backgroundColor: ipl ? side.deep : PAPER }, style]} {...rest}>
      <View style={{ flex: 1, borderRadius: round, overflow: 'hidden', borderWidth: edge * 0.55, borderColor: ipl ? side.trim : '#ffffff', padding: edge * 0.45 }}>
        {ipl && <LinearGradient colors={[side.main, side.deep]} start={{ x: 0, y: 0 }} end={{ x: 0.75, y: 1 }} style={StyleSheet.absoluteFill} />}
        {ipl && [0.2, 0.62].map((x) => <View key={x} style={{ position: 'absolute', left: width * x, top: -height * 0.2, width: width * 0.07, height: height * 1.5, backgroundColor: side.trim, opacity: 0.13, transform: [{ rotate: '24deg' }] }} />)}
        {children}
      </View>
    </View>
  );
}

/** The photo with its bar, in one frame. */
function Portrait({ card, w, h, bar, round, line, uri }) {
  const ipl = isIpl(card);
  const side = sideOf(card);
  const inner = { w: w - line * 2, h: h - line * 2 - bar };
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', borderRadius: round, borderWidth: line, borderColor: ipl ? side.trim : side.main, backgroundColor: '#1a2b3f' }}>
      {bar > 0 && <Bar card={card} w={inner.w} h={bar} />}
      <View style={{ flex: 1, overflow: 'hidden' }}><Photo card={card} uri={uri} room={inner} /></View>
    </View>
  );
}

/**
 * The upright card. onPick(key): makes the figures tappable, `can` limits which ones; picked: the one that has been called.
 * With room for the photo across the whole card it lies over the name. Without, as on your turn, they are side by side.
 */
export function TrumpCard({ card, attributes, width, height = width * RATIO, onPick, can, picked, uri, style }) {
  const u = width / 100;
  const ipl = isIpl(card);
  const count = printed(card, attributes);
  const tail = count.filter((a) => LAST_ROW.includes(a.key)).length;
  const rows = Math.ceil((count.length - tail) / 2) + (tail ? 1 : 0);
  const gap = (onPick ? 1.5 : 1.1) * u;
  const rowH = Math.max(8.6 * u, onPick ? Math.min(42, (height * 0.6) / rows) : 0);
  const w = width - 6 * u;
  const figures = rows * rowH + (rows - 1) * gap;
  const head = height - 6 * u - figures - 1.8 * u; // what is left over the figures
  const [bar, name, about] = [9.6 * u, 12 * u, 6.9 * u];
  const photo = head - name - about - 0.9 * u;
  const across = w / (photo - bar) < 1.95;
  const line = (ipl ? 0.6 : 1) * u;
  const [pw, side] = [Math.min(w * 0.56, head * SHAPE), 1.6 * u];
  return (
    <Stock card={card} width={width} height={height} round={5.5 * u} edge={3 * u} style={style} accessible={!onPick} accessibilityLabel={spoken(card, attributes)}>
      {across ? (
        <View style={{ height: head, alignItems: 'center' }}>
          <Portrait card={card} w={w} h={photo} bar={bar} round={3 * u} line={line} uri={uri} />
          <View style={{ height: 0.9 * u }} />
          <NameStrip card={card} w={90 * u} h={name} />
          <About card={card} w={88 * u} h={about} />
        </View>
      ) : (
        <View style={{ height: head }}>
          <Portrait card={card} w={w} h={bar} bar={bar - line * 2} round={2.2 * u} line={line} uri={uri} />
          <View style={{ flex: 1, flexDirection: 'row', gap: side, marginTop: side }}>
            <Portrait card={card} w={pw} h={head - bar - side} bar={0} round={3 * u} line={line} uri={uri} />
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <NameStrip card={card} w={w - pw - side} h={Math.min(19 * u, head * 0.34)} />
              <About card={card} w={w - pw - side} h={7 * u} />
            </View>
          </View>
        </View>
      )}
      <View style={{ height: 1.8 * u }} />
      <Figures card={card} attributes={attributes} w={w} h={figures} gap={gap} radius={ipl ? 2 * u : 1 * u} onPick={onPick} can={can} picked={picked} pairs />
    </Stock>
  );
}

/** The card for a sideways phone, split in two: the player on the left, the figures on the right. `again`: after one figure, another can be tapped. */
export function SplitCard({ card, attributes, width, height, onPick, can, picked, again }) {
  const ipl = isIpl(card);
  const edge = Math.max(4, Math.min(8, height * 0.03));
  const inner = { w: width - edge * 2, h: height - edge * 2 };
  const low = width > height * 3; // your card while others play: a low strip
  const left = Math.min(inner.w * (low ? 0.25 : 0.34), inner.h * (low ? 1.3 : 0.98));
  const bar = low ? 0 : Math.max(16, Math.min(30, inner.h * 0.112));
  const name = low ? Math.max(19, inner.h * 0.27) : Math.max(24, Math.min(52, inner.h * 0.18));
  const about = low ? 0 : Math.max(15, Math.min(24, inner.h * 0.088));
  const gap = low ? 3 : 5;
  return (
    <Stock card={card} width={width} height={height} round={14} edge={edge} accessible={!onPick} accessibilityLabel={spoken(card, attributes)}>
      <View style={{ flex: 1, flexDirection: 'row', gap: gap + 1 }}>
        <View style={{ width: left, alignItems: 'center' }}>
          <Portrait card={card} w={left} h={inner.h - name - about - 2} bar={bar} round={8} line={1.4} />
          <View style={{ height: 2 }} />
          <NameStrip card={card} w={left} h={name} short={low} />
          {!low && <About card={card} w={left} h={about} />}
        </View>
        <Figures card={card} attributes={attributes} w={inner.w - left - gap - 1} h={inner.h} gap={gap} radius={ipl ? 7 : 4} onPick={onPick} can={can} picked={picked} again={again} low={low} />
      </View>
    </Stock>
  );
}

/**
 * A small card: whose side, the picture and the name, and the called figure in large print when there is one. `hide`: not yet.
 * Next to others at the table it can be as small as a stamp: then the side is left out, and the name is the last name.
 */
export function MiniCard({ card, attr, hide, width, height = width * RATIO, tone, style }) {
  const u = width / 100;
  const ipl = isIpl(card);
  const side = sideOf(card);
  const win = tone === 'win';
  const value = attr ? card.stats?.[attr.key] : null;
  const said = attr ? statParts(attr, value)[0] : '';
  const stamp = width < 74;
  const [bar, name, figure] = [stamp ? 0 : 16 * u, (stamp ? 28 : attr ? 20 : 23) * u, attr ? (stamp ? 40 : 33) * u : 0];
  const line = ipl ? 0 : 1.4 * u;
  const inner = { w: 94 * u - line * 2, h: height - 6 * u - line * 2 };
  return (
    <View style={[s.shadow, { width, height, borderRadius: 7 * u, padding: 3 * u, backgroundColor: win ? GROUND.c.gold : ipl ? side.trim : '#ffffff' }, style]} accessible accessibilityLabel={attr && !hide ? `${card.name}, ${statName(attr)} ${statText(attr, value)}` : card.name}>
      <View style={{ flex: 1, overflow: 'hidden', borderRadius: 4.6 * u, backgroundColor: side.deep, borderWidth: line, borderColor: side.main }}>
        {bar > 0 && (
          <View style={{ height: bar, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 * u }}>
            {!ipl && FLAGS[card.art?.country] && <Mark card={card} h={bar * 0.58} />}
            <Text style={{ fontFamily: F.num, fontSize: fitted(ipl ? card.art?.team ?? 'IPL' : sideName(card), F.num, inner.w - (ipl ? 6 * u : 20 * u), bar * 0.84), lineHeight: bar * 0.96, color: ipl ? side.trim : '#ffffff' }} numberOfLines={1}>{ipl ? card.art?.team ?? 'IPL' : sideName(card)}</Text>
          </View>
        )}
        <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#1a2b3f' }}><Photo card={card} small room={{ w: inner.w, h: inner.h - bar - name - figure }} /></View>
        <View style={{ height: name, alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER }}><Name card={card} room={inner.w - 3 * u} h={name} short={stamp} least={8.5} /></View>
        {attr && (
          <View style={{ height: figure, alignItems: 'center', justifyContent: 'center', backgroundColor: win ? GROUND.c.gold : side.deep }}>
            <Text style={{ fontFamily: F.card, fontSize: fitted(said, F.card, inner.w - 6 * u, figure * 0.82), lineHeight: figure * 0.96, color: win ? GROUND.c.goldInk : blank(value) ? 'rgba(255,255,255,0.82)' : FIGURE, opacity: hide ? 0 : 1 }} numberOfLines={1}>{said}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const BACK = require('../../../assets/cricket-back.jpg');
const WIDE_BACK = require('../../../assets/cricket-back-wide.jpg');

/** The back of a card. It's a picture, so a whole deck can fly across the table without slowing the phone. */
export const CardBack = memo(function CardBack({ width, height = width * RATIO, flat, style }) {
  const wide = width > height;
  const u = (wide ? height : width) / 100;
  return (
    <View style={[flat ? s.flat : s.shadow, { width, height, borderRadius: wide ? 14 : 6.5 * u, padding: 1.5 * u, backgroundColor: '#a9d6ff' }, style]}>
      <Image source={wide ? WIDE_BACK : BACK} style={{ flex: 1, width: '100%', height: '100%', borderRadius: wide ? 12 : 5.2 * u }} resizeMode="cover" fadeDuration={0} />
    </View>
  );
});

const s = StyleSheet.create({
  shadow: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 11, shadowOffset: { width: 0, height: 7 }, elevation: 9 },
  flat: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.4)' },
  figure: { overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  over: { alignItems: 'center', justifyContent: 'center' },
});
