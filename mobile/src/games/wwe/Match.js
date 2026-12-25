import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, CircleHelp, List, WifiOff } from 'lucide-react-native';
import Text from '../../lib/Text';
import { IconBtn, T } from '../../kit';
import { SoundButton } from '../../kit/Voice';
import { card, fail, success, tap } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { useSideways } from '../../lib/orientation';
import { useToast } from '../../state/toast';
import { listNames } from '../../platform/language';
import Banner, { Pot } from './Banner';
import Handover from './Handover';
import { CardBack, SplitCard, TrumpCard } from './Card';
import { Dealing, WhoStarts } from './Deal';
import { Halo, MyLine, Seat } from './Seat';
import { HowSheet, LeaveSheet, LogSheet } from './Sheets';
import Showdown from './Showdown';
import Viewer from './Viewer';
import { ClockKeeper, useMoments, useSeconds, useStepClock } from './clock';
import { centre, tableLayout, TITLE } from './layout';
import { dealTimes, HOLD, revealTimes, track } from './motion';
import { seatHelpers, useWwe } from './state';
import { useVoice } from '../../state/voice';
import { themed, useSkin } from './skin';

export default function Match({ table }) {
  const { parts, c, f, s, tr } = useLook();
  const insets = useSafeAreaInsets();
  const { connected, pause } = useWwe();
  const { match } = table;
  const { width, height } = useWindowDimensions();
  const [box, setBox] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [log, setLog] = useState(false);
  const [how, setHow] = useState(false);
  useSideways();

  // Waiting for your turn must not let the screen go dark.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    activateKeepAwakeAsync('wwe-match').catch(() => {});
    return () => { deactivateKeepAwake('wwe-match').catch(() => {}); };
  }, []);

  // Back asks before leaving a running match. On one phone the match waits meanwhile.
  const stop = useCallback(() => { pause?.(); setLeaving(true); }, [pause]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { stop(); return true; });
    return () => sub.remove();
  }, [stop]);

  const narrow = width < 420;
  const top = insets.top + 3;
  return (
    <View style={{ flex: 1, paddingTop: top, paddingBottom: Math.max(insets.bottom, 3) }}>
      <StatusBar style="light" hidden={width > height} />
      <View style={s.room} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        {box && <Table table={table} W={box.width} H={box.height} />}
      </View>
      {table.waiting && <Handover key={match.turn} table={table} />}
      <View style={[s.bar, { top }]} pointerEvents="box-none">
        <View style={s.top} pointerEvents="box-none">
          <IconBtn icon={ChevronLeft} size={38} label={tr('common.leaveMatch')} onPress={stop} />
          <View pointerEvents="none">
            <Text style={[s.round, narrow && { fontSize: 20, lineHeight: 23 }]}>{match.phase === 'deal' ? tr('common.newMatch') : tr('common.round', { n: match.round })}</Text>
            {!connected && <View style={s.offline}><WifiOff size={12} color={c.bad} /><Text style={{ fontFamily: f.uiBold, fontSize: 12, color: c.bad }}>{tr('wwe.reconnecting')}</Text></View>}
          </View>
          {parts.Tag && <parts.Tag setId={table.set.id} />}
          <View style={{ flex: 1 }} pointerEvents="none" />
          <SoundButton size={38} />
          <IconBtn icon={CircleHelp} size={38} label={tr('common.how')} onPress={() => setHow(true)} />
          <IconBtn icon={List} size={38} label={tr('wwe.recent')} onPress={() => setLog(true)} />
        </View>
      </View>
      <LeaveSheet open={leaving} onClose={() => setLeaving(false)} table={table} />
      <LogSheet open={log} onClose={() => setLog(false)} table={table} />
      <HowSheet open={how} onClose={() => setHow(false)} local={table.local} solo={table.solo} playing />
    </View>
  );
}

