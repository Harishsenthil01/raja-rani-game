import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGrad, Path, Polygon, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDown, Check, Crown, Eye, EyeOff, Hourglass, Shuffle, WifiOff, X } from 'lucide-react-native';
import Text from '../../lib/Text';
import RoleCard, { RoleChip, cardSize } from '../RoleCard';
import { Btn, TimerRing } from '../ui';
import { MissingPill } from '../../platform/missing/Missing';
import { MicButton, TalkBadge } from '../Voice';
import { Robot } from '../../platform/computer/Robot';
import { tr } from '../../platform/language';
import { ARROW_MS, MOVE_MS } from '../../games/raja-rani/moves';
import Fit from '../../lib/Fit';
import { paletteOf, roleName } from '../../lib/roles';
import { hueFor, money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { bump, card, fail, success } from '../../lib/haptics';

export const MOVE_KINDS = new Set(['correct', 'forced', 'wrong', 'giveup', 'timeout']);
/** Nobody pointed at anybody: the clock ran out, or after too many wrong guesses the role shows itself. */
const NO_ARROW = new Set(['late', 'giveup']);
export const keyOf = (e) => `${e.at}-${e.kind}-${e.seekerId}-${e.accusedId}`;

/** Others sit from middle-left, over the top, to middle-right — clockwise from you at the bottom. */
function seatAngles(n) {
  if (n === 1) return [270];
  if (n === 2) return [205, 335];
  return Array.from({ length: n }, (_, i) => 165 + (i * 210) / (n - 1));
}

/** A crowd round a phone turned sideways: up the left side, along the top and down the right side. */
function seatRows(n, w, h, S) {
  const side = n >= 8 ? 3 : 2;
  const top = n - side * 2;
  const high = S.seatH / 2 + 2;
  const low = h - (side === 3 ? 66 : 100) - S.seatH / 2; // above the message box, which is kept short in a large company (Game.js)
  const x = S.seatW / 2 + 6;
  if (n === 5) { // one on top and two on each side, the upper ones a little further in
    const y = Math.min(high + S.seatH + 28, low);
    const upper = clamp(y - S.seatH - 2, high, high + 14);
    return [{ x, y }, { x: x + 36, y: upper }, { x: w / 2, y: high }, { x: w - x - 36, y: upper }, { x: w - x, y }];
  }
  const first = clamp(low - S.seatH - 2, high, high + 44);
  const ys = side === 3
    ? [0, 1, 2].map((i) => high + i * Math.min(S.seatH + 6, (low - high) / 2))
    : [first, Math.min(first + S.seatH + 20, low)];
  const reach = w / 2 - S.seatW * 1.5 - 8; // as far as the top row may go without touching the sides
  const xs = top === 1 ? [0] : top === 2 ? [-1, 1].map((k) => k * Math.min(170, reach)) : [-1, 0, 1].map((k) => k * Math.min(205, reach));
  return [...[...ys].reverse().map((y) => ({ x, y })), ...xs.map((dx) => ({ x: w / 2 + dx, y: high })), ...ys.map((y) => ({ x: w - x, y }))];
}

/** How wide the name under a seat may be before it runs into another seat, the medallion or the edge of the screen. */
function nameRoom(seat, seats, S, center, reach, w) {
  const y = seat.y + S.seatH / 2 - 10; // the line it stands on
  let half = Math.min(seat.x, w - seat.x) - 2;
  for (const t of seats) {
    if (t === seat) continue;
    if (Math.abs(t.y - seat.y) < 18) half = Math.min(half, Math.abs(t.x - seat.x) / 2 - 3); // two names side by side
    else if (Math.abs(t.y - 8 - y) < S.seatH / 2 - 6) half = Math.min(half, Math.abs(t.x - seat.x) - S.face * 0.86 - 9); // a picture and a card beside it
  }
  const dy = Math.abs(center.y - y);
  if (dy < reach) half = Math.min(half, Math.abs(center.x - seat.x) - Math.sqrt(reach ** 2 - dy ** 2) - 3);
  return Math.max(S.face + 14, Math.min(150, half * 2));
}

/** The room for a name to the right of a card that lies straight above or below the medallion. */
const besideRoom = (seat, seats, S) => Math.min(120, ...seats.filter((t) => t.x > seat.x && Math.abs(t.y - seat.y) < S.seatH * 0.6).map((t) => t.x - seat.x - S.face - 62));

/** A curved arrow between two points, bowed outward so it goes around the centre panel. */
function arc(a, b, c, inset) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const s = { x: a.x + (dx / len) * inset, y: a.y + (dy / len) * inset };
  const e = { x: b.x - (dx / len) * inset, y: b.y - (dy / len) * inset };
  const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  let ox = mid.x - c.x;
  let oy = mid.y - c.y;
  let ol = Math.hypot(ox, oy);
  if (ol < 30) {
    ox = -dy / len; // straight across the middle: bow to one side
    oy = dx / len;
    ol = 1;
  }
  const bow = Math.min(len * 0.32, 110);
  const q = { x: mid.x + (ox / ol) * bow, y: mid.y + (oy / ol) * bow };
  let length = 0;
  let prev = s;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const p = { x: (1 - t) ** 2 * s.x + 2 * (1 - t) * t * q.x + t * t * e.x, y: (1 - t) ** 2 * s.y + 2 * (1 - t) * t * q.y + t * t * e.y };
    length += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  const ang = Math.atan2(e.y - q.y, e.x - q.x);
  const h = 11;
  const head = [
    [e.x + Math.cos(ang) * 4, e.y + Math.sin(ang) * 4],
    [e.x - Math.cos(ang - 0.45) * h, e.y - Math.sin(ang - 0.45) * h],
    [e.x - Math.cos(ang + 0.45) * h, e.y - Math.sin(ang + 0.45) * h],
  ].map((p) => p.join(',')).join(' ');
  return { d: `M ${s.x} ${s.y} Q ${q.x} ${q.y} ${e.x} ${e.y}`, length, head };
}

