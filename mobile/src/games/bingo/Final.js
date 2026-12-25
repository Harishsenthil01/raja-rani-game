import { useEffect, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { RotateCcw, SlidersHorizontal } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, Page, Panel, Row, T } from '../../kit';
import { MicButton, SoundButton, TalkBadge } from '../../kit/Voice';
import { ordinal } from '../../lib/format';
import { fail, win } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { useToast } from '../../state/toast';
import DashboardButton, { Dots } from '../../platform/DashboardButton';
import { tr } from '../../platform/language';
import Confetti from './Confetti';
import Finished from './Finished';
import Letters, { lettersWidth } from './Letters';
import { Star } from './Paper';
import { crowded, fitTitle } from './fit';
import { listNames } from './labels';
import { seatHelpers, useBingo } from './state';
import { INK, NOTE, PAPER } from './theme';

const { c, f } = PAPER;

/** B-I-N-G-O, crossed out one letter after the other. */
function Finish({ word, room }) {
  const [n, setN] = useState(reducedMotion() ? word.length : 0);
  useEffect(() => {
    if (n >= word.length) return undefined;
    const t = setTimeout(() => setN(n + 1), n ? 210 : 420);
    return () => clearTimeout(t);
  }, [n, word.length]);
  return <Letters word={word} count={n} size={Math.min(52, room / lettersWidth(word))} />;
}

