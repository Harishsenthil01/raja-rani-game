/** A match in progress: the desk, everyone's name tags, your sheet and the numbers. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, CircleHelp, List, WifiOff } from 'lucide-react-native';
import Text from '../../lib/Text';
import { IconBtn } from '../../kit';
import { SoundButton } from '../../kit/Voice';
import { fail, mark, success, tap } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { useSideways } from '../../lib/orientation';
import { useBackdrop } from '../../platform/Backdrop';
import { useToast } from '../../state/toast';
import { tr } from '../../platform/language';
import Confetti from './Confetti';
import Grid from './Grid';
import Handover from './Handover';
import Letters from './Letters';
import Say, { CalledNote } from './Middle';
import { Desk, Pencil, Squares, StickyNote, Tape } from './Paper';
import { MyLine, Seat } from './Seat';
import { CallsSheet, HowSheet, LeaveSheet } from './Sheets';
import Slips from './Slips';
import { HandOut, WhoStarts } from './Start';
import { ClockKeeper, useMoments, useSeconds, useStepClock } from './clock';
import { cellRect, centre, slipRect, tableLayout, TITLE } from './layout';
import { listNames } from './labels';
import { callTimes, startTimes, track } from './motion';
import { seatHelpers, useBingo } from './state';
import { INK, NOTE, PAPER } from './theme';

const { c, f } = PAPER;

const DESK = <Desk />;

export default function Match({ table }) {
  useBackdrop(table.waiting ? null : DESK); // between two turns on one phone a page of the notebook covers the desk
  const insets = useSafeAreaInsets();
  const { connected, pause } = useBingo();
  const { match, config, local, code } = table;
  const { width, height } = useWindowDimensions();
  const [box, setBox] = useState(null);
  const [open, setOpen] = useState(null); // 'leave', 'calls' or 'how'
  useSideways();

  // Waiting for your turn must not let the screen go dark.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    activateKeepAwakeAsync('bingo-match').catch(() => {});
    return () => { deactivateKeepAwake('bingo-match').catch(() => {}); };
  }, []);

  // Back asks before leaving a running match. On one phone the match waits meanwhile.
  const stop = useCallback(() => { pause?.(); setOpen('leave'); }, [pause]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { stop(); return true; });
    return () => sub.remove();
  }, [stop]);

  const top = insets.top + 2;
  const close = () => setOpen(null);
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" hidden={width > height} />
      <View style={{ flex: 1, paddingTop: top, paddingBottom: Math.max(insets.bottom, 3) }}>
        <View style={s.room} onLayout={(e) => setBox(e.nativeEvent.layout)}>
          {box && <Table table={table} W={box.width} H={box.height} onCalls={() => setOpen('calls')} />}
        </View>
      </View>
      {table.waiting && <Handover key={match.turn} table={table} />}
      <View style={[s.bar, { top }]} pointerEvents="box-none">
        <View style={s.top} pointerEvents="box-none">
          <IconBtn icon={ChevronLeft} size={37} label={tr('common.leaveMatch')} onPress={stop} />
          <View pointerEvents="none" style={s.title}>
            <Text style={s.round} numberOfLines={1}>{match.phase === 'start' ? tr('common.newMatch') : tr('common.round', { n: match.round })}</Text>
            {connected ? <Text style={s.code} numberOfLines={1}>{table.solo ? tr('computer.against') : local ? tr('common.pass') : width > 850 && config.name ? `${config.name}, ${code}` : tr('common.room', { code })}</Text>
              : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><WifiOff size={11} color={c.bad} /><Text style={[s.code, { color: c.bad }]}>{tr('bingo.reconnecting')}</Text></View>}
          </View>
          <View style={{ flex: 1 }} pointerEvents="none" />
          <SoundButton size={37} />
          <IconBtn icon={CircleHelp} size={37} label={tr('common.how')} onPress={() => setOpen('how')} />
          <IconBtn icon={List} size={37} label={tr('bingo.allCalls')} onPress={() => setOpen('calls')} />
        </View>
      </View>
      <LeaveSheet open={open === 'leave'} onClose={close} table={table} />
      <CallsSheet open={open === 'calls'} onClose={close} table={table} />
      <HowSheet open={open === 'how'} onClose={close} local={local} solo={table.solo} />
    </View>
  );
}

function Table({ table, W, H, onCalls }) {
  const { send, now } = useBingo();
  const toast = useToast();
  const { match, me, local } = table;
  const { mode, phase, last, called, seats } = match;
  const { size, numbers, letters: word } = mode;
  const { name, realName, online, missing, hasLeft } = seatHelpers(table);

  // Everyone sees themselves at the bottom and the others in turn order, clockwise.
  const at = seats.indexOf(me);
  const others = useMemo(() => [...seats.slice(at + 1), ...seats.slice(0, at)], [seats, at]);
  const geo = useMemo(() => tableLayout(W, H, { others: others.length, size, numbers }), [W, H, others.length, size, numbers]);
  const seatOf = useCallback((id) => (id === me ? geo.sheet.me : geo.seats[others.indexOf(id)]), [geo, me, others]);
  /** Where the pencil lies when it is this player's turn. */
  const spotOf = useCallback((id) => {
    if (id === me) return { x: geo.sheet.x - 1, y: geo.sheet.me.y - 44, w: 74, turn: -87 }; // along the edge of your sheet, pointing at your name
    const r = seatOf(id);
    return r.bar ? { x: r.x + r.w - 4, y: r.y + r.h - 1, w: 58, turn: 28 } : { x: r.x + r.w - 17, y: r.y + 1, w: 58, turn: -32 };
  }, [geo, me, seatOf]);

  // On a big sheet and a small phone the slips are too small for a finger. They only show what is free then, and
  // a number is called on the sheet, where the boxes are larger.
  const tiny = Math.min(geo.slip.w, geo.slip.h) < Math.min(22, geo.sheet.cell);

  // ---- where we are in the current step
  const clock = useStepClock(phase === 'called' ? `c${last.n}` : phase === 'start' ? 'start' : null, match.opened, match.deadline, now);
  const times = useMemo(() => {
    if (!clock) return null;
    return phase === 'start' ? startTimes(clock.length) : callTimes(last);
  }, [clock]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useMoments(clock, !times ? [] : phase === 'start' ? [times.deal + 500, times.write, times.spin, times.chosen, times.chosen + 60, times.there] : [times.land, times.cross, times.lines, times.lines + 200, times.letters, times.win], now);

  // ---- a call is shown one thing at a time: the number, the crosses, the lines, the letters
  const showing = phase === 'called';
  const before = useMemo(() => (showing ? called.slice(0, -1) : called), [showing, called]);
  const crossed = showing && step < 2 ? before : called;
  const back = useCatchUp(table);
  const myLines = match.mine ? (showing && step < 3 ? match.mine.lines.slice(0, match.mine.lines.length - last.mine.length) : match.mine.lines) : [];
  const count = (id) => match.progress[id] - (showing && step < 5 ? last.gained[id] ?? 0 : 0);
  const won = showing && step >= 6 && last.winners.length > 0;
  const noted = showing && step < 1 ? before.at(-1) : called.at(-1);

  useEffect(() => {
    if (!showing) return;
    if (step === 2) mark();
    if (step === 5 && (last.mine.length || (local && last.gained[me]))) success();
  }, [showing, step]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- calling a number: it lights up at once and the server has the last word
  const seconds = useSeconds(match.deadline, now);
  const left = phase === 'choose' ? seconds : null;
  const [tapped, setTapped] = useState(null);
  const chosen = tapped && tapped.turn === match.turn && phase === 'choose' ? tapped.number : null;
  const live = phase === 'choose' && match.callerId === me && !table.waiting && !chosen && left !== 0;
  const call = useCallback((number) => {
    tap();
    setTapped({ number, turn: match.turn });
    send('bingo:call', { number, turn: match.turn }).catch((e) => {
      setTapped(null);
      fail();
      toast(e.message, 'error');
    });
  }, [send, toast, match.turn]);

  // ---- the pencil: in the middle at the start, then with whoever has the turn
  const [pointed, setPointed] = useState(null);
  const starting = phase === 'start';
  const holder = starting ? null : match.callerId;
  const active = (id) => (starting ? pointed === id : holder === id && !won);
  const { sheet } = geo;
  const covered = !match.mine;
  const writing = useMemo(() => (starting && clock ? { clock, from: times.write, to: times.spin - 250 } : null), [starting, clock]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      {clock && <ClockKeeper key={clock.key} clock={clock} />}
      {others.map((id, i) => (
        <Seat key={id} id={id} index={i} seat={geo.seats[i]} name={realName(id)} word={word} count={count(id)} online={online(id)} missing={missing(id)} left={hasLeft(id)} active={active(id)} marked={showing && step >= 2 && step < 5 ? last.n : null} />
      ))}

      <CalledNote rect={geo.note} number={noted} />
      <Say geo={geo} table={table} now={now} name={name} step={step} left={left} />

      <View style={[s.sheet, { left: sheet.x, top: sheet.y, width: sheet.w, height: sheet.h }, active(me) && s.mine]}>
        <Squares w={sheet.w - 4} h={sheet.h - 4} />
        <Tape w={62} turn={-2} style={{ top: -10, left: sheet.w / 2 - 33 }} />
      </View>
      <View style={{ position: 'absolute', left: sheet.grid.x, top: sheet.y + 4, height: sheet.letters, justifyContent: 'center' }} pointerEvents="none">
        <Letters word={word} count={count(me)} size={Math.min(sheet.cell * 0.66, 50)} step={sheet.grid.w / word.length} />
      </View>
      <View style={{ position: 'absolute', left: sheet.grid.x, top: sheet.grid.y }}>
        {covered ? <Covered size={sheet.grid.w} /> : <Grid grid={match.mine.grid} size={size} cell={sheet.cell} called={back.playing ? back.called : crossed} lines={back.playing ? back.lines : myLines} live={live} chosen={chosen} onPick={call} writing={writing} />}
      </View>
      <MyLine rect={sheet.me} table={table} name={realName(me)} active={active(me)} />

      <View style={[s.caption, { left: geo.caption.x, top: geo.caption.y, width: geo.caption.w }]}>
        <Text style={s.captionText} numberOfLines={1} >{tr('bingo.calls.count', { n: crossed.length, left: numbers - crossed.length })}</Text>
        {geo.caption.w > 300 && crossed.length > 1 && <Text style={[s.captionText, { flex: 1, textAlign: 'center', opacity: 0.8 }]} numberOfLines={1}>{tr('bingo.calls.last', { n: crossed.slice(-5).reverse().join(', ') })}</Text>}
        {crossed.length > 0 && geo.caption.w > 190 && <Pressable onPress={() => { tap(); onCalls(); }} hitSlop={8} accessibilityRole="button"><Text style={[s.captionText, { color: INK, textDecorationLine: 'underline' }]}>{tr('bingo.calls.all')}</Text></Pressable>}
      </View>
      <Slips geo={geo} count={numbers} called={crossed} live={live && !tiny} chosen={chosen} onPick={call} />

      {starting && clock && <HandOut clock={clock} times={times} geo={geo} />}
      {starting && clock && <WhoStarts clock={clock} times={times} match={match} geo={geo} seatOf={seatOf} spotOf={spotOf} now={now} onPoint={setPointed} />}
      {holder !== null && <Holder spot={spotOf(holder)} busy={phase === 'choose'} />}

      {showing && clock && step < 1 && <Flight clock={clock} n={last.number} from={last.callerId === me ? slipRect(geo, last.number) : middleOf(seatOf(last.callerId), 34)} to={geo.note} a={0} b={times.land} arc={-46} grow />}
      {showing && clock && step >= 1 && step < 2 && (
        <>
          {!covered && match.mine.grid.includes(last.number) && <Flight clock={clock} n={last.number} from={geo.note} to={cellRect(geo, size, match.mine.grid.indexOf(last.number))} a={times.send} b={times.cross} />}
          {others.map((id, i) => !hasLeft(id) && <Flight key={id} clock={clock} n={last.number} from={geo.note} to={middleOf(geo.seats[i], 30)} a={times.send} b={times.cross} />)}
        </>
      )}

      {won && <Shout word={word} line={!local && last.winners.length === 1 && last.winners[0] === me ? tr('common.win.you') : tr(last.winners.length > 1 ? 'common.win.many' : 'common.win.one', { names: listNames(last.winners.map(name)) })} mine={local || last.winners.includes(me)} />}
    </View>
  );
}

const middleOf = (r, size) => ({ x: r.x + (r.w - size) / 2, y: r.y + (r.h - size) / 2, w: size, h: size });

/**
 * On one phone a player sees their sheet again after the others have called. The numbers they missed are
 * crossed out in front of their eyes, one after the other, and then their new lines.
 */
function useCatchUp({ local, waiting, missed, match }) {
  const [n, setN] = useState(0);
  const from = local && !waiting && match.phase === 'choose' ? missed : null;
  const total = from ? match.called.length - from.called : 0;
  useEffect(() => {
    setN(0);
    if (!from || reducedMotion()) return undefined;
    const steps = Array.from({ length: total + 1 }, (_, i) => setTimeout(() => setN(i + 1), 320 + i * 230));
    return () => steps.forEach(clearTimeout);
  }, [match.turn, Boolean(from)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!from || reducedMotion() || n > total) return { playing: false };
  return { playing: true, called: match.called.slice(0, from.called + n), lines: match.mine.lines.slice(0, from.lines) };
}

/** On one phone, while the pencil is spinning: nobody's sheet is open yet. */
const Covered = ({ size }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1.6, borderColor: 'rgba(43,42,90,0.35)', borderStyle: 'dashed' }}>
    <Text style={{ fontFamily: f.display, fontSize: size * 0.4, lineHeight: size * 0.5, color: 'rgba(43,42,90,0.16)' }}>?</Text>
  </View>
);