function Table({ table, W, H }) {
  const { gameId, parts } = useLook();
  const Field = useSkin().parts.Ring ?? Ring;
  const { send, now } = useWwe();
  const toast = useToast();
  const { match, me } = table;
  const { name, realName, online, missing, outOf } = seatHelpers(table);

  // Everyone sees themselves at the bottom and the others in turn order, clockwise.
  const at = match.seats.indexOf(me);
  const others = useMemo(() => [...match.seats.slice(at + 1), ...match.seats.slice(0, at)], [match.seats, at]);
  const mic = Boolean(useVoice()?.available);
  const people = JSON.stringify([realName(me), ...others.map(realName)]);
  const geo = useMemo(() => {
    const [mine, ...names] = JSON.parse(people);
    return tableLayout(W, H, { names, me: mine, mic, strip: parts.strip });
  }, [W, H, people, mic, parts.strip]);
  const seatOf = useCallback((id) => (id === me ? geo.me : geo.seats[others.indexOf(id)]), [geo, me, others]);
  const pileOf = useCallback((id) => seatOf(id).pile, [seatOf]);
  const spotOf = useCallback((id) => seatOf(id).spot, [seatOf]);

  // ---- where we are in the current step
  const { phase } = match;
  const sd = match.showdown;
  const clock = useStepClock(phase === 'reveal' ? `r${sd.n}` : phase === 'deal' ? 'deal' : null, match.opened, match.deadline, now);
  const order = useMemo(() => {
    if (!sd) return [];
    const ids = sd.plays.map((p) => p.userId);
    const first = Math.max(0, ids.indexOf(sd.callerId));
    return [...ids.slice(first), ...ids.slice(0, first)];
  }, [sd?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const times = useMemo(() => {
    if (!clock) return null;
    return phase === 'deal' ? dealTimes(clock.length) : revealTimes(order.length, clock.length);
  }, [clock, phase, order.length]);
  const passed = useMoments(clock, !times ? [] : phase === 'deal' ? [times.deal, times.dealt, times.chosen] : [HOLD + 200, times.verdict, times.land - 40], now);
  const dealing = phase === 'deal' && passed < 2;
  const comparing = phase === 'reveal' && Boolean(clock);
  const verdict = comparing && passed >= 2;
  const landed = comparing && passed >= 3;
  const counts = phase === 'reveal' && !landed ? sd.before : match.counts;
  const pot = phase === 'reveal' && !landed ? sd.potBefore : match.pot;

  useEffect(() => {
    if (!verdict) return;
    if (sd.winnerId === me) success();
    else tap();
  }, [verdict]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (comparing) card(); }, [comparing, landed]); // the cards turn over, and later they go to the winner

  // ---- calling a stat: it lights up at once and the server has the last word
  const seconds = useSeconds(match.deadline, now);
  const left = phase === 'choose' ? seconds : null;
  const [called, setCalled] = useState(null);
  const pending = called && called.turn === match.turn && phase === 'choose' ? called.stat : null;
  const pick = useCallback((stat) => {
    setCalled({ stat, turn: match.turn });
    send(`${gameId}:pick`, { stat, turn: match.turn }).catch((e) => {
      setCalled(null);
      fail();
      toast(e.message, 'error');
    });
  }, [send, toast, match.turn, gameId]);

  const caller = phase === 'reveal' ? sd.callerId : match.callerId;
  const myTurn = phase === 'choose' && match.callerId === me;

  // ---- with "Open cards" every top card lies face up, and a tap shows it large until something happens
  const { openCards } = table.config;
  const [viewing, setViewing] = useState(null);
  useEffect(() => { setViewing(null); }, [match.turn, phase]);

  // ---- cards that aren't in a pile: before a call the caller's and your own, after it everyone's
  const mine = match.cards[me];
  const choosing = phase === 'choose' || (phase === 'reveal' && !comparing);
  const inPlay = (id) => (phase === 'reveal' ? !landed && sd.plays.some((p) => p.userId === id) : phase === 'choose' && (id === caller || (id === me && Boolean(mine))));
  const faceUp = (id) => (openCards && choosing && id !== caller ? match.cards[id] : null);
  const pile = (id) => counts[id] - (inPlay(id) || faceUp(id) ? 1 : 0);
  const active = (id) => phase !== 'deal' ? caller === id : passed >= 3 && caller === id;

  return (
    <View style={{ flex: 1 }}>
      {clock && <ClockKeeper key={clock.key} clock={clock} />}
      <Field rect={geo.ring} />
      {others.map((id, i) => <Seat key={id} id={id} seat={geo.seats[i]} name={realName(id)} cards={pile(id)} count={counts[id]} card={faceUp(id)} onView={setViewing} online={online(id)} missing={missing(id)} active={active(id)} out={outOf(id)} dealing={dealing} />)}
      <MyLine geo={geo} table={table} name={realName(me)} cards={pile(me)} count={counts[me]} active={active(me)} dealing={dealing} />

      {dealing && clock && <Dealing clock={clock} times={times} match={match} geo={geo} pileOf={pileOf} />}
      {phase === 'deal' && !dealing && clock && <WhoStarts clock={clock} times={times} match={match} geo={geo} spotOf={spotOf} now={now} />}

      {caller !== me && openCards && match.cards[caller] && (choosing || (comparing && passed < 1)) && (
        <BigCard
          key={`o${match.round}.${match.tieBreak}.${caller}`} wide={geo.wide} at={geo.open} from={pileOf(caller)} clock={comparing ? clock : null} halo={phase === 'choose'}
          card={match.cards[caller]} attributes={match.attributes} picked={phase === 'reveal' ? sd.stat : null}
        />
      )}
      {caller !== me && !(openCards && match.cards[caller]) && choosing && (
        <Enter key={`c${match.turn}`} from={pileOf(caller)} at={geo.caller}>
          <Halo w={geo.caller.w} h={geo.caller.h} round={geo.caller.w * 0.065} />
          <CardBack width={geo.caller.w} height={geo.caller.h} />
        </Enter>
      )}
      {mine && (choosing || (comparing && passed < 1)) && (
        <BigCard
          key={`m${match.round}.${match.tieBreak}.${geo.hand !== geo.big && caller === me}`} wide={geo.wide} at={caller === me ? geo.big : geo.hand} from={geo.me.pile} clock={comparing ? clock : null}
          card={mine} attributes={match.attributes} onPick={myTurn && !pending && left !== 0 ? pick : undefined} can={match.callable} picked={phase === 'reveal' ? sd.stat : pending}
        />
      )}
      {choosing && !mine && !table.waiting && <NoCard rect={geo.hand} table={table} name={name} />}

      {comparing && !landed && <Showdown clock={clock} times={times} geo={geo} table={table} order={order} name={name} seatOf={seatOf} pileOf={pileOf} now={now} />}

      <Banner geo={geo} table={table} now={now} name={name} deal={passed} verdict={verdict} pot={pot} left={left} />
      <Viewer cards={viewing ? [viewing] : []} attributes={match.attributes} start={viewing ? 0 : null} onClose={() => setViewing(null)} />
      {pot > 0 && phase !== 'deal' && <Pot n={pot} rect={geo.potInside && phase === 'choose' ? { ...geo.pot, x: geo.pot.x - 60 } : geo.pot} />}
    </View>
  );
}

/* ---------- in the middle */

/** The ring: dark canvas with three ropes round it. */
const Ring = memo(function Ring({ rect }) {
  const { w, h } = rect;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: rect.x, top: rect.y, width: w, height: h }}>
      <Svg width={w} height={h}>
        <Defs><RadialGradient id="canvas" cx="50%" cy="48%" r="72%"><Stop offset="0" stopColor="#3a4666" stopOpacity="0.72" /><Stop offset="0.55" stopColor="#1a2136" stopOpacity="0.78" /><Stop offset="1" stopColor="#0a0d17" stopOpacity="0.86" /></RadialGradient></Defs>
        <Rect x={1} y={1} width={w - 2} height={h - 2} rx={12} fill="url(#canvas)" />
        {['#e0202e', '#eef0f6', '#3f7be0'].map((colour, i) => <Rect key={colour} x={2 + i * 4} y={2 + i * 4} width={w - 4 - i * 8} height={h - 4 - i * 8} rx={12 - i * 2.4} fill="none" stroke={colour} strokeWidth={1.7} strokeOpacity={0.62} />)}
        {[[0, 0], [w - 17, 0], [0, h - 17], [w - 17, h - 17]].map(([x, y]) => <Rect key={`${x}.${y}`} x={x} y={y} width={17} height={17} rx={5} fill="#b3121f" stroke="#ff8d94" strokeWidth={1.2} />)}
      </Svg>
    </View>
  );
});