const TONE = { gold: C.gold2, good: C.good, bad: C.bad };

const SIZES = {
  compact: { seatW: 96, seatH: 104, face: 50, card: 'xs', meCard: 'sm', meH: 118 },
  tall: { seatW: 100, seatH: 108, face: 54, card: 'xs', meCard: 'md', meH: 160 },
  wide: { seatW: 168, seatH: 140, face: 76, card: 'sm', meCard: 'md', meH: 170 },
  land: { seatW: 150, seatH: 92, face: 50, card: 'xs', meCard: 'sm', meH: 104 },
  crowd: { seatW: 128, seatH: 80, face: 44, card: 'xxs', meCard: 'sm', meH: 104 },
};
const CROWD = 6; // that many others, and on a phone turned sideways an arc would push the seats into each other
const LOW = 355; // and with one fewer it already does on a screen lower than this
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Two curved arrows chasing each other around the medallion, like a turn-direction ring. */
function ringArrows(size) {
  const c = size / 2;
  const r = c - 6;
  const pt = (deg) => [c + r * Math.cos((deg * Math.PI) / 180), c + r * Math.sin((deg * Math.PI) / 180)];
  return [200, 20].map((a0) => {
    const a1 = a0 + 120;
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(a1);
    const t = ((a1 + 90) * Math.PI) / 180; // tangent at the end, in the direction of travel
    const hx = Math.cos(t);
    const hy = Math.sin(t);
    const nx = Math.cos((a1 * Math.PI) / 180);
    const ny = Math.sin((a1 * Math.PI) / 180);
    const head = [
      [x1 + hx * 9, y1 + hy * 9],
      [x1 + nx * 6, y1 + ny * 6],
      [x1 - nx * 6, y1 - ny * 6],
    ].map((p) => p.join(',')).join(' ');
    return { d: `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`, head };
  });
}

