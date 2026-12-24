import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Grid3x3, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Notice, Page, Spinner, T } from '../../../kit';
import Letters from '../../../games/bingo/Letters';
import { fitTitle } from '../../../games/bingo/fit';
import { INK, NOTE, PAPER } from '../../../games/bingo/theme';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime, ordinal, plural } from '../../../lib/format';
import { tap } from '../../../lib/haptics';

const { c, f } = PAPER;

const titleOf = (m) => (m.my_rank === 1 ? (m.winner_name ? 'You won' : 'Shared win') : m.winner_name ? `${m.winner_name} won` : m.result?.winnerIds?.length ? 'A shared win' : 'Nobody won');

/** Every Paper Bingo match this player finished, newest first. */
export default function BingoHistory() {
  const { width } = useWindowDimensions();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { cachedApi('/bingo/history').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);
  if (!data) return <Page header={<Header title="Match history" />}>{error ? <Empty icon={WifiOff} title="Can’t load your matches" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
  // The letters go under the words when a title would come out too small beside them.
  const under = data.matches.some((m) => fitTitle(titleOf(m), width - 258, 21, 1) < 14);
  return (
    <Page scroll={false} header={<Header title="Match history" sub={data.matches.length ? (data.matches.length === 1 ? '1 match' : `Your last ${data.matches.length} matches`) : undefined} />}>
      <FlatList
        data={data.matches}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 12 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={data.offlineAt ? <Notice icon={WifiOff} title="You’re offline" text={`Saved ${dateTime(data.offlineAt)}`} /> : null}
        ListEmptyComponent={<Empty icon={Grid3x3} title="No matches yet" text="Finish a match and it shows up here, with every call." />}
        renderItem={({ item: m }) => {
          const won = m.my_rank === 1;
          return (
            <Pressable onPress={() => { tap(); router.push(`/bingo/match/${m.id}`); }} accessibilityRole="button" style={({ pressed }) => [s.row, won && { backgroundColor: '#fff6cf' }, pressed && { opacity: 0.75 }]}>
              <View style={[s.place, won && { backgroundColor: NOTE }]}><Text style={s.placeT}>{m.my_rank ? ordinal(m.my_rank) : '–'}</Text></View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <T v="h2" fit>{titleOf(m)}</T>
                <T v="small" numberOfLines={2}>{[m.settings?.config?.name, plural(m.player_count, 'player'), plural(m.result?.calls ?? 0, 'number')].filter(Boolean).join(', ')}</T>
                <T v="small" style={{ color: c.faint }}>{dateTime(m.started_at)}</T>
                {under && <Letters count={m.my_score ?? 0} size={16} small style={{ marginLeft: -3 }} />}
              </View>
              {!under && <Letters count={m.my_score ?? 0} size={16} small />}
              <ChevronRight size={19} color={c.faint} />
            </Pressable>
          );
        }}
      />
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, ...PAPER.panel, backgroundColor: c.panel },
  place: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', borderWidth: 1.6, borderColor: INK },
  placeT: { fontFamily: f.display, fontSize: 17, lineHeight: 23, color: INK },
});