/** A number on its way from one place to another, on a slip of paper. */
function Flight({ clock, n, from, to, a, b, arc = 0, grow }) {
  const p = centre(from);
  const q = centre(to);
  const mid = (a + b) / 2;
  const start = Math.min(1, Math.min(from.w, from.h) / to.w);
  const style = {
    opacity: track(clock, [[a - 1, grow ? 1 : 0], [a, 1], [b - 40, 1], [b, grow ? 1 : 0]]),
    transform: [
      { translateX: track(clock, [[a, p.x - q.x], [b, 0, 'both']]) },
      { translateY: arc ? track(clock, [[a, p.y - q.y], [mid, (p.y - q.y) / 2 + arc], [b, 0]]) : track(clock, [[a, p.y - q.y], [b, 0, 'both']]) },
      { scale: grow ? track(clock, [[a, start], [b, 1, 'out']]) : track(clock, [[a, Math.min(2.2, from.w / to.w) * 0.8], [b, 1, 'both']]) },
    ],
  };
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: to.x, top: to.y, width: to.w, height: to.w, zIndex: 50 }, style]}><StickyNote size={to.w}>{n}</StickyNote></Animated.View>;
}

/** The pencil goes from hand to hand. While its owner thinks, it wiggles. */
function Holder({ spot, busy }) {
  const [x] = useState(() => new Animated.Value(spot.x));
  const [y] = useState(() => new Animated.Value(spot.y));
  const [hop] = useState(() => new Animated.Value(0));
  const [think] = useState(() => new Animated.Value(0));
  const was = useRef(spot);
  useEffect(() => {
    const moved = was.current.x !== spot.x || was.current.y !== spot.y;
    was.current = spot;
    if (!moved) return;
    const go = (v, toValue) => Animated.timing(v, { toValue, duration: 620, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    hop.setValue(0);
    Animated.parallel([go(x, spot.x), go(y, spot.y), Animated.timing(hop, { toValue: 1, duration: 620, easing: Easing.linear, useNativeDriver: true })]).start();
  }, [spot.x, spot.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!busy || reducedMotion()) return undefined;
    const to = (toValue) => Animated.timing(think, { toValue, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(1), to(-1), to(0), Animated.delay(500)]));
    loop.start();
    return () => { loop.stop(); think.setValue(0); };
  }, [busy, think]);
  const w = 78;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -w / 2, top: -w * 0.1, width: w, height: w * 0.2, zIndex: 40, transform: [{ translateX: x }, { translateY: y }, { translateY: hop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -34, 0] }) }, { rotate: hop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }, { rotate: think.interpolate({ inputRange: [-1, 1], outputRange: [`${spot.turn - 9}deg`, `${spot.turn + 9}deg`] }) }, { scale: spot.w / w }] }}>
      <Pencil w={w} />
    </Animated.View>
  );
}

