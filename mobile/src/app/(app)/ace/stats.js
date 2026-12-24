import { useCallback, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Notice, Page, Panel, Spinner, T } from '../../../kit';
import { Inlay } from '../../../games/ace/Deco';
import { MiniCard } from '../../../games/ace/PlayingCard';
import { cardName } from '../../../games/ace/labels';
import { SEQUENCE } from '../../../games/ace/local/penalty';
import { CLUB } from '../../../games/ace/theme';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime } from '../../../lib/format';

const { c, f } = CLUB;

/** Everything this player has done in Ace in Cards, and which of the 52 penalty cards they have been given. */
export default function AceStats() {
  const { width } = useWindowDimensions();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { cachedApi('/ace/stats').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);
  if (!data) return <Page header={<Header title="Statistics" />}>{error ? <Empty icon={WifiOff} title="Can’t load your statistics" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
  const { stats: x } = data;
  const inner = Math.min(width, 640) - 32 - 34;
  const across = 8;
  const w = Math.min(34, (inner - (across - 1) * 7) / across);
  const kinds = Object.keys(x.collected).length;
  return (
    <Page header={<Header title="Statistics" sub="Your online matches" />}>
      {data.offlineAt && <Notice icon={WifiOff} title="You’re offline" text={`Saved ${dateTime(data.offlineAt)}`} />}
      <View style={s.big}>
        {[['Matches', x.played], ['Won', x.wins], ['Win rate', `${x.winRate}%`]].map(([label, v], i) => (
          <View key={label} style={[{ flex: 1, alignItems: 'center' }, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.line2 }]}><Text style={s.v}>{v}</Text><T v="small">{label}</T></View>
        ))}
      </View>
      <Panel style={{ gap: 0, paddingVertical: 8 }}>
        <Inlay />
        {[['Rounds played', x.rounds], ['Rounds won', x.roundsWon], ['Rounds lost', x.roundsLost], ['Matches without a penalty card', x.clean], ['Times you cut', x.cuts], ['Piles you had to take', x.piles], ['Cards taken that way', x.taken], ['Most cards held at once', x.most]].map(([label, v], i) => (
          <View key={label} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}><T v="body" style={{ flex: 1 }}>{label}</T><Text style={s.n}>{v}</Text></View>
        ))}
      </Panel>
      <Panel>
        <View><T v="h2">Your penalty cards</T><T v="small">{kinds ? `You have been given ${kinds} of the 52.` : 'None yet. Every one you are given shows up here.'}</T></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: (inner - across * w) / (across - 1), rowGap: 11 }}>
          {SEQUENCE.map((card) => {
            const n = x.collected[card] ?? 0;
            return (
              <View key={card} style={{ width: w - 0.01, alignItems: 'center', opacity: n ? 1 : 0.26 }} accessible accessibilityLabel={`${cardName(card)}: ${n}`}>
                <MiniCard card={card} w={w * 0.94} />
                {n > 1 && <Text style={s.times} allowFontScaling={false}>×{n}</Text>}
              </View>
            );
          })}
        </View>
      </Panel>
    </Page>
  );
}

const s = StyleSheet.create({
  big: { flexDirection: 'row', paddingVertical: 11, borderRadius: 11, borderWidth: 1, borderColor: c.line2, backgroundColor: c.panel2 },
  v: { fontFamily: f.display, fontSize: 30, lineHeight: 38, color: '#fffaf0' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  n: { fontFamily: f.display, fontSize: 19, lineHeight: 25, color: '#fffaf0' },
  times: { position: 'absolute', right: -7, bottom: -7, overflow: 'hidden', paddingHorizontal: 4, borderRadius: 5, backgroundColor: '#c3172b', fontFamily: f.uiX, fontSize: 11, lineHeight: 16, color: '#fff' },
});
