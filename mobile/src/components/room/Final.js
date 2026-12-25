import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDown, Crown, Home, RotateCcw, Settings2, Trophy } from 'lucide-react-native';
import Text from '../../lib/Text';
import { backFrom, useRoom, whereOf } from '../../state/room';
import { said, tr } from '../../platform/language';
import { useToast } from '../../state/toast';
import Fit from '../../lib/Fit';
import { api } from '../../lib/api';
import { Avatar, Btn, Header, Page, Panel, Row, T } from '../ui';
import Scoreboard from '../Scoreboard';
import LeaveButton from './LeaveButton';
import { MicButton } from '../Voice';
import { allDone, fitSize, money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { win } from '../../lib/haptics';

const MEDAL = { 1: ['#fff0b8', '#d49a22'], 2: ['#eef0f5', '#9ea6b8'], 3: ['#f3c39b', '#b5703f'] };

export default function Final({ room }) {
  const { emit, connected } = useRoom();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [career, setCareer] = useState({});
  const game = room.game;
  const isHost = room.hostId === room.me;
  const standings = game.standings ?? [];
  const stayed = standings.filter((s) => !s.left); // the places are for those who played to the end
  const winners = stayed.filter((s) => s.rank === 1);
  const lowest = stayed.at(-1);
  const iWon = winners.some((w) => w.userId === room.me);
  const you = (s) => (s.userId === room.me ? tr('common.you') : s.username);
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    win();
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
  }, [game.finishedAt, pop]);
  useEffect(() => {
    if (room.solo) return;
    api(`/rooms/${room.code}/players`).then((r) => setCareer(Object.fromEntries(r.players.map((p) => [p.userId, p])))).catch(() => {});
  }, [room.code, room.solo, game.finishedAt]);

  const { width } = useWindowDimensions();
  const hero = iWon ? tr(winners.length > 1 ? 'raja.over.share' : 'common.win.you') : tr(winners.length > 1 ? 'common.win.many' : 'common.win.one', { names: winners.map((w) => w.username).join(' & ') });
  const heroSize = Math.min(...hero.split(' ').map((word) => fitSize(word, Math.min(width, 640) - 44, 30, { min: 13 }))); // a long name has to fit on one line

  const lead = stayed.length > 1 ? stayed[0].total - stayed[1].total : 0;
  const podium = [stayed[1], stayed[0], stayed[2]].filter(Boolean);
  const again = async () => {
    setBusy(true);
    try { await emit('game:again'); } catch (e) { toast(e.message, 'error'); setBusy(false); }
  };

  return (
    <Page
      header={<Header title={tr('raja.over')} warn={!connected} sub={whereOf(room, connected)} onBack={() => backFrom(room)} right={<Row gap={8}><MicButton room={room} size={40} showTarget={false} /><LeaveButton room={room} /></Row>} />}
      footer={isHost ? (
        <Row>
          <Btn title={tr('common.settings')} icon={Settings2} variant="ghost" flex onPress={() => (room.solo ? router.dismissTo('/computer') : router.push('/room-settings'))} />
          <Btn title={tr('common.playAgain')} icon={RotateCcw} flex loading={busy} onPress={again} />
        </Row>
      ) : (
        <Row>
          <Btn title={tr('raja.over.home')} icon={Home} variant="ghost" flex onPress={() => router.dismissTo('/home')} />
          <View style={st.waiting}><Text style={st.waitingText}>{tr('raja.over.wait')}</Text></View>
        </Row>
      )}
    >
      <Animated.View style={{ alignItems: 'center', gap: 4, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }], opacity: pop }}>
        <Crown size={34} color={C.gold2} />
        <Text style={[st.hero, { fontSize: heroSize }]}>{hero}</Text>
        <T v="muted" style={{ textAlign: 'center' }}>{said(game.endReason) ?? tr('raja.over.text', { done: allDone(game.roundsPlayed) })}</T>
      </Animated.View>

      {/* podium: 2nd · 1st · 3rd, every column the same width and bottom-aligned */}
      <View style={st.podium}>
        {podium.map((p) => {
          const rank = Math.min(3, p.rank);
          const h = rank === 1 ? 92 : rank === 2 ? 66 : 48;
          return (
            <View key={p.userId} style={st.podCol}>
              {rank === 1 && <Crown size={20} color={C.gold2} style={{ marginBottom: 2 }} />}
              <Avatar name={p.username} size={rank === 1 ? 58 : 46} ring={rank === 1} />
              <Fit style={[st.podName, p.userId === room.me && { color: C.gold2 }]}>{you(p)}</Fit>
              <Text style={st.podMoney}>{money(p.total)}</Text>
              <LinearGradient colors={MEDAL[rank]} style={[st.block, { height: h }]}>
                <Text style={st.blockText}>{p.rank}</Text>
              </LinearGradient>
            </View>
          );
        })}
      </View>

      {stayed.length > 1 && (
        <Panel style={{ gap: 0, paddingVertical: 6 }}>
          <View style={st.ex}>
            <View style={[st.exIcon, { backgroundColor: 'rgba(233,185,73,0.16)' }]}><Trophy size={16} color={C.gold2} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.exLabel, { color: C.gold2 }]}>{tr('raja.highest')}</Text>
              <Fit style={st.exName}>{you(stayed[0])}</Fit>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[st.exAmount, { color: C.gold2 }]}>{money(stayed[0].total)}</Text>
              <Text style={st.exNote}>{lead > 0 ? tr('raja.ahead', { money: money(lead) }) : tr('raja.tied')}</Text>
            </View>
          </View>
          <View style={st.divider} />
          <View style={st.ex}>
            <View style={[st.exIcon, { backgroundColor: 'rgba(255,122,122,0.14)' }]}><ArrowDown size={16} color={C.bad} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.exLabel, { color: C.bad }]}>{tr('raja.lowest')}</Text>
              <Fit style={st.exName}>{you(lowest)}</Fit>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={st.exAmount}>{money(lowest.total)}</Text>
              <Text style={st.exNote}>{tr('raja.behind', { money: money(stayed[0].total - lowest.total) })}</Text>
            </View>
          </View>
        </Panel>
      )}

      <Panel>
        <T v="h2" style={{ marginBottom: 6 }}>{tr('raja.standings')}</T>
        {standings.map((p, i) => {
          const c = career[p.userId];
          const tone = p.left ? null : p.rank === 1 ? 'top' : p === lowest && stayed.length > 1 ? 'low' : null;
          const medal = !p.left && p.rank <= 3;
          return (
            <View key={p.userId} style={[st.srow, i > 0 && st.srowLine]}>
              <View style={[st.rank, medal && { backgroundColor: MEDAL[p.rank][0] }]}>
                <Text style={[st.rankText, medal && { color: '#2a1600' }]}>{p.left ? '–' : p.rank}</Text>
              </View>
              <Avatar name={p.username} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Fit style={[st.sName, p.userId === room.me && { color: C.gold2 }]}>{you(p)}</Fit>
                <Fit style={st.sStats} min={0.8}>{p.left ? tr('raja.over.left') : room.players.find((x) => x.userId === p.userId)?.computer ? tr('computer.label') : c ? [tr('common.games', { n: c.games }), tr('common.wins', { n: c.wins }), `${c.winRate}%`].join(' · ') : ' '}</Fit>
              </View>
              <Text style={[st.sMoney, tone === 'top' && { color: C.gold2 }, tone === 'low' && { color: C.bad }]}>{money(p.total)}</Text>
            </View>
          );
        })}
        {!room.solo && <T v="small" style={{ marginTop: 8 }}>{tr('raja.standings.text')}</T>}
      </Panel>

      <View style={{ gap: 8 }}>
        <T v="h2">{tr('raja.byRound')}</T>
        <Scoreboard history={game.history} players={standings.map((s) => ({ userId: s.userId, username: s.username, left: s.left }))} totals={game.totals} me={room.me} totalRounds={game.roundsPlayed} />
      </View>
    </Page>
  );
}

