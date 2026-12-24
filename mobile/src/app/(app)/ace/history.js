import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Spade, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Notice, Page, Spinner, T } from '../../../kit';
import { CLUB, INK, IVORY } from '../../../games/ace/theme';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime, ordinal, plural } from '../../../lib/format';
import { tap } from '../../../lib/haptics';

const { c, f } = CLUB;

/** Every Ace in Cards match this player finished, newest first. */
export default function AceHistory() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { cachedApi('/ace/history').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);
  if (!data) return <Page header={<Header title="Previous games" />}>{error ? <Empty icon={WifiOff} title="Can’t load your games" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
  return (
    <Page scroll={false} header={<Header title="Previous games" sub={data.matches.length ? (data.matches.length === 1 ? '1 match' : `Your last ${data.matches.length} matches`) : undefined} />}>
      <FlatList
        data={data.matches}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 11 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={data.offlineAt ? <Notice icon={WifiOff} title="You’re offline" text={`Saved ${dateTime(data.offlineAt)}`} /> : null}
        ListEmptyComponent={<Empty icon={Spade} title="No games yet" text="Finish a match and it shows up here, with every round and its penalty card." />}
        renderItem={({ item: m }) => {
          const won = m.my_rank === 1;
          const shared = won && !m.winner_name;
          return (
            <Pressable onPress={() => { tap(); router.push(`/ace/match/${m.id}`); }} accessibilityRole="button" style={({ pressed }) => [s.row, won && s.won, pressed && { opacity: 0.75 }]}>
              <View style={s.place}><Text style={[s.placeT, won && { color: '#c3172b' }]}>{m.my_rank ? ordinal(m.my_rank) : '–'}</Text></View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <T v="h2" fit min={0.5}>{shared ? 'Shared win' : won ? 'You won' : m.winner_name ? `${m.winner_name} won` : 'A shared win'}</T>
                <T v="small" numberOfLines={1}>{plural(m.player_count, 'player')}, {plural(m.rounds ?? 0, 'round')}</T>
                <T v="small" style={{ color: c.faint }}>{dateTime(m.started_at)}</T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 1 }}><Text style={s.count}>{m.my_score ?? 0}</Text><T v="small">{m.my_score === 1 ? 'penalty' : 'penalties'}</T></View>
              <ChevronRight size={19} color={c.faint} />
            </Pressable>
          );
        }}
      />
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, ...CLUB.panel, borderColor: c.line, backgroundColor: c.panel },
  won: { borderColor: c.line2, backgroundColor: c.panel2 },
  place: { width: 42, height: 58, borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: IVORY },
  placeT: { fontFamily: f.display, fontSize: 18, lineHeight: 24, color: INK },
  count: { fontFamily: f.display, fontSize: 23, lineHeight: 28, color: c.text },
});
