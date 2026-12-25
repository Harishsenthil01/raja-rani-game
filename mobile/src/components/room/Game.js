import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronLeft, ListOrdered, X } from 'lucide-react-native';
import Text from '../../lib/Text';
import Fit from '../../lib/Fit';
import { roomHelpers, useRoom, whereOf } from '../../state/room';
import { useToast } from '../../state/toast';
import Board, { MOVE_KINDS, keyOf } from './Board';
import LeaveButton, { useGoBack } from './LeaveButton';
import { HowButton } from '../../games/raja-rani/HowTo';
import { SoundButton } from '../Voice';
import RoleIcon from '../RoleIcon';
import { Header, IconBtn, Row, T } from '../ui';
import { describeEvent } from '../../lib/events';
import { paletteOf, roleName } from '../../lib/roles';
import { tr } from '../../platform/language';
import { C, F } from '../../lib/theme';
import { tap } from '../../lib/haptics';

export default function Game({ room }) {
  const goBack = useGoBack(room);
  const { emit, serverNow, connected } = useRoom();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const land = winW > winH * 1.3 && winH < 600;
  const low = land && winH < 380; // the smallest phones, where the message box would reach a seat
  const r = room.round;
  const { name } = roomHelpers(room);
  const deck = r.deck;
  const done = r.phase === 'done';
  const amSeeker = !done && r.seekerId === room.me && r.phase === 'seeking';
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const [accuse, setAccuse] = useState(null); // the player just tapped, while the guess is on its way
  const [hideCard, setHideCard] = useState(false);

  // Tell the player when their own card changes (swap / reshuffle), after the cards land.
  const prevRole = useRef({ round: r.number, role: r.myRole });
  useEffect(() => {
    const prev = prevRole.current;
    prevRole.current = { round: r.number, role: r.myRole };
    if (prev.round === r.number && prev.role !== null && r.myRole !== null && prev.role !== r.myRole && !done) {
      const t = setTimeout(() => toast(tr('raja.game.changed', { role: roleName(deck[r.myRole]) })), 1600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [r.myRole, r.number]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!amSeeker) setAccuse(null); }, [amSeeker]);

  // The message strip only tells a move once its arrow has landed on the table (no spoilers).
  const [played, setPlayed] = useState(() => new Set());
  const onPlayed = useCallback((keys) => {
    setPlayed((cur) => {
      if (keys.every((k) => cur.has(k))) return cur;
      const next = new Set(cur);
      keys.forEach((k) => next.add(k));
      return next;
    });
  }, []);
  const latest = useMemo(() => {
    for (let i = r.log.length - 1; i >= 0; i--) {
      const e = r.log[i];
      if ((MOVE_KINDS.has(e.kind) || e.kind === 'late') && !played.has(keyOf(e))) continue;
      const d = describeEvent(e, { deck, name, me: room.me, gone: r.gone });
      if (d) return d;
    }
    return null;
  }, [r.log, deck, room.players, room.me, played]); // eslint-disable-line react-hooks/exhaustive-deps

  // One tap accuses: no confirm step. Two fingers, or two quick taps, still make one guess.
  const sent = useRef(null);
  const pick = async (p) => {
    const turn = `${r.number}.${r.turn}`;
    if (accuse || sent.current === turn) return;
    sent.current = turn;
    tap();
    setAccuse(p);
    try {
      await emit('game:guess', { accusedId: p.userId, turn: r.turn });
    } catch (e) {
      sent.current = null;
      toast(e.message, 'error');
    } finally {
      setAccuse(null);
    }
  };

  const crowd = land && r.seats.length > 8; // seats down to the bottom: a short message
  const feed = (
    <Pressable onPress={() => router.push('/scores')} style={[s.feed, land && s.feedLand, latest && s[`feed_${latest.tone}`]]}>
      {r.myRole === null ? (
        <T v="small" style={{ textAlign: 'center' }}>{tr('raja.game.watching')}</T>
      ) : latest ? (
        <>
          {crowd ? <Fit style={s.feedTitle}>{latest.title}</Fit> : <Text style={[s.feedTitle, latest.title.length > 34 && s.feedLong]} numberOfLines={land ? 3 : 1}>{latest.title}</Text>}
          <T v="small" style={low && { fontSize: 11.5, lineHeight: 14.5 }} numberOfLines={land && !crowd ? 3 : 2}>{latest.text}</T>
        </>
      ) : (
        <T v="small" style={{ textAlign: 'center' }}>{amSeeker ? tr('raja.game.tap', { role: roleName(target) }) : tr('raja.game.watch')}</T>
      )}
    </Pressable>
  );
  const chain = <Chain round={r} />;
  const board = (
    <Board room={room} onPick={pick} aimId={accuse?.userId} serverNow={serverNow} hideMine={hideCard} onToggleHide={() => setHideCard((h) => !h)} onPlayed={onPlayed} corner={land ? feed : null} />
  );

  if (land) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 8 }}>
        <View style={[s.bar, { paddingTop: insets.top + 4 }]}>
          <Row gap={6}>
            <IconBtn icon={ChevronLeft} size={36} label={tr('common.back')} onPress={goBack} />
            <SoundButton />
            <View style={{ marginLeft: 4 }}>
              <Text style={s.barTitle}>{tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}</Text>
              <Text style={[s.barSub, !connected && { color: C.bad }]} numberOfLines={1}>{whereOf(room, connected)}</Text>
            </View>
          </Row>
          {chain}
          <Row gap={6}>
            <HowButton size={36} solo={room.solo} />
            <IconBtn icon={ListOrdered} size={36} label={tr('raja.scoreboard')} onPress={() => router.push('/scores')} />
            <LeaveButton room={room} />
          </Row>
        </View>
        <View style={{ flex: 1, paddingBottom: Math.max(insets.bottom, 4) }}>{board}</View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}
        sub={whereOf(room, connected)}
        warn={!connected}
        onBack={goBack}
        left={<SoundButton />}
        right={(
          <Row gap={6}>
            <HowButton solo={room.solo} />
            <IconBtn icon={ListOrdered} label={tr('raja.scoreboard')} onPress={() => router.push('/scores')} />
            <LeaveButton room={room} />
          </Row>
        )}
      />
      <View style={{ alignItems: 'center', paddingBottom: 6 }}>{chain}</View>
      <View style={{ flex: 1, marginHorizontal: 6 }}>{board}</View>
      <View style={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 10, paddingTop: 6 }}>{feed}</View>
    </View>
  );
}

