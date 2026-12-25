/** A match in progress: the felt, everyone's seat, the cards on the table and your hand. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, CircleHelp, Layers, WifiOff } from 'lucide-react-native';
import Text from '../../lib/Text';
import { IconBtn } from '../../kit';
import { SoundButton } from '../../kit/Voice';
import { bump, card, fail, tap } from '../../lib/haptics';
import { useSideways } from '../../lib/orientation';
import { useBackdrop } from '../../platform/Backdrop';
import { tr } from '../../platform/language';
import { useToast } from '../../state/toast';
import Dealing from './Dealing';
import { Felt } from './Deco';
import Hand from './Hand';
import Handover from './Handover';
import Say, { Waste } from './Middle';
import RoundResult from './RoundResult';
import { Me, Seat } from './Seat';
import { BoardSheet, HowSheet, LeaveSheet } from './Sheets';
import Penalty from './Penalty';
import Trick from './Trick';
import { ClockKeeper, useMoments, useSeconds, useStepClock } from './clock';
import { centre, tableLayout, TITLE } from './layout';
import { playable } from './local/deck';
import { penaltyCards, penaltyFor } from './local/penalty';
import { RESULT, WAVES, dealTimes, sweepTimes } from './motion';
import { seatHelpers, useAce } from './state';
import { CLUB } from './theme';
import { leadOf } from './view';

const { c, f } = CLUB;

const FELT = <Felt />;

export default function Match({ table }) {
  useBackdrop(FELT);
  const insets = useSafeAreaInsets();
  const { connected, pause } = useAce();
  const { match, local, code } = table;
  const { width, height } = useWindowDimensions();
  const [box, setBox] = useState(null);
  const [open, setOpen] = useState(null); // 'leave', 'board' or 'how'
  useSideways();

  // Waiting for your turn must not let the screen go dark.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    activateKeepAwakeAsync('ace-match').catch(() => {});
    return () => { deactivateKeepAwake('ace-match').catch(() => {}); };
  }, []);

  // Back asks before leaving a running match. On one phone the match waits meanwhile.
  const stop = useCallback(() => { pause?.(); setOpen('leave'); }, [pause]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { stop(); return true; });
    return () => sub.remove();
  }, [stop]);

  const top = insets.top + 3;
  const chip = width > height * 1.15 ? Math.max(96, Math.min(150, width * 0.15)) : 170; // the seats at the top start next to it
  const close = () => setOpen(null);
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" hidden={width > height} />
      <View style={{ flex: 1, paddingTop: top, paddingBottom: Math.max(insets.bottom, 3) }}>
        <View style={s.room} onLayout={(e) => setBox(e.nativeEvent.layout)}>
          {box && <Table table={table} W={box.width} H={box.height} />}
        </View>
      </View>
      <View style={[s.bar, { top }]} pointerEvents="box-none">
        <View style={s.top} pointerEvents="box-none">
          <IconBtn icon={ChevronLeft} size={36} label={tr('common.leaveMatch')} onPress={stop} />
          <View pointerEvents="none" style={[s.title, { maxWidth: chip }]}>
            <Text style={s.round} numberOfLines={1} allowFontScaling={false}>{chip > 118 ? tr('common.roundOf', { n: match.round, all: match.rounds }) : tr('common.round', { n: match.round })}</Text>
            {connected ? <Text style={s.code} numberOfLines={1} allowFontScaling={false}>{table.solo ? tr('computer.against') : local ? tr('common.pass') : tr('common.room', { code })}</Text>
              : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><WifiOff size={11} color={c.bad} /><Text style={[s.code, { color: c.bad }]} numberOfLines={1}>{tr('common.offline.dots')}</Text></View>}
          </View>
          <View style={{ flex: 1 }} pointerEvents="none" />
          <SoundButton size={36} />
          <IconBtn icon={CircleHelp} size={36} label={tr('common.how')} onPress={() => setOpen('how')} />
          <IconBtn icon={Layers} size={36} label={tr('ace.board')} onPress={() => setOpen('board')} />
        </View>
      </View>
      <LeaveSheet open={open === 'leave'} onClose={close} table={table} />
      <BoardSheet open={open === 'board'} onClose={close} table={table} />
      <HowSheet open={open === 'how'} onClose={close} local={local} solo={table.solo} />
    </View>
  );
}

function Table({ table, W, H }) {
  const { send, now } = useAce();
  const toast = useToast();
  const { match, me } = table;
  const { phase, seats, round, turn, counts, hand, last, log } = match;
  const { name, realName, online, missing, outBy } = seatHelpers(table);

  // Everyone sees themselves at the bottom and the others in turn order, clockwise.
  const at = seats.indexOf(me);
  const others = useMemo(() => [...seats.slice(at + 1), ...seats.slice(0, at)], [seats.join(), at]); // eslint-disable-line react-hooks/exhaustive-deps
  const geo = useMemo(() => tableLayout(W, H, { others: others.length }), [W, H, others.length]);
  const palm = useMemo(() => ({ x: geo.hand.x + geo.hand.w / 2 - 40, y: geo.hand.y + geo.hand.h / 2 - 40, w: 80, h: 80 }), [geo]);
  const seatAt = useCallback((id) => (id === me ? palm : geo.seats[others.indexOf(id)]), [geo, me, others, palm]);

  // ---- where we are in the current step
  const clock = useStepClock(phase === 'play' || phase === 'done' ? null : `${phase}${round}.${turn}`, match.opened, match.deadline, now);
  const times = useMemo(() => {
    if (!clock) return null;
    return phase === 'deal' ? dealTimes(clock.length) : phase === 'sweep' ? sweepTimes(last.kind) : RESULT;
  }, [clock]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useMoments(clock, !times ? [] : phase === 'deal' ? [times.deal, times.dealt, times.open, times.ask] : phase === 'sweep' ? [times.tell, times.took, times.there] : [times.lift, times.big, times.go, times.there, times.panel], now);
  const waves = useMoments(phase === 'deal' ? clock : null, !times || phase !== 'deal' ? [] : Array.from({ length: WAVES }, (_, k) => times.deal + ((times.dealt - times.deal) * (k + 1)) / WAVES), now);

  // ---- what is shown so far
  const lead = leadOf(match);
  const entry = phase === 'result' ? log.at(-1) : null;
  const landed = entry && step >= 4; // the penalty card has reached the loser
  const held = (id) => penaltyCards(match.penalties[id].filter((r) => landed || r !== entry?.round));
  const undealt = phase === 'deal' && !clock; // the very first moment: nobody has a card yet
  const has = (id) => (phase === 'deal' ? Math.round((counts[id] * (undealt ? 0 : waves)) / WAVES) : counts[id]);
  const place = (id) => (match.safe.includes(id) ? match.safe.indexOf(id) + 1 : null);
  const losing = (id) => entry?.loserId === id && step >= 1;

  useEffect(() => {
    if (phase === 'sweep' && last.kind === 'cut' && step === 1) bump();
    if (phase === 'result' && step === 4) bump();
  }, [phase, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const lying = match.table.length;
  useEffect(() => { if (phase === 'deal' ? waves > 0 : lying > 0) card(); }, [waves, lying]); // eslint-disable-line react-hooks/exhaustive-deps -- a card is dealt or played, by anybody

  // ---- playing a card: it stands up at once, and the server has the last word
  const seconds = useSeconds(match.deadline, now);
  const [tapped, setTapped] = useState(null);
  const chosen = tapped && tapped.turn === turn && phase === 'play' && hand?.includes(tapped.card) ? tapped.card : null;
  const mine = phase === 'play' && match.turnId === me && !table.waiting && !!hand;
  const can = useMemo(() => (mine && seconds !== 0 ? playable(hand, lead, match.pile) : null), [mine, hand, lead, match.pile, seconds === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const spots = useRef({});
  const sent = useRef(null); // the turn a card has been sent for: a second tap in the same moment does nothing
  const play = useCallback((card) => {
    if (sent.current === turn) return;
    sent.current = turn;
    tap();
    setTapped({ card, turn });
    send('ace:play', { card, turn }).catch((e) => {
      sent.current = null;
      setTapped(null);
      fail();
      toast(e.message, 'error');
    });
  }, [send, toast, turn]);

  const dealing = phase === 'deal' && clock ? { clock, times } : undefined;
  const watching = !hand?.length && phase !== 'deal' && !table.waiting && (outBy(me) || place(me) || !counts[me]);
  const everyone = useMemo(() => [...others.filter((id) => !outBy(id)), ...(outBy(me) ? [] : [me])].map((id) => (id === me ? palm : geo.seats[others.indexOf(id)])), [geo, others, me, palm, round]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      {clock && <ClockKeeper key={clock.key} clock={clock} />}
      <Waste rect={geo.waste} count={match.waste} />
      {others.map((id, i) => (
        <Seat key={id} id={id} seat={geo.seats[i]} name={realName(id)} count={has(id)} cards={held(id)} fresh={landed && entry.loserId === id ? penaltyFor(round) : undefined} online={online(id)} missing={missing(id)} active={phase === 'play' && match.turnId === id} place={place(id)} out={outBy(id)} lost={losing(id)} />
      ))}
      <Me rect={geo.me} wide={geo.wide} table={table} name={realName(me)} count={has(me)} cards={held(me)} fresh={landed && entry.loserId === me ? penaltyFor(round) : undefined} active={mine} place={place(me)} out={outBy(me)} lost={losing(me)} />

      <Say rect={geo.say} table={table} now={now} name={name} step={step} left={phase === 'play' ? seconds : null} lead={lead} />
      <Trick table={table} geo={geo} clock={phase === 'sweep' ? clock : null} times={times} step={step} name={name} spots={spots} seatAt={seatAt} />
      <Hand rect={geo.hand} cards={undealt ? null : hand} count={undealt ? 0 : counts[me]} can={can} chosen={chosen} onPlay={play} spots={spots} deal={dealing} from={centre(geo.trick)} />
      {!!watching && phase !== 'result' && <Watching rect={geo.hand} out={outBy(me)} safe={!!place(me)} name={name(me)} />}
      {dealing && <Dealing clock={clock} times={times} geo={geo} to={everyone} />}
      {entry && clock && !landed && <Penalty key={round} card={penaltyFor(round)} trick={geo.trick} clock={clock} to={entry.loserId === me ? geo.me : seatAt(entry.loserId)} />}

      {table.waiting && <Handover key={turn} table={table} geo={geo} />}
      {entry && step >= 5 && <RoundResult table={table} W={W} H={H} left={seconds} />}
    </View>
  );
}

/** Instead of a hand: your last card is on the table, you are safe, or you are out and watch the others. */
function Watching({ rect, out, safe, name }) {
  const what = out ? 'out' : safe ? 'safe' : 'last';
  const you = name === tr('common.you');
  const [big, small] = [tr(`ace.watch.${what}`, { you, name }), tr(`ace.watch.${what}.text`, { you })];
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Text style={{ fontFamily: f.display, fontSize: 24, lineHeight: 31, color: out ? c.muted : safe ? c.good : c.gold, textAlign: 'center' }}>{big}</Text>
      <Text style={{ fontFamily: f.uiSemi, fontSize: 14.5, lineHeight: 19, color: c.muted, textAlign: 'center' }}>{small}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  room: { flex: 1, width: '100%', maxWidth: 1280, alignSelf: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  top: { width: '100%', maxWidth: 1280, height: TITLE - 2, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9 },
  title: { height: 38, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 8, borderWidth: 1, borderColor: c.line, backgroundColor: 'rgba(3,20,14,0.74)' },
  round: { fontFamily: f.display, fontSize: 16, lineHeight: 20, color: '#fffaf0' },
  code: { fontFamily: f.uiBold, fontSize: 11, lineHeight: 14, color: c.muted },
});