/** Somebody has all the letters. */
function Shout({ word, line, mine }) {
  const [a] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  useEffect(() => {
    if (mine) success();
    Animated.spring(a, { toValue: 1, speed: 9, bounciness: 13, useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { width } = useWindowDimensions();
  const size = Math.min(78, width * 0.13);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 60, alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none" accessibilityLiveRegion="assertive" accessible accessibilityLabel={`${word}! ${line}`}>
      <Confetti />
      <Animated.View style={[s.shout, { opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ rotate: '-3deg' }, { scale: a }] }]}>
        <Tape w={84} turn={-5} style={{ top: -12, left: 18 }} />
        <Tape w={84} turn={6} style={{ top: -11, right: 18 }} />
        <Letters word={word} count={word.length} size={size} />
        <Text style={{ fontFamily: f.display, fontSize: 30, lineHeight: 38, color: INK, textAlign: 'center' }} numberOfLines={2}>{line}</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  room: { flex: 1, width: '100%', maxWidth: 1240, alignSelf: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  top: { width: '100%', maxWidth: 1240, height: TITLE - 5, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8 },
  title: { minHeight: 37, maxWidth: 190, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 9, borderWidth: 1, borderColor: c.line2, backgroundColor: '#fffdf6' },
  round: { fontFamily: f.display, fontSize: 18, lineHeight: 21, color: INK },
  code: { fontFamily: f.uiBold, fontSize: 11, lineHeight: 13, color: c.muted },
  sheet: { position: 'absolute', borderRadius: 7, borderBottomRightRadius: 20, borderWidth: 2, borderColor: INK, backgroundColor: '#fffdf6', boxShadow: '4px 8px 14px rgba(60,35,10,0.42)' },
  mine: { boxShadow: `0px 0px 0px 5px ${NOTE}, 4px 8px 14px rgba(60,35,10,0.42)` },
  caption: { position: 'absolute', height: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 3 },
  captionText: { fontFamily: f.uiBold, fontSize: 13, lineHeight: 17, color: '#3a2208' },
  shout: { alignItems: 'center', gap: 6, maxWidth: '92%', paddingHorizontal: 26, paddingTop: 18, paddingBottom: 14, borderRadius: 14, borderTopRightRadius: 6, borderWidth: 2.5, borderColor: INK, backgroundColor: '#fffdf6', boxShadow: '5px 9px 18px rgba(60,35,10,0.5)' },
});
