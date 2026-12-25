import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { RotateCcw, SlidersHorizontal } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, Page, Panel, Row, T } from '../../kit';
import { MicButton, SoundButton, TalkBadge } from '../../kit/Voice';
import { fail, win } from '../../lib/haptics';
import { ordinal } from '../../lib/format';
import { reducedMotion } from '../../lib/motion';
import DashboardButton, { Dots } from '../../platform/DashboardButton';
import { listNames } from '../../platform/language';
import { useToast } from '../../state/toast';
import Belt from './Belt';
import { MiniCard, fit } from './Card';
import { seatHelpers, useWwe } from './state';
import { themed } from './skin';

export default function Final({ table }) {
  const { parts, gameId, base, c, f, s, tr } = useLook();
  const Trophy = parts.Trophy ?? Belt;
  const { send } = useWwe();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { match, me, local, solo } = table;
  const here = local || solo; // on this phone, so there is no room to go back to
  const { result } = match;
  const { name, realName, isHost } = seatHelpers(table);
  const hostHere = table.players.find((p) => p.userId === table.hostId)?.online;
  const won = result.winnerId === me && !local;
  const shared = result.winnerId === null;
  const [land] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));

  useEffect(() => {
    if (local || result.winnerIds.includes(me)) win();
    Animated.spring(land, { toValue: 1, speed: 7, bounciness: 11, delay: 120, useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const again = async () => {
    setBusy(true);
    try {
      await send(`${gameId}:again`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };
  const leave = async () => {
    router.dismissTo('/hub');
    await send(`${gameId}:leave`).catch(() => {});
  };

  const reason = here && result.reason === 'host' ? 'stopped' : result.reason;
  const title = shared ? tr('wwe.final.draw') : tr('wwe.final.champion', { you: won, name: realName(result.winnerId) });
  const { width } = useWindowDimensions();
  const size = Math.min(...title.split(' ').map((word) => fit(word, Math.min(width, 720) - 36, 40))); // a long name has to fit on one line
  const why = shared
    ? tr('wwe.final.level', { names: listNames(result.winnerIds.map((id) => name(id))), cards: tr('common.cards', { n: result.standings[0].cards }) })
    : tr(`wwe.final.${reason}`, { you: won, name: name(result.winnerId), rounds: tr('common.rounds', { n: result.rounds }), round: result.rounds });

  return (
    <View style={{ flex: 1 }}>
      <Confetti />
      <Page
        maxWidth={720}
        contentStyle={{ paddingTop: 8, gap: 18 }}
        footer={(
          <>
            {isHost || !hostHere
              ? <Btn title={tr('common.playAgain')} icon={RotateCcw} size="lg" loading={busy} onPress={again} />
              : <T v="muted" style={{ textAlign: 'center' }}>{tr('common.playAgain.wait', { name: realName(table.hostId) })}</T>}
            {here
              ? <Btn title={solo ? tr('computer.change') : tr('common.changePlayers')} icon={SlidersHorizontal} variant="second" onPress={() => router.dismissTo(solo ? `${base}/computer` : `${base}/pass`)} />
              : <Btn title={tr('common.backHome')} icon={Dots} variant="second" onPress={leave} />}
          </>
        )}
      >
        <Row style={{ justifyContent: 'space-between', marginBottom: -8 }}>
          {here ? <DashboardButton /> : <MicButton room={table} />}
          <SoundButton size={42} />
        </Row>
        <View style={{ alignItems: 'center', gap: 6 }}>
          {!shared && (
            <Animated.View style={{ opacity: land.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: land.interpolate({ inputRange: [0, 1], outputRange: [-150, 0] }) }, { scale: land.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }}>
              <Trophy width={300} />
            </Animated.View>
          )}
          <Text style={[s.title, { fontSize: size, lineHeight: size * 1.08 }]}>{title}</Text>
          <T v="muted" style={{ textAlign: 'center' }}>{why}</T>
        </View>

        {match.winnerCards?.length > 0 && (
          <View style={{ gap: 10 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="h2" fit style={{ flexShrink: 1 }}>{tr('wwe.final.collection', { you: won, name: realName(result.winnerId) })}</T>
              <Text style={{ fontFamily: f.num, fontSize: 19, color: c.gold }}>{tr('common.of', { n: match.winnerCards.length, max: match.total })}</Text>
            </Row>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 9, paddingBottom: 14 }}>
              {match.winnerCards.map((card) => <MiniCard key={card.id} card={card} width={92} />)}
            </ScrollView>
          </View>
        )}

        <Panel style={{ paddingVertical: 8, gap: 0 }}>
          {result.standings.map((r, i) => (
            <View key={r.userId} style={[s.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
              <Row gap={11}>
                <Text style={[s.rank, r.rank === 1 && { color: c.gold }]}>{r.rank}</Text>
                <Avatar name={realName(r.userId)} size={38} ring={r.rank === 1 ? c.gold : undefined} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bold" fit>{r.userId === me && !local ? tr('common.youIn', { name: realName(r.userId) }) : realName(r.userId)}</T>
                  <T v="small">{r.left ? tr('wwe.final.left', { round: r.outRound }) : r.outRound ? tr('wwe.final.out', { round: r.outRound }) : r.rank === 1 ? tr('wwe.champion') : tr('wwe.finished', { rank: ordinal(r.rank) })}</T>
                </View>
                <TalkBadge userId={r.userId} size={24} />
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: f.num, fontSize: 26, lineHeight: 27, color: r.rank === 1 ? c.gold : c.text }}>{r.cards}</Text>
                  <T v="small">{tr(r.cards === 1 ? 'wwe.unit.card' : 'wwe.unit.cards')}</T>
                </View>
              </Row>
              <View style={s.stats}>
                {[[tr('wwe.num.rounds'), r.won], [tr('wwe.num.calls'), r.calls ? tr('common.of', { n: r.callsWon, max: r.calls }) : '–'], [tr('wwe.num.biggest'), r.biggest ? tr('common.cards', { n: r.biggest }) : '–']].map(([label, v]) => (
                  <View key={label} style={{ flex: 1 }}><Text style={s.statV}>{v}</Text><Text style={s.statL}>{label}</Text></View>
                ))}
              </View>
            </View>
          ))}
        </Panel>
      </Page>
    </View>
  );
}

/** Paper thrown from above. Each piece falls once and drifts, then it stops costing anything. */
function Confetti() {
  const { confetti } = useLook();
  const { width, height } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(reducedMotion());
  const bits = useMemo(() => Array.from({ length: 44 }, (_, i) => ({
    x: Math.random() * width, drift: (Math.random() - 0.5) * 160, at: Math.random() * 0.42, size: 6 + Math.random() * 8, spin: (Math.random() - 0.5) * 1800, color: confetti[i % confetti.length],
  })), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (done) return undefined;
    const run = Animated.timing(t, { toValue: 1, duration: 5200, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => finished && setDone(true));
    return () => run.stop();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 5, overflow: 'hidden' }]}>
      {bits.map((b, i) => {
        const range = { inputRange: [b.at, b.at + 0.56], extrapolate: 'clamp' };
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: b.x, top: -20, width: b.size, height: b.size * 1.6, backgroundColor: b.color, borderRadius: 1.5, transform: [{ translateY: t.interpolate({ ...range, outputRange: [-20, height + 60] }) }, { translateX: t.interpolate({ ...range, outputRange: [0, b.drift] }) }, { rotate: t.interpolate({ ...range, outputRange: ['0deg', `${b.spin}deg`] }) }, { rotateX: t.interpolate({ ...range, outputRange: ['0deg', `${b.spin * 1.7}deg`] }) }] }} />
        );
      })}
    </View>
  );
}

const useLook = themed((c, f) => ({
  title: { fontFamily: f.display, fontSize: 40, lineHeight: 43, color: c.text, textTransform: 'uppercase', textAlign: 'center', letterSpacing: 0.4 },
  row: { paddingVertical: 11, gap: 9 },
  rank: { width: 22, fontFamily: f.display, fontSize: 27, lineHeight: 30, color: c.faint },
  stats: { flexDirection: 'row', gap: 8, paddingLeft: 33 },
  statV: { fontFamily: f.num, fontSize: 16.5, lineHeight: 19, color: c.text },
  statL: { fontFamily: f.ui, fontSize: 11.5, lineHeight: 15, color: c.faint },
}));