/** The role chain as a compact stepper: found roles ticked, the one being hunted named. */
export function Chain({ round: { deck, step, phase, targetRole, revealed, gone = [] } }) {
  const done = phase === 'done';
  const known = new Set(Object.values(revealed));
  return (
    <View style={s.chain} accessibilityLabel={done || targetRole === null ? tr('raja.game.found') : tr('raja.game.hunting', { role: roleName(deck[targetRole]) })}>
      {deck.map((role, i) => {
        // Passed over (nobody was picked in time): whoever holds it is still a secret.
        const state = gone.includes(i) ? 'gone' : done ? 'done' : i === targetRole ? 'hunt' : i > step ? 'todo' : known.has(i) ? 'done' : 'secret';
        const p = paletteOf(role);
        return (
          <View key={role.id} style={s.link}>
            {i > 0 && <View style={[s.line, state !== 'todo' && state !== 'gone' && { backgroundColor: p.main }]} />}
            {state === 'hunt' ? (
              <View style={[s.hunt, { borderColor: p.main }]}>
                <RoleIcon icon={role.icon} size={12} color={p.main} strokeWidth={2.6} />
                <Text style={[s.huntText, { color: p.main }]} numberOfLines={1}>{roleName(role)}?</Text>
              </View>
            ) : (
              <View style={[s.node, state === 'done' && { backgroundColor: p.main, borderColor: p.main }, state === 'secret' && { borderColor: p.main }, state === 'gone' && { opacity: 0.45 }]}>
                {state === 'done' ? <Check size={11} color="#fff" strokeWidth={3.2} /> : state === 'secret' ? <Text style={[s.huntText, { color: p.main }]}>?</Text> : state === 'gone' ? <X size={11} color={C.faint} strokeWidth={3} /> : <RoleIcon icon={role.icon} size={11} color={C.faint} strokeWidth={2.4} />}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  chain: { flexDirection: 'row', alignItems: 'center' },
  link: { flexDirection: 'row', alignItems: 'center' },
  line: { width: 12, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.14)' },
  node: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(206,178,255,0.25)', backgroundColor: 'rgba(20,8,44,0.7)' },
  hunt: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 9, borderRadius: 13, borderWidth: 1.5, backgroundColor: 'rgba(20,8,44,0.85)' },
  huntText: { fontFamily: F.num, fontSize: 13, letterSpacing: 0.6, maxWidth: 90 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 2 },
  barTitle: { fontFamily: F.display, fontSize: 15, color: C.gold2 },
  barSub: { fontFamily: F.ui, fontSize: 11, color: C.muted },
  feedLand: { height: 'auto', minHeight: 58, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: 'rgba(20,8,44,0.88)' },
  feed: { height: 58, justifyContent: 'center', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: 'rgba(20,8,44,0.8)', borderWidth: 1, borderColor: C.line },
  feed_good: { borderColor: 'rgba(70,211,154,0.5)' },
  feed_bad: { borderColor: 'rgba(255,122,122,0.5)' },
  feedTitle: { fontFamily: F.uiX, fontSize: 14, color: C.text },
  feedLong: { fontSize: 11.5, lineHeight: 14 }, // two long names
});
