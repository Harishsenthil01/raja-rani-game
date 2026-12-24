import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Swords, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Notice, Page, Spinner, T } from '../../../kit';
import { plural } from '../../../games/wwe/format';
import { ARENA } from '../../../games/wwe/theme';
import Fit from '../../../lib/Fit';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime, ordinal } from '../../../lib/format';
import { tap } from '../../../lib/haptics';

const { c, f } = ARENA;

/** Every WWE Cards match this player finished, newest first. */
export default function WweHistory() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { cachedApi('/wwe/history').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);
  if (!data) return <Page header={<Header title="Match history" />}>{error ? <Empty icon={WifiOff} title="Can’t load your matches" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
  return (
    <Page scroll={false} header={<Header title="Match history" sub={data.matches.length ? (data.matches.length === 1 ? '1 match' : `Your last ${data.matches.length} matches`) : undefined} />}>
      <FlatList
        data={data.matches}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 10 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={data.offlineAt ? <Notice icon={WifiOff} title="You’re offline" text={`Saved ${dateTime(data.offlineAt)}`} /> : null}
        ListEmptyComponent={<Empty icon={Swords} title="No matches yet" text="Finish a match and it shows up here, with every round." />}
        renderItem={({ item: m }) => {
          const won = m.my_rank === 1;
          const shared = won && !m.winner_name;
          return (
            <Pressable onPress={() => { tap(); router.push(`/wwe/match/${m.id}`); }} accessibilityRole="button" style={({ pressed }) => [s.row, won && { borderColor: 'rgba(247,201,72,0.5)' }, pressed && { opacity: 0.75 }]}>
              <View style={[s.place, won && { backgroundColor: c.gold }]}><Text style={[s.placeT, won && { color: c.goldInk }]}>{m.my_rank ? ordinal(m.my_rank) : '–'}</Text></View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Fit style={s.title} min={0.5}>{shared ? 'Shared the title' : won ? 'Champion' : `${m.winner_name ?? 'Nobody'} won`}</Fit>
                <T v="small" numberOfLines={2}>{m.settings?.set?.name ?? 'Cards'}, {plural(m.player_count, 'player')}, {plural(m.rounds, 'round')}</T>
                <T v="small" style={{ color: c.faint }}>{dateTime(m.started_at)}</T>
              </View>
              <View style={{ alignItems: 'flex-end' }}><Text style={[s.cards, won && { color: c.gold }]}>{m.my_score ?? 0}</Text><T v="small">{m.my_score === 1 ? 'card' : 'cards'}</T></View>
              <ChevronRight size={19} color={c.faint} />
            </Pressable>
          );
        }}
      />
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 13, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  place: { width: 46, height: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  placeT: { fontFamily: f.num, fontSize: 21, color: c.text },
  title: { fontFamily: f.display, fontSize: 21, lineHeight: 24, color: c.text, textTransform: 'uppercase' },
  cards: { fontFamily: f.num, fontSize: 25, lineHeight: 27, color: c.text },
});
