import { useEffect, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { RotateCcw, SlidersHorizontal } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, Page, Panel, Row, T } from '../../kit';
import { MicButton, SoundButton, TalkBadge } from '../../kit/Voice';
import { fail, win } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { useToast } from '../../state/toast';
import DashboardButton, { Dots } from '../../platform/DashboardButton';
import { tr } from '../../platform/language';
import Cascade from './Cascade';
import { Emblem, Inlay, Rule } from './Deco';
import { Rounds, nameWidth } from './Penalties';
import { MiniCards } from './PlayingCard';
import { fitTitle } from './fit';
import { ended, listNames } from './labels';
import { penaltyCards } from './local/penalty';
import { seatHelpers, useAce } from './state';
import { BRIGHT, CLUB } from './theme';

const { c, f } = CLUB;

export default function Final({ table }) {
  const { send } = useAce();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const { match, me, local, solo } = table;
  const here = local || solo; // on this phone, so there is no room to go back to
  const { result, log } = match;
  const { name, realName, isHost } = seatHelpers(table);
  const hostHere = table.players.find((p) => p.userId === table.hostId)?.online;
  const { winnerIds } = result;
  const won = winnerIds.includes(me) && !local;
  const [land] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));

  useEffect(() => {
    if (local || won) win();
    Animated.spring(land, { toValue: 1, speed: 6, bounciness: 13, delay: 150, useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const again = async () => {
    setBusy(true);
    try {
      await send('ace:again');
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };
  const leave = async () => {
    router.dismissTo('/hub');
    await send('ace:leave').catch(() => {});
  };

  const names = listNames(winnerIds.map((id) => name(id)));
  const many = winnerIds.length > 1;
  const title = many ? tr('common.win.many', { names }) : won ? tr('common.win.you') : tr('common.win.one', { names });
  const best = result.standings[0]?.penalties ?? 0;
  const most = Math.max(...result.standings.map((r) => r.penalties));
  const tied = result.standings.filter((r) => !r.out && r.penalties === best).length > winnerIds.length;
  const why = result.reason === 'last_player'
    ? tr(won ? 'common.last.you' : many ? 'common.last.many' : 'common.last.one', { names })
    : [tr(!best ? 'ace.final.none' : best > 2 ? 'ace.final.with' : 'ace.final.only', { cards: tr('ace.penalties', { n: best }), why: ended(result) }), tied && tr('ace.final.tied')].filter(Boolean).join(' ');
  const size = fitTitle(title, Math.min(width, 680) - 40, 42, many ? 25 : 20);
  const room = Math.min(width, 680) - 32;
  const column = nameWidth(room, most, { rest: 142, w: 24, least: room * 0.33, none: 52 });

  return (
    <View style={{ flex: 1 }}>
      <Cascade />
      <Page
        maxWidth={680}
        contentStyle={{ paddingTop: 8, gap: 17 }}
        footer={(
          <>
            {isHost || !hostHere
              ? <Btn title={tr('common.playAgain')} icon={RotateCcw} size="lg" loading={busy} onPress={again} />
              : <T v="muted" style={{ textAlign: 'center' }}>{tr('common.playAgain.wait', { name: realName(table.hostId) })}</T>}
            {here
              ? <Btn title={solo ? tr('computer.change') : tr('common.changePlayers')} icon={SlidersHorizontal} variant="second" onPress={() => router.dismissTo(solo ? '/ace/computer' : '/ace/pass')} style={{ marginTop: 5, marginBottom: 5 }} />
              : <Btn title={tr('common.backHome')} icon={Dots} variant="second" onPress={leave} style={{ marginTop: 5, marginBottom: 5 }} />}
          </>
        )}
      >
        <Row style={{ justifyContent: 'space-between', marginBottom: -6 }}>
          {here ? <DashboardButton /> : <MicButton room={table} />}
          <SoundButton size={42} />
        </Row>

        <View style={{ alignItems: 'center', gap: 7 }}>
          <Animated.View style={{ flexDirection: 'row', gap: 16, transform: [{ scale: land }] }}>
            {winnerIds.map((id) => (
              <View key={id}>
                <Avatar name={realName(id)} size={winnerIds.length > 2 ? 64 : 92} ring={BRIGHT} />
                <Emblem size={42} style={{ position: 'absolute', right: -15, bottom: -9 }} />
              </View>
            ))}
          </Animated.View>
          <Text style={[s.title, { fontSize: size, lineHeight: size * 1.28 }]} accessibilityRole="header">{title}</Text>
          <Rule w={190} />
          <T v="muted" style={{ textAlign: 'center' }}>{why}</T>
        </View>

        <Panel style={{ paddingVertical: 9, gap: 0 }}>
          <Inlay />
          {result.standings.map((r, i) => {
            const cards = penaltyCards(match.penalties[r.userId]);
            return (
              <View key={r.userId} style={[s.row, i > 0 && s.under]}>
                <Text style={[s.rank, r.rank === 1 && { color: BRIGHT }]}>{r.rank}</Text>
                <Avatar name={realName(r.userId)} size={38} />
                <View style={{ width: column, minWidth: 0 }}>
                  <T v="bold" fit>{realName(r.userId)}</T>
                  <T v="small" numberOfLines={1}>{r.out === 'left' ? tr('common.leftMatch') : r.out === 'limit' ? tr('ace.wentOut') : [r.userId === me && !local && tr('common.you'), tr('common.roundsWon', { n: r.won })].filter(Boolean).join(', ')}</T>
                </View>
                <View style={{ flex: 1 }}>{cards.length ? <MiniCards cards={cards} w={24} room={room - column - 142} /> : <T v="small" numberOfLines={1} style={{ color: c.good }}>{tr('ace.final.empty')}</T>}</View>
                <TalkBadge userId={r.userId} size={24} />
                <Text style={s.total} accessibilityLabel={tr('ace.penalties', { n: cards.length })}>{cards.length}</Text>
              </View>
            );
          })}
        </Panel>

        {log.length > 0 && <Panel style={{ gap: 2 }}><T v="h2">{tr('ace.final.rounds', { n: log.length })}</T><Rounds log={log} name={name} /></Panel>}
        {most > best && <T v="small" style={{ textAlign: 'center' }}>{tr('ace.final.most', { names: listNames(result.standings.filter((r) => r.penalties === most).map((r) => name(r.userId))), n: most })}</T>}
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: f.display, color: '#fffaf0', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  under: { borderTopWidth: 1, borderTopColor: c.line },
  rank: { width: 19, fontFamily: f.display, fontSize: 23, lineHeight: 30, color: c.faint, textAlign: 'center' },
  total: { minWidth: 20, textAlign: 'right', fontFamily: f.display, fontSize: 23, lineHeight: 30, color: c.text },
});
