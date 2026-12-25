/**
 * A round of Raja Rani in small, for the rules: five players, their cards, and what happens to them. There is one scene
 * for every step of the rules (HowTo.js). In the second one a card can be tapped, and the scene that follows shows
 * whether it was the right one.
 *
 * scene   which one, 0 to 4;  accused: whose card was tapped, in the scene with the wrong guess
 * onEnd   the scene has been played;  onPick(seat, right)  a card was tapped in the second scene
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDown, Check, Crown, X } from 'lucide-react-native';
import RoleCard, { RoleChip, cardSize } from '../../components/RoleCard';
import { defaultConfig } from '../../game/config';
import Fit from '../../lib/Fit';
import Text from '../../lib/Text';
import { money } from '../../lib/format';
import { reducedMotion, useDrift } from '../../lib/motion';
import { paletteOf, roleName } from '../../lib/roles';
import { C, F } from '../../lib/theme';
import { tr } from '../../platform/language';

const ROLES = defaultConfig().roles;
const [RAJA, RANI, MANDRI, POLICE, THIEF] = [0, 1, 2, 3, 4];
/** Where each role sits. Seat 0 is yours, at the bottom; the others go from the left, over the top, to the right. */
const DEALT = [0, 2, 1, 3, 4];
/** The seat a wrong guess goes to when nobody taps. */
export const WRONG = 3;
const H = 238;
const CARD = cardSize('xs');
const WHO = [() => tr('common.you'), () => tr('common.example.1'), () => tr('common.example.2'), () => tr('common.example.4'), () => tr('common.example.3')];

const seatsOf = (w) => { const x = CARD.w / 2 + 24; return [{ x: w / 2, y: 158 }, { x, y: 158 }, { x, y: 45 }, { x: w - x, y: 45 }, { x: w - x, y: 158 }]; };

/** What is on the table, and what changes when: [milliseconds, what is different from then on]. */
const SCENES = [
  () => ({ start: { dealt: 0, up: [], hunter: null }, beats: [[250, { dealt: 5 }], [1750, { up: [RAJA], hunter: 0 }], [2150, { say: 'raja' }]], ms: 4200 }),
  () => ({ start: { up: [RAJA], hunter: 0, hunt: RANI, say: 'who', open: true }, beats: [], ms: 3600 }),
  () => ({
    start: { up: [RAJA], hunter: 0, hunt: RANI },
    beats: [[RAJA, RANI], [RANI, MANDRI], [MANDRI, POLICE], [POLICE, THIEF]].flatMap(([from, to], i) => {
      const t = 250 + i * 1250;
      return [[t, { arrow: { from: DEALT[from], to: DEALT[to] }, say: null, good: false, hunt: to, hunter: DEALT[from] }], [t + 520, { good: true, up: ROLES.map((_, r) => r).filter((r) => r <= to), say: 'right' }]];
    }).concat([[5350, { arrow: null, good: false, hunt: null, hunter: null, say: 'caught' }]]),
    ms: 7200,
  }),
  (seat) => {
    const role = DEALT.indexOf(seat);
    const seats = DEALT.map((s, r) => (r === RAJA ? seat : r === role ? 0 : s));
    return {
      start: { up: [RAJA], hunter: 0, hunt: RANI },
      beats: [[250, { arrow: { from: 0, to: seat } }], [770, { bad: true, say: 'wrong' }], [1700, { arrow: null, bad: false, seats, say: 'swap', hunter: null, hunt: null }], [2600, { up: [RAJA, role], hunter: seat }], [3500, { say: 'next', hunt: RANI }]],
      ms: 5600,
    };
  },
  () => ({ start: { up: [0, 1, 2, 3, 4], paid: 0 }, beats: [[500, { paid: 1 }], [900, { paid: 2 }], [1300, { paid: 3 }], [1700, { paid: 4 }], [2100, { paid: 5 }], [2700, { best: 0, say: 'rich' }]], ms: 5000 }),
];
const settled = ({ start, beats }) => beats.reduce((all, [, change]) => ({ ...all, ...change }), start);