/** Brings a card from a player's pile to its place in the middle. */
function Enter({ from, at, z = 2, style, children }) {
  const [a] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 560, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }).start(); }, [a]);
  const p = centre(from);
  const q = centre(at);
  const go = (v) => a.interpolate({ inputRange: [0, 1], outputRange: [v, 0] });
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: at.x, top: at.y, width: at.w, height: at.h, zIndex: z, opacity: a.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateX: go(p.x - q.x) }, { translateY: go(p.y - q.y) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [Math.min(1, from.h / at.h), 1] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** The card in it is only drawn again when something on it changes, not with every second of the clock. */
const Face = memo(function Face({ Shape, ...card }) {
  return <Shape {...card} />;
});

/** A card to read, and to call a stat from. Once one is called it shows for a moment, then makes way for the comparison. */
function BigCard({ wide, at, from, clock, halo, ...card }) {
  const Shape = wide || at.w > at.h ? SplitCard : TrumpCard;
  const body = <Face Shape={Shape} {...card} width={at.w} height={at.h} />;
  return (
    <Enter from={from} at={at} z={3}>
      {halo && <Halo w={at.w} h={at.h} round={Math.min(at.w, at.h) * 0.065} />}
      {clock ? <Animated.View style={{ opacity: track(clock, [[HOLD - 40, 1], [HOLD + 140, 0]]), transform: [{ scale: track(clock, [[HOLD - 40, 1], [HOLD + 160, 0.8, 'in']]) }] }}>{body}</Animated.View> : body}
    </Enter>
  );
}

/** Your place when you have no card in this comparison. */
function NoCard({ rect, table, name }) {
  const { c, f, s, tr } = useLook();
  const { match, me } = table;
  const { outOf } = seatHelpers(table);
  const out = outOf(me);
  return (
    <View style={[s.none, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }]}>
      <Text style={{ fontFamily: f.display, fontSize: 27, lineHeight: 31, color: c.text, textAlign: 'center' }}>{tr(out ? 'wwe.place.out' : 'wwe.place.sit').toUpperCase()}</Text>
      <T v="small" style={{ textAlign: 'center' }}>
        {out ? tr('wwe.place.out.text', { round: out.round }) : tr('wwe.place.sit.text', { names: listNames(match.contenders.map((id) => name(id))), cards: tr('common.cards', { n: match.pot }) })}
      </T>
    </View>
  );
}

const useLook = themed((c, f) => ({
  room: { flex: 1, width: '100%', maxWidth: 1240, alignSelf: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  top: { width: '100%', maxWidth: 1240, height: TITLE - 4, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  round: { paddingLeft: 2, fontFamily: f.display, fontSize: 23, lineHeight: 26, color: c.text, textTransform: 'uppercase', letterSpacing: 0.5 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 15 },
  none: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 12, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(8,8,11,0.55)' },
}));