export default function Final({ table }) {
  const { send } = useBingo();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const { match, me, local, solo } = table;
  const here = local || solo; // on this phone, so there is no room to go back to
  const { result, mode } = match;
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
      await send('bingo:again');
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };
  const leave = async () => {
    router.dismissTo('/hub');
    await send('bingo:leave').catch(() => {});
  };

  const names = listNames(winnerIds.map((id) => name(id)));
  const reason = here && result.reason === 'host' ? 'stopped' : result.reason;
  const title = !winnerIds.length ? tr('bingo.final.nobody') : winnerIds.length > 1 ? tr('common.win.many', { names }) : won ? tr('common.win.you') : tr('common.win.one', { names });
  // Others who got their last letter on the same number, but lost by the room's rule for that.
  const beaten = reason === 'bingo' ? result.standings.filter((r) => r.letters >= mode.letters.length && !winnerIds.includes(r.userId)) : [];
  const why = tr(winnerIds.length ? `bingo.why.${reason}` : 'bingo.why.none', { names, n: result.calls });
  const shown = (id) => (id === me && !local ? tr('common.youIn', { name: realName(id) }) : realName(id));
  const under = crowded(result.standings.map((r) => shown(r.userId)), Math.min(width, 720) - 155 - lettersWidth(mode.letters) * 19);
  const sheetW = Math.min(width - 60, winnerIds.length > 1 && width > 560 ? 240 : 290);
  const size = fitTitle(title, Math.min(width, 680) - 36, 38, winnerIds.length > 1 ? 27 : 19);

  return (
    <View style={{ flex: 1 }}>
      {winnerIds.length > 0 && <Confetti planes />}
      <Page
        maxWidth={680}
        contentStyle={{ paddingTop: 8, gap: 20 }}
        footer={(
          <>
            {isHost || !hostHere
              ? <Btn title={tr('common.playAgain')} icon={RotateCcw} size="lg" loading={busy} onPress={again} />
              : <T v="muted" style={{ textAlign: 'center' }}>{tr('common.playAgain.wait', { name: realName(table.hostId) })}</T>}
            {here
              ? <Btn title={solo ? tr('computer.change') : tr('common.changePlayers')} icon={SlidersHorizontal} variant="second" onPress={() => router.dismissTo(solo ? '/bingo/computer' : '/bingo/pass')} style={{ marginTop: 5, marginBottom: 5 }} />
              : <Btn title={tr('common.backHome')} icon={Dots} variant="second" onPress={leave} style={{ marginTop: 5, marginBottom: 5 }} />}
          </>
        )}
      >
        <Row style={{ justifyContent: 'space-between', marginBottom: -10 }}>
          {here ? <DashboardButton /> : <MicButton room={table} />}
          <SoundButton size={42} />
        </Row>

        <View style={{ alignItems: 'center', gap: 8 }}>
          {reason === 'bingo' && <Finish word={mode.letters} room={Math.min(width, 640) - 40} />}
          {winnerIds.length > 0 && (
            <Animated.View style={{ flexDirection: 'row', gap: 16, transform: [{ scale: land }] }}>
              {winnerIds.map((id) => (
                <View key={id}>
                  <Avatar name={realName(id)} size={winnerIds.length > 2 ? 62 : 84} ring={INK} />
                  <View style={{ position: 'absolute', right: -13, bottom: -7, transform: [{ rotate: '12deg' }] }}><Star size={39} /></View>
                </View>
              ))}
            </Animated.View>
          )}
          <Text style={[s.title, { fontSize: size, lineHeight: size * 1.3 }]}>{title}</Text>
          <T v="muted" style={{ textAlign: 'center' }}>{why}</T>
          {beaten.length > 0 && <T v="muted" style={{ textAlign: 'center' }}>{tr('bingo.final.beaten', { names: listNames(beaten.map((r) => name(r.userId))), why: tr(`bingo.tie.${table.config.tieRule}`, undefined, '') })}</T>}
        </View>

        <View style={s.facts}>
          {[[result.calls, tr(result.calls === 1 ? 'bingo.unit.called' : 'bingo.unit.calleds')], [result.rounds, tr(result.rounds === 1 ? 'common.unit.round' : 'common.unit.rounds')], [match.seats.length, tr('common.unit.players')]].map(([v, label], i) => (
            <View key={label} style={[s.fact, i > 0 && { borderLeftWidth: 1.5, borderLeftColor: c.line }]}><Text style={s.factV}>{v}</Text><T v="small" style={{ textAlign: 'center' }}>{label}</T></View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 26, paddingTop: 6 }}>
          {winnerIds.map((id, i) => match.sheets?.[id] && (
            <View key={id} style={{ alignItems: 'center', gap: 13 }}>
              <T v="h2" fit style={{ textAlign: 'center', maxWidth: sheetW + 24 }}>{tr('bingo.sheet', { you: id === me && !local, name: realName(id) })}</T>
              <Finished grid={match.sheets[id].grid} lines={match.sheets[id].lines} called={match.called} mode={mode} width={sheetW} fresh turn={i % 2 ? 1.2 : -1.2} />
            </View>
          ))}
        </View>

        <Panel style={{ paddingVertical: 7, gap: 0 }}>
          {result.standings.map((r, i) => (
            <View key={r.userId} style={[s.row, i > 0 && { borderTopWidth: 1.5, borderTopColor: '#cfe0ee' }]}>
              <Text style={[s.rank, r.rank === 1 && { color: INK }]}>{r.rank ?? '–'}</Text>
              <Avatar name={realName(r.userId)} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="bold" fit>{shown(r.userId)}</T>
                {under && !r.left
                  ? <Letters word={mode.letters} count={r.lines} size={16} small style={{ marginLeft: -3 }} />
                  : <T v="small" numberOfLines={1}>{r.left ? tr('common.leftMatch') : [tr('bingo.lines', { n: r.lines }), r.rank === 1 ? tr('common.winner') : r.rank && ordinal(r.rank)].filter(Boolean).join(', ')}</T>}
              </View>
              <TalkBadge userId={r.userId} size={24} />
              {under ? <T v="small">{tr('bingo.lines', { n: r.lines })}</T> : <Letters word={mode.letters} count={r.lines} size={19} small />}
            </View>
          ))}
        </Panel>
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: f.display, color: INK, textAlign: 'center' },
  facts: { flexDirection: 'row', paddingVertical: 10, ...PAPER.panel, backgroundColor: NOTE },
  fact: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  factV: { fontFamily: f.display, fontSize: 27, lineHeight: 34, color: INK },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rank: { width: 17, fontFamily: f.display, fontSize: 22, lineHeight: 29, color: c.faint, textAlign: 'center' },
});