const st = StyleSheet.create({
  hero: { fontFamily: F.displayX, fontSize: 30, color: C.gold2, textAlign: 'center' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 4, marginTop: 4 },
  podCol: { flex: 1, alignItems: 'center', gap: 4, minWidth: 0 },
  podName: { fontFamily: F.uiX, fontSize: 14, color: C.text, maxWidth: '100%' },
  podMoney: { fontFamily: F.num, fontSize: 17, color: C.gold2, marginBottom: 2 },
  block: { width: '100%', borderTopLeftRadius: 12, borderTopRightRadius: 12, alignItems: 'center', justifyContent: 'center' },
  blockText: { fontFamily: F.displayX, fontSize: 26, color: 'rgba(40,20,0,0.75)' },
  ex: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  exIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  exLabel: { fontFamily: F.num, fontSize: 11.5, letterSpacing: 1.6, textTransform: 'uppercase' },
  exName: { fontFamily: F.uiX, fontSize: 16, color: C.text },
  exAmount: { fontFamily: F.num, fontSize: 24, color: C.text },
  exNote: { fontFamily: F.uiSemi, fontSize: 11.5, color: C.muted },
  divider: { height: 1, backgroundColor: C.line },
  srow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  srowLine: { borderTopWidth: 1, borderTopColor: C.line },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  rankText: { fontFamily: F.num, fontSize: 15, color: C.muted },
  sName: { fontFamily: F.uiX, fontSize: 15, color: C.text },
  sStats: { fontFamily: F.uiSemi, fontSize: 11.5, color: C.muted, marginTop: 1 },
  sMoney: { fontFamily: F.num, fontSize: 20, color: C.text },
  waiting: { flex: 1.4, height: 48, borderRadius: 15, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  waitingText: { fontFamily: F.uiSemi, fontSize: 13, color: C.muted },
});