export default function Court({ scene, accused = WRONG, onEnd, onPick, width }) {
  const [now, setNow] = useState(() => { const s = SCENES[scene](accused); return reducedMotion() ? settled(s) : s.start; });
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const { beats, ms } = SCENES[scene](accused);
    const timers = beats.map(([t, change]) => setTimeout(() => setNow((was) => ({ ...was, ...change })), t));
    timers.push(setTimeout(() => end.current?.(), ms));
    return () => timers.forEach(clearTimeout);
  }, [scene, accused]);

  const seats = seatsOf(width);
  const { dealt = 5, up, hunter, hunt, say, open, arrow, good, bad, seats: moved = DEALT, paid, best } = now;
  return (
    <View style={[s.court, { width, height: H }]} accessible={!open} accessibilityLabel={open ? undefined : tr(`raja.how.${scene + 1}`)}>
      <Image source={require('../../../assets/palace.png')} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />
      <LinearGradient colors={['rgba(24,8,56,0.72)', 'rgba(24,8,56,0.5)', 'rgba(14,4,34,0.86)']} style={StyleSheet.absoluteFill} />
      <Middle say={say} hunt={hunt} hunter={hunter} good={good} bad={bad} width={width} next={WHO[accused]()} />
      {arrow && <Arrow key={`${arrow.from}${arrow.to}`} a={seats[arrow.from]} b={seats[arrow.to]} middle={width / 2} tone={bad ? C.bad : good ? C.good : C.gold2} />}
      {seats.map((at, i) => <Name key={i} at={at} who={WHO[i]()} role={up.map((r) => (moved[r] === i ? ROLES[r] : null)).find(Boolean)} hidden={dealt === 0} paid={paid !== undefined && paid > 4 - moved.indexOf(i)} pays={paid !== undefined} />)}
      {ROLES.map((role, r) => (
        <Card
          key={role.id} role={role} rank={r + 1} order={moved[r]} at={dealt ? seats[moved[r]] : { x: width / 2, y: 70 }} up={up.includes(r)} flat={!dealt}
          hunter={hunter === moved[r]} best={best === r} shake={bad && arrow?.to === moved[r]}
          onPress={open && moved[r] !== 0 ? () => onPick?.(moved[r], r === RANI) : undefined} label={tr('raja.board.accuse', { name: WHO[moved[r]]() })}
        />
      ))}
    </View>
  );
}

/** One card. It travels to wherever its player sits. */
function Card({ role, rank, order, at, up, flat, hunter, best, shake, onPress, label }) {
  const [place] = useState(() => new Animated.ValueXY(at));
  const [lift] = useState(() => new Animated.Value(best ? 1 : 0));
  const [nudge] = useState(() => new Animated.Value(0));
  const glow = useDrift(620);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    Animated.timing(place, { toValue: { x: at.x, y: at.y }, duration: reducedMotion() ? 0 : 640, delay: up || flat ? 0 : order * 170, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, [at.x, at.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { Animated.spring(lift, { toValue: best ? 1 : 0, friction: 5, tension: 60, useNativeDriver: true }).start(); }, [best, lift]);
  useEffect(() => {
    if (!shake) return;
    nudge.setValue(0);
    Animated.sequence([1, -1, 1, -1, 0].map((v) => Animated.timing(nudge, { toValue: v, duration: 65, useNativeDriver: true }))).start();
  }, [shake, nudge]);
  const lit = hunter || best || onPress;
  return (
    <Animated.View style={[s.card, { zIndex: hunter || best ? 3 : 2, transform: [{ translateX: Animated.add(place.x, nudge.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] })) }, { translateY: Animated.add(place.y, lift.interpolate({ inputRange: [0, 1], outputRange: [0, -5] })) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }] }]}>
      <Pressable onPress={onPress} disabled={!onPress} hitSlop={12} accessible={!!onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => pressed && { opacity: 0.8 }}>
        {lit && <Animated.View style={[s.glow, { borderColor: onPress ? 'rgba(246,212,136,0.85)' : C.gold2, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.95] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }]} />}
        <RoleCard role={role} rank={rank} size="xs" faceDown={!up} />
        {(hunter || best) && <View style={s.crown}><Crown size={11} color={C.goldInk} strokeWidth={2.6} /></View>}
      </Pressable>
    </Animated.View>
  );
}

/** Whose card it is, and below that what it is once everybody can see it, or what it pays. */
function Name({ at, who, role, hidden, pays, paid }) {
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => { if (paid) Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start(); }, [paid, pop]);
  return (
    <View style={[s.name, { left: at.x - 46, top: at.y + CARD.h / 2 + 6, opacity: hidden ? 0 : 1 }]} pointerEvents="none">
      <Fit style={s.who} min={0.7}>{who}</Fit>
      {pays ? <Animated.View style={[s.pay, { opacity: pop, transform: [{ scale: pop }] }]}><Text style={s.money}>{money(role?.amount ?? 0)}</Text></Animated.View>
        : role && <Fit style={[s.role, { color: paletteOf(role).soft }]} min={0.7}>{roleName(role)}</Fit>}
    </View>
  );
}