export default function Board({ room, onPick, aimId, serverNow, hideMine, onToggleHide, onAnimating, onPlayed, onItsMe, corner, local = false }) {
  const r = room.round;
  const deck = r.deck;
  const byId = useMemo(() => new Map(room.players.map((p) => [p.userId, p])), [room.players]);
  const done = r.phase === 'done';
  // Pass & Play (local): one shared phone, so whoever's turn it is plays; nobody's hidden card is shown.
  const unknown = local && r.secret; // the turn is with somebody who hasn't said yet that it's them
  const amSeeker = !done && r.phase === 'seeking' && (local ? !unknown : r.seekerId === room.me);
  const [size, setSize] = useState(null);
  const [anim, setAnim] = useState(null);
  const queue = useRef([]);
  const playing = useRef(false);
  const seen = useRef(null);
  const timers = useRef([]);
  const draw = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const needle = useRef(new Animated.Value(0)).current;
  const needleAt = useRef(null);
  const [drawn, setDrawn] = useState(0); // arrow progress, mirrored into state so it works on every platform
  useEffect(() => {
    const id = draw.addListener(({ value }) => setDrawn(value));
    return () => draw.removeListener(id);
  }, [draw]);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
      Animated.timing(pulse, { toValue: 0, duration: 750, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  useEffect(() => { if (amSeeker) bump(); }, [amSeeker]);
  // The direction ring keeps turning; faster while it's your turn.
  useEffect(() => {
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: amSeeker ? 2600 : 7000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, amSeeker]);

  // ---- geometry
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const land = w > h * 1.3 && h < 600; // a phone turned sideways
  const company = r.seats.length - (!local && r.seats.includes(room.me) ? 1 : 0);
  const five = land && !local && company === 5 && h < LOW;
  const crowded = land && (company >= (local ? 9 : CROWD) || (five && h < 300));
  const S = crowded ? SIZES.crowd : land ? SIZES.land : w >= 600 ? SIZES.wide : h >= 600 ? SIZES.tall : SIZES.compact;
  const meCard = cardSize(S.meCard);
  const meH = local ? 0 : Math.max(S.meH, meCard.h + 12);
  // An odd number of opponents puts one straight above the medallion: move it down to clear their card.
  const topSeat = land && !local && company % 2 === 1;
  const center = local
    ? { x: w / 2, y: h / 2 }
    : land
      ? { x: w / 2, y: Math.max(S.seatH / 2 + 50, (h - meH) * 0.56) + (topSeat ? 14 : 0) }
      : { x: w / 2, y: Math.max(S.seatH, (h - meH) * 0.56) };
  const rx = Math.max(60, w / 2 - S.seatW / 2 - (land ? 6 : 2));
  const ry = Math.max(60, (local ? h / 2 : center.y) - S.seatH / 2 - 2);
  // the round medallion in the middle, and the turning ring around it
  const D = local ? clamp(Math.min(h * (land ? 0.48 : 0.5), w - 2 * S.seatW - 10), 130, 196) : land ? clamp((h - meH) * 0.64, 118, 190) : clamp(Math.min(w - 2 * S.seatW - 10, (h - meH) * 0.5), 140, 210);
  const R = D + 28;
  const small = D < 152; // small phones: only what matters now fits in the medallion
  const iAmSeated = !local && r.seats.includes(room.me);
  const startAt = Math.max(0, r.seats.indexOf(room.me));
  const ordered = [...r.seats.slice(startAt), ...r.seats.slice(0, startAt)];
  const others = iAmSeated ? ordered.slice(1) : ordered;
  const angles = local ? others.map((_, i) => 90 + (i * 360) / others.length) : seatAngles(others.length);
  const rows = (crowded || five) && !local ? seatRows(others.length, w, h, S) : null;
  const layout = others.map((uid, i) => {
    if (rows) return { uid, ...rows[i] };
    const a = (angles[i] * Math.PI) / 180;
    const below = local && land && Math.abs(Math.cos(a)) < 0.01 && Math.sin(a) > 0 ? 16 : 0; // its name is beside the card, so it can sit lower
    return { uid, x: center.x + rx * Math.cos(a), y: center.y + ry * Math.sin(a) + below };
  });
  if (iAmSeated) layout.unshift({ uid: room.me, x: center.x, y: h - meH / 2, me: true });
  const pos = new Map(layout.map((s) => [s.uid, s]));
  const point = useCallback((uid) => pos.get(uid) ?? center, [pos, center]);

  // ---- move animations: play each new move in order, one at a time
  const playNext = useCallback(() => {
    const ev = queue.current.shift();
    if (!ev) {
      playing.current = false;
      setAnim(null);
      return;
    }
    playing.current = true;
    if (NO_ARROW.has(ev.kind)) {
      setAnim({ ev, stage: 'result' });
      onPlayed?.([keyOf(ev)]);
      if (ev.kind === 'late' && ev.seekerId === room.me) fail();
      if (ev.kind === 'giveup' && ev.accusedId === room.me) success();
      timers.current.push(setTimeout(playNext, MOVE_MS[ev.kind]));
      return;
    }
    setAnim({ ev, stage: 'arrow' });
    draw.setValue(0);
    fly.setValue(0);
    Animated.timing(draw, { toValue: 1, duration: ARROW_MS, useNativeDriver: false, easing: Easing.out(Easing.cubic) }).start();
    timers.current.push(setTimeout(() => {
      setAnim((a) => (a && a.ev === ev ? { ...a, stage: 'result' } : a));
      onPlayed?.([keyOf(ev)]); // the message strip may now tell everyone how it went
      const involved = ev.seekerId === room.me || ev.accusedId === room.me;
      if (ev.kind === 'wrong') {
        if (involved) fail();
        shake.setValue(0);
        Animated.sequence([0, 1, -1, 1, -1, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 60, useNativeDriver: true }))).start();
        if (ev.rule === 'swap') card();
        if (ev.rule === 'swap') Animated.timing(fly, { toValue: 1, duration: 760, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }).start();
      } else if (involved) success();
    }, ARROW_MS));
    timers.current.push(setTimeout(playNext, MOVE_MS[ev.kind] ?? 1600));
  }, [draw, fly, shake, room.me, onPlayed]);

  // Before the new state is painted: the arrow comes first, and only then what it has led to.
  useLayoutEffect(() => {
    if (!seen.current || seen.current.round !== r.number) {
      seen.current = { round: r.number, keys: new Set(r.log.map(keyOf)) }; // never replay history on load
      onPlayed?.(r.log.map(keyOf));
      return;
    }
    const fresh = r.log.filter((e) => !seen.current.keys.has(keyOf(e)));
    fresh.forEach((e) => seen.current.keys.add(keyOf(e)));
    const moves = fresh.filter((e) => (MOVE_KINDS.has(e.kind) && e.accusedId != null) || e.kind === 'late');
    const rest = fresh.filter((e) => !moves.includes(e));
    if (rest.length) onPlayed?.(rest.map(keyOf));
    if (!moves.length) return;
    queue.current.push(...moves);
    // Far behind (skipped ahead, or back from another app): only the latest move is still worth an arrow.
    if (queue.current.length > 2) onPlayed?.(queue.current.splice(0, queue.current.length - 1).map(keyOf));
    if (!playing.current) playNext();
  }, [r.log, r.number, playNext, onPlayed]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { onAnimating?.(!!anim); }, [anim, onAnimating]);

  const ev = anim?.ev;
  const isSwap = ev?.kind === 'wrong' && ev.rule === 'swap';
  const hideCard = (uid) => isSwap && anim.stage === 'result' && (uid === ev.seekerId || uid === ev.accusedId);
  // Until the arrow lands, keep the old look: accused face down, swapped cards hidden from view.
  const holdDown = (uid) => ev && anim.stage === 'arrow' && (uid === ev.accusedId || (isSwap && uid === ev.seekerId));
  const shuffling = ev?.kind === 'wrong' && ev.rule === 'reshuffle' && anim.stage === 'result';
  const evTone = !ev ? 'gold' : ev.kind === 'wrong' || ev.kind === 'late' ? 'bad' : 'good';
  const arrowTone = anim?.stage === 'arrow' ? 'gold' : evTone; // keep the suspense until the arrow lands
  const shownSeeker = anim?.stage === 'arrow' ? ev.seekerId : r.seekerId;

  // The pointer on the medallion swings round to whoever's turn it is (the accused while a move plays).
  const pointAt = anim ? ev.accusedId ?? ev.seekerId : shownSeeker;
  const pointTo = pos.get(pointAt);
  const targetDeg = size && pointTo ? (Math.atan2(pointTo.y - center.y, pointTo.x - center.x) * 180) / Math.PI : null;
  useEffect(() => {
    if (targetDeg === null) return;
    if (needleAt.current === null) {
      needleAt.current = targetDeg;
      needle.setValue(targetDeg);
      return;
    }
    let next = targetDeg;
    while (next - needleAt.current > 180) next -= 360; // take the short way round
    while (next - needleAt.current < -180) next += 360;
    needleAt.current = next;
    Animated.spring(needle, { toValue: next, useNativeDriver: true, friction: 5, tension: 40 }).start();
  }, [targetDeg, needle]);
  const inset = S.face * 0.62;
  const aim = amSeeker && !anim && aimId && pos.has(aimId) ? arc(point(local ? r.seekerId : room.me), point(aimId), center, inset) : null;
  const evArc = anim && size && !NO_ARROW.has(ev.kind) && ev.accusedId != null ? arc(point(ev.seekerId), point(ev.accusedId), center, inset) : null;

  // ---- centre panel
  const seekerRole = deck[done ? deck.length - 1 : r.step];
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const seeker = byId.get(r.seekerId);
  const name = (id) => (id === room.me && !local ? tr('common.you') : byId.get(id)?.username ?? tr('common.someone'));
  const longName = (local || !amSeeker) && seeker?.username.length > 10;
  const gone = seeker?.missing ?? null; // the table waits for them
  const cfg = room.game.config;
  const centreRole = anim ? deck[ev.kind === 'late' ? ev.seekerRole : ev.targetRole] : target ?? seekerRole;
  const tone = anim?.stage === 'result' ? TONE[evTone] : paletteOf(centreRole).main;

  const seekerName = seeker?.username ?? tr('raja.board.seeker');
  const brief = r.secret || (gone && !amSeeker); // more words than usual, so the path above them is left out
  const thinks = room.thinking != null && room.thinking === seeker?.userId; // a computer's turn
  let stage;
  if (anim && anim.stage === 'result') stage = <Outcome ev={ev} deck={deck} name={name} small={small} over={done} />;
  else if (anim) {
    stage = (
      <View style={st.stage}>
        <Fit style={[st.big, name(ev.seekerId).length > 12 && { fontFamily: F.uiX }]} min={0.5}>{name(ev.seekerId)}</Fit>
        <Text style={st.small}>{tr('raja.board.points', { you: ev.seekerId === room.me })}</Text>
        <Fit style={[st.big, name(ev.accusedId).length > 12 && { fontFamily: F.uiX }]} min={0.5}>{name(ev.accusedId)}</Fit>
      </View>
    );
  } else if (done) {
    stage = (
      <View style={st.stage}>
        <Crown size={24} color={C.gold2} />
        <Text style={st.big}>{tr('raja.board.over')}</Text>
        <Text style={st.small}>{tr('raja.board.over.text')}</Text>
      </View>
    );
  } else if (r.phase === 'seeking' && target) {
    stage = (
      <View style={st.stage}>
        <View style={st.hunt}>
          {!small && !brief && <RoleChip role={seekerRole} small />}
          {!small && !brief && <ArrowDown size={14} color={C.gold2} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <RoleChip role={target} small />
            <Text style={[st.q, { color: paletteOf(target).main }]}>?</Text>
          </View>
        </View>
        {unknown ? (
          <>
            <Text style={[st.who, { color: C.gold2 }]} numberOfLines={2}>{tr('raja.board.take', { role: roleName(seekerRole) })}</Text>
            <Btn size="sm" title={tr('raja.board.itsMe', { role: roleName(seekerRole) })} onPress={onItsMe} />
          </>
        ) : r.secret ? (
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Text style={[st.who, amSeeker && { color: C.gold2 }]} numberOfLines={2}>{amSeeker ? (small ? tr('common.yourTurn') : tr('raja.board.yourTurn', { role: roleName(target) })) : tr('raja.board.secret', { role: roleName(seekerRole) })}</Text>
            {!small && <Text style={st.small} numberOfLines={2}>{tr(amSeeker ? 'raja.board.secret.me' : 'raja.board.secret.text')}</Text>}
          </View>
        ) : gone && !amSeeker ? (
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Text style={st.who} numberOfLines={2}>{tr('common.missing.wait', { name: seekerName })}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><WifiOff size={11} color={C.muted} /><Text style={st.small}>{tr(`common.missing.${gone.why}`)}</Text></View>
          </View>
        ) : longName ? ( // it gets a line of its own
          <View style={{ alignItems: 'center', maxWidth: '100%' }}>
            <Fit style={[st.who, amSeeker && { color: C.gold2 }]}>{seeker.username}</Fit>
            {!small && <Text style={[st.who, amSeeker && { color: C.gold2 }]}>{amSeeker ? tr('raja.board.tapThe', { role: roleName(target) }) : thinks ? tr('computer.thinking') : tr('raja.board.isHunting')}</Text>}
          </View>
        ) : <Text style={[st.who, amSeeker && { color: C.gold2 }]} numberOfLines={small ? 1 : 2}>
          {amSeeker
            ? (local ? (small ? seekerName : tr('raja.board.localTurn', { name: seekerName, role: roleName(target) })) : small ? tr('common.yourTurn') : tr('raja.board.yourTurn', { role: roleName(target) }))
            : small ? seekerName : thinks ? tr('computer.thinking.who', { name: seekerName }) : tr('raja.board.hunting', { name: seekerName })}
        </Text>}
        {cfg.turnSeconds > 0 && <TimerRing deadline={r.turnDeadline} total={cfg.turnSeconds} serverNow={serverNow} size={small ? 28 : 34} />}
      </View>
    );
  } else stage = <View style={st.stage}><Text style={st.small}>{tr('raja.board.dealing')}</Text></View>;

  return (
    <View style={{ flex: 1 }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize((o) => (o && Math.abs(o.w - width) < 1 && Math.abs(o.h - height) < 1 ? o : { w: width, h: height })); }}>
      {size && (
        <>
          {/* centre: a round medallion with a turning direction ring and a pointer to whose turn it is */}
          <Animated.View pointerEvents="none" style={[st.ring, { width: R, height: R, left: center.x - R / 2, top: center.y - R / 2, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
            <Svg width={R} height={R}>
              {ringArrows(R).map((a, i) => (
                <React.Fragment key={i}>
                  <Path d={a.d} stroke={amSeeker ? C.gold2 : 'rgba(233,185,73,0.55)'} strokeWidth={amSeeker ? 4 : 3} strokeLinecap="round" fill="none" />
                  <Polygon points={a.head} fill={amSeeker ? C.gold2 : 'rgba(233,185,73,0.75)'} />
                </React.Fragment>
              ))}
            </Svg>
          </Animated.View>
          {targetDeg !== null && (
            <Animated.View pointerEvents="none" style={[st.ring, { width: R + 26, height: R + 26, left: center.x - (R + 26) / 2, top: center.y - (R + 26) / 2, transform: [{ rotate: needle.interpolate({ inputRange: [-720, 720], outputRange: ['-720deg', '720deg'] }) }] }]}>
              <View style={[st.needle, { top: (R + 26) / 2 - 11, borderLeftColor: anim ? TONE[arrowTone] : C.gold2 }]} />
            </Animated.View>
          )}
          <Animated.View
            style={[st.center, { width: D, height: D, borderRadius: D / 2, left: center.x - D / 2, top: center.y - D / 2, borderColor: tone, shadowColor: tone },
              { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, amSeeker && !anim ? 1.04 : 1] }) }] }]}
          >
            <LinearGradient colors={['rgba(70,30,132,0.96)', 'rgba(20,8,44,0.97)']} style={[st.centerFill, { borderRadius: D / 2, paddingHorizontal: D * 0.12 }]}>
              {stage}
            </LinearGradient>
          </Animated.View>

          {/* arrows between seats */}
          <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <SvgGrad id="aimg" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#fff0b8" />
                <Stop offset="1" stopColor="#e9b949" />
              </SvgGrad>
            </Defs>
            {aim && (
              <>
                <Path d={aim.d} stroke="url(#aimg)" strokeWidth={3.5} strokeDasharray="2 9" strokeLinecap="round" fill="none" />
                <Polygon points={aim.head} fill={C.gold2} />
              </>
            )}
            {evArc && (
              <>
                <Path
                  d={evArc.d}
                  stroke={TONE[arrowTone]}
                  strokeWidth={5}
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={`${evArc.length} ${evArc.length}`}
                  strokeDashoffset={evArc.length * (1 - drawn)}
                />
                {anim.stage === 'result' && <Polygon points={evArc.head} fill={TONE[arrowTone]} />}
              </>
            )}
          </Svg>

          {/* seats */}
          {layout.map((s) => {
            const p = byId.get(s.uid);
            if (!p) return null;
            const revealedIdx = r.revealed[s.uid];
            let revealed = revealedIdx !== undefined;
            if (holdDown(s.uid)) revealed = false;
            const isMe = s.uid === room.me;
            const masked = isMe && isSwap && holdDown(s.uid);
            const role = revealed ? deck[revealedIdx] : isMe && r.myRole !== null ? deck[r.myRole] : null;
            const faceDown = !revealed && (masked || !(isMe && !hideMine));
            const pickable = amSeeker && !anim && r.candidates.includes(s.uid);
            const isSeeker = !done && s.uid === shownSeeker;
            const cleared = r.cleared.includes(s.uid);
            const away = !p.online || p.left;
            const hit = ev && s.uid === ev.accusedId && anim.stage === 'result';
            const ring = hit ? TONE[evTone] : isSeeker ? C.gold2 : aimId === s.uid && amSeeker ? C.gold2 : revealed ? paletteOf(deck[revealedIdx]).main : 'rgba(233,185,73,0.45)';
            const penalty = ev?.kind === 'wrong' && ev.rule === 'penalty' && s.uid === ev.seekerId && anim.stage === 'result';
            const shuffle = shuffling && !revealed && !isSeeker;

            const portrait = (
              <Animated.View style={[{ width: S.face, height: S.face }, hit && { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }]}>
                {(isSeeker || pickable) && (
                  <Animated.View style={[st.glow, { width: S.face, height: S.face, borderRadius: S.face, borderColor: isSeeker ? C.gold2 : 'rgba(246,212,136,0.8)', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.9] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.18] }) }] }]} />
                )}
                {p.computer ? <View style={{ opacity: away ? 0.55 : 1 }}><Robot hue={p.hue} size={S.face} ring={ring} /></View> : <LinearGradient colors={[`hsl(${hueFor(p.username)},70%,62%)`, `hsl(${(hueFor(p.username) + 40) % 360},65%,38%)`]} style={[st.face, { borderRadius: S.face / 2, borderColor: ring, borderWidth: isSeeker || hit ? 3 : 2 }, away && { opacity: 0.55 }]}>
                  <Text style={[st.initial, { fontSize: S.face * 0.42 }]}>{p.username.slice(0, 1).toUpperCase()}</Text>
                </LinearGradient>}
                {isSeeker && <View style={st.crown}><Crown size={12} color={C.goldInk} /></View>}
                {!p.computer && (p.missing ? <MissingPill missing={p.missing} size={S.face} /> : <View style={[st.dot, { backgroundColor: away ? '#6b6284' : C.good }]} />)}
                <TalkBadge userId={s.uid} style={st.talk} />
              </Animated.View>
            );
            const card = (
              <Animated.View style={[{ opacity: hideCard(s.uid) ? 0 : 1 }, shuffle && { transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) }] }]}>
                <RoleCard role={role} rank={role ? deck.indexOf(role) + 1 : undefined} size={isMe ? S.meCard : S.card} faceDown={faceDown} showAmount={isMe ? !faceDown : S === SIZES.wide && !faceDown} />
              </Animated.View>
            );

            if (isMe) {
              return (
                <View key={s.uid} style={[st.me, { top: s.y - meH / 2, height: meH, width: w }]}>
                  <View style={{ alignItems: 'center', gap: 4, width: 86 }}>
                    {portrait}
                    <Text style={[st.meName, isSeeker && { color: C.gold2 }]}>{tr('common.you')}</Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    {card}
                    {isMe && !revealed && !faceDown && role && <Text style={st.only}>{tr('raja.board.only')}</Text>}
                    {role && !revealed && (
                      <Pressable onPress={onToggleHide} style={st.eye} accessibilityLabel={tr(hideMine ? 'raja.board.show' : 'raja.board.hide')} hitSlop={8}>
                        {hideMine ? <Eye size={15} color={C.text} /> : <EyeOff size={15} color={C.text} />}
                      </Pressable>
                    )}
                  </View>
                  <View style={{ width: 86, alignItems: 'center', gap: 4 }}>
                    <MicButton room={room} size={S === SIZES.compact ? 46 : 52} />
                    {penalty && <Text style={st.penalty}>−{money(ev.penalty)}</Text>}
                  </View>
                </View>
              );
            }
            // Sideways, a seat straight above or below the medallion has no room for a name under it: it goes beside the card.
            const overhead = land && Math.abs(s.x - center.x) < 4;
            const beside = overhead ? besideRoom(s, layout, S) : 0;
            const over = overhead && beside < 84 && s.y < center.y; // its neighbour sits too close: the name lies on the rim of the medallion
            const cardLeft = s.x > center.x + 4; // tuck the card in toward the middle
            return (
              <Pressable
                key={s.uid}
                disabled={!pickable}
                onPress={() => onPick(p)}
                style={[st.seat, { width: S.seatW, height: S.seatH, left: s.x - S.seatW / 2, top: s.y - S.seatH / 2 }]}
                accessibilityRole="button"
                accessibilityLabel={pickable ? tr('raja.board.accuse', { name: p.username }) : p.username}
                accessibilityState={{ disabled: !pickable }}
              >
                <View style={[st.seatRow, cardLeft && { flexDirection: 'row-reverse' }]}>
                  {portrait}
                  <View style={{ marginHorizontal: -6, zIndex: -1, transform: [{ rotate: cardLeft ? '-8deg' : '8deg' }] }}>{card}</View>
                </View>
                <Fit style={[st.name, land && !overhead && { maxWidth: nameRoom(s, layout, S, center, R / 2 + 8, w) }, over && st.nameOver, overhead && !over && { position: 'absolute', left: S.seatW / 2 + 58, top: S.face / 2 - 12, width: Math.max(60, beside), maxWidth: 120 }, (isSeeker || hit) && { color: ring }, cleared && { color: C.faint, textDecorationLine: 'line-through' }]} min={0.66}>{p.username}</Fit>
                {penalty && <Text style={[st.penalty, { position: 'absolute', top: -6 }]}>−{money(ev.penalty)}</Text>}
              </Pressable>
            );
          })}

          {land && corner ? <View style={[st.corner, { width: clamp(w / 2 - (local ? 170 : 126), 170, 300) }]}>{corner}</View> : null}

          {/* swap: the two cards fly past each other */}
          {isSwap && anim.stage === 'result' && [[ev.seekerId, ev.accusedId], [ev.accusedId, ev.seekerId]].map(([a, b], i) => {
            const pa = point(a);
            const pb = point(b);
            const c = cardSize('xs');
            const lift = i ? 36 : -36;
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute', left: 0, top: 0, zIndex: 20,
                  transform: [
                    { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [pa.x - c.w / 2, pb.x - c.w / 2] }) },
                    { translateY: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [pa.y - c.h / 2, (pa.y + pb.y) / 2 - c.h / 2 + lift, pb.y - c.h / 2] }) },
                    { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ['0deg', i ? '-360deg' : '360deg'] }) },
                    { scale: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.35, 1] }) },
                  ],
                }}
              >
                <RoleCard size="xs" faceDown />
              </Animated.View>
            );
          })}
        </>
      )}
    </View>
  );
}