/** Who looks for whom, and how it went: the same words as on the medallion of the real table. */
function Middle({ say, hunt, hunter, good, bad, width, next }) {
  const room = width - (CARD.w + 48) * 2 - 6;
  const seeker = hunter === null || hunter === undefined ? null : hunt === RANI ? ROLES[RAJA] : ROLES[hunt - 1];
  const words = {
    raja: tr('raja.show.raja'), who: tr('raja.show.who'), right: tr('raja.out.correct'), caught: tr('raja.out.caught'), wrong: tr('raja.out.wrong'),
    swap: tr('raja.show.swap'), next: tr('raja.board.hunting', { name: next }), rich: tr('raja.show.rich'),
  }[say];
  return (
    <View style={[s.middle, { left: (width - room) / 2, width: room }]} pointerEvents="none">
      {hunt !== null && hunt !== undefined && seeker && (
        <View style={s.hunt}>
          <RoleChip role={seeker} small />
          <ArrowDown size={13} color={C.gold2} strokeWidth={2.6} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <RoleChip role={ROLES[hunt]} small />
            {good ? <Check size={17} color={C.good} strokeWidth={3.4} /> : bad ? <X size={17} color={C.bad} strokeWidth={3.4} /> : <Text style={[s.ask, { color: paletteOf(ROLES[hunt]).main }]}>?</Text>}
          </View>
        </View>
      )}
      {!!words && <Text style={[s.words, good && { color: C.good }, bad && { color: C.bad }]} accessibilityLiveRegion="polite">{words}</Text>}
    </View>
  );
}

/** From the hunter's card to the one that was tapped. It draws itself, bowed around names and words. */
function Arrow({ a, b, middle, tone }) {
  const [draw] = useState(() => new Animated.Value(0));
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const id = draw.addListener(({ value }) => setDrawn(value));
    Animated.timing(draw, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => draw.removeListener(id);
  }, [draw]);
  const { d, head } = shape(a, b, middle);
  const LONG = 420;
  return (
    <Svg style={[StyleSheet.absoluteFill, { zIndex: 4 }]} width="100%" height={H} pointerEvents="none">
      <Path d={d.path} stroke={tone} strokeWidth={4.5} strokeLinecap="round" fill="none" strokeDasharray={`${d.length} ${LONG}`} strokeDashoffset={d.length * (1 - drawn)} />
      {drawn > 0.93 && <Polygon points={head} fill={tone} />}
    </Svg>
  );
}
function shape(a, b, middle) {
  const side = a.x < middle ? 1 : -1;
  const down = Math.abs(a.x - b.x) < 10; // both on the same side of the table: along the inside of their cards
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
  const p = down ? { x: a.x + side * (CARD.w / 2 + 5), y: a.y + 8 } : { x: a.x + ux * 43, y: a.y + uy * 43 };
  const e = down ? { x: b.x + side * (CARD.w / 2 + 7), y: b.y - 6 } : { x: b.x - ux * 43, y: b.y - uy * 43 };
  const q = down ? { x: a.x + side * (CARD.w / 2 + 42), y: (a.y + b.y) / 2 } : { x: (p.x + e.x) / 2, y: (p.y + e.y) / 2 + 24 };
  let length = 0;
  for (let i = 1, was = p; i <= 20; i++) {
    const t = i / 20;
    const at = { x: (1 - t) ** 2 * p.x + 2 * (1 - t) * t * q.x + t * t * e.x, y: (1 - t) ** 2 * p.y + 2 * (1 - t) * t * q.y + t * t * e.y };
    length += Math.hypot(at.x - was.x, at.y - was.y);
    was = at;
  }
  const turn = Math.atan2(e.y - q.y, e.x - q.x);
  const tip = (angle, r) => `${e.x + Math.cos(turn + angle) * r},${e.y + Math.sin(turn + angle) * r}`;
  return { d: { path: `M ${p.x} ${p.y} Q ${q.x} ${q.y} ${e.x} ${e.y}`, length }, head: [tip(0, 8), tip(2.55, 9), tip(-2.55, 9)].join(' ') };
}

const s = StyleSheet.create({
  court: { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(233,185,73,0.45)', overflow: 'hidden', backgroundColor: '#1c0a40' },
  card: { position: 'absolute', left: -CARD.w / 2, top: -CARD.h / 2, width: CARD.w, height: CARD.h },
  glow: { position: 'absolute', left: -3, top: -3, right: -3, bottom: -3, borderRadius: 8, borderWidth: 2.5 },
  crown: { position: 'absolute', right: -9, top: -9, width: 21, height: 21, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.gold2, borderWidth: 1.5, borderColor: '#fff4cf' },
  name: { position: 'absolute', width: 92, alignItems: 'center' },
  who: { fontFamily: F.uiBold, fontSize: 12.5, lineHeight: 17, color: C.text, textAlign: 'center' },
  role: { fontFamily: F.uiX, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  pay: { paddingHorizontal: 8, borderRadius: 9, backgroundColor: C.gold2 },
  money: { fontFamily: F.num, fontSize: 13, lineHeight: 18, color: C.goldInk },
  middle: { position: 'absolute', top: 8, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 5 },
  hunt: { alignItems: 'center', gap: 1 },
  ask: { fontFamily: F.display, fontSize: 20, lineHeight: 24 },
  words: { fontFamily: F.uiX, fontSize: 14, lineHeight: 18, color: C.gold2, textAlign: 'center' },
});