function Outcome({ ev, deck, name, small, over }) {
  if (ev.kind === 'late') {
    return (
      <View style={st.stage}>
        <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.bad }]}><Hourglass size={small ? 13 : 18} color="#fff" strokeWidth={2.8} /></View>
        <Text style={[st.big, { color: C.bad }]}>{tr('raja.out.late')}</Text>
        <Text style={st.small} numberOfLines={3}>{over ? tr('raja.out.late.over') : tr('raja.out.late.text', { role: roleName(deck[ev.targetRole]) })}</Text>
      </View>
    );
  }
  const target = deck[ev.targetRole];
  const who = { name: name(ev.accusedId), you: name(ev.accusedId) === tr('common.you') };
  if (ev.kind === 'wrong') {
    const Icon = ev.rule === 'reshuffle' ? Shuffle : X;
    return (
      <View style={st.stage}>
        <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.bad }]}><Icon size={small ? 14 : 20} color="#fff" strokeWidth={3} /></View>
        <Text style={[st.big, { color: C.bad }]}>{tr(ev.cause === 'timeout' ? 'raja.out.wrongLate' : 'raja.out.wrong')}</Text>
        <Text style={st.small} numberOfLines={3}>
          {ev.rule === 'swap' ? tr('raja.out.swap', { ...who, role: roleName(deck[ev.seekerRole]) })
            : ev.rule === 'reshuffle' ? tr('raja.out.reshuffled') : tr('raja.out.pays', { name: name(ev.seekerId), money: money(ev.penalty) })}
        </Text>
      </View>
    );
  }
  return (
    <View style={st.stage}>
      <View style={[st.badge, small && st.badgeSmall, { backgroundColor: C.good }]}><Check size={small ? 14 : 20} color="#fff" strokeWidth={3} /></View>
      <Text style={[st.big, { color: C.good }]}>{tr(ev.kind === 'giveup' || ev.kind === 'timeout' ? 'raja.out.revealed' : ev.kind === 'forced' ? 'raja.out.caught' : 'raja.out.correct')}</Text>
      <Text style={st.small} numberOfLines={2}>{tr('raja.out.is', { ...who, role: roleName(target) })}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  center: { position: 'absolute', borderWidth: 2, shadowOpacity: 0.6, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute' },
  needle: { position: 'absolute', right: 0, width: 0, height: 0, borderTopWidth: 11, borderBottomWidth: 11, borderLeftWidth: 18, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  name: { marginTop: 4, maxWidth: '100%', fontFamily: F.uiX, fontSize: 13, color: C.text, textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  nameOver: { maxWidth: 108, paddingHorizontal: 7, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(16,6,38,0.88)' },
  corner: { position: 'absolute', left: 6, bottom: 6 },
  stage: { alignItems: 'center', gap: 5, maxWidth: '100%' },
  hunt: { alignItems: 'center', gap: 3 },
  q: { fontFamily: F.displayX, fontSize: 20 },
  who: { fontFamily: F.uiBold, fontSize: 12.5, color: C.text, textAlign: 'center' },
  big: { fontFamily: F.display, fontSize: 15, color: C.text, textAlign: 'center', maxWidth: '100%' },
  small: { fontFamily: F.uiSemi, fontSize: 11.5, color: C.muted, textAlign: 'center' },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  badgeSmall: { width: 24, height: 24 },
  seat: { position: 'absolute', alignItems: 'center' },
  seatRow: { flexDirection: 'row', alignItems: 'center' },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', top: 0, left: 0, borderWidth: 3 },
  initial: { fontFamily: F.displayX, color: '#fff', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 4 },
  crown: { position: 'absolute', top: -8, alignSelf: 'center', width: 22, height: 22, borderRadius: 11, backgroundColor: C.gold2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#fff6d8' },
  dot: { position: 'absolute', right: 1, bottom: 1, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#1a0838' },
  me: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  meName: { fontFamily: F.uiX, fontSize: 13, color: C.text },
  only: { fontFamily: F.numSemi, fontSize: 10.5, letterSpacing: 1, textTransform: 'uppercase', color: C.gold2, marginTop: 3 },
  eye: { position: 'absolute', top: -10, right: -12, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,16,84,0.95)', borderWidth: 1, borderColor: C.line2 },
  talk: { position: 'absolute', top: -6, left: -10 },
  penalty: { fontFamily: F.num, fontSize: 18, color: C.bad },
});
