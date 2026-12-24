import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, ScrollText, Trophy } from 'lucide-react-native';
import { cachedApi } from '../../../lib/cachedApi';
import { Empty, Page, Panel, Spinner, T } from '../../../components/ui';
import { dateTime, money, ordinal } from '../../../lib/format';
import { C, F } from '../../../lib/theme';

export default function HistoryScreen() {
  const [games, setGames] = useState(null);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    cachedApi('/history').then((d) => { setGames(d.games); setError(''); }).catch((e) => setError(e.message));
  }, []));
  return (
    <Page tabs>
      <T v="display" style={{ marginTop: 54, color: C.gold2 }}>History</T>
      {!games && !error && <View style={{ height: 200 }}><Spinner /></View>}
      {!!error && <T v="small" style={{ color: C.bad }}>{error}</T>}
      {games?.length === 0 && (
        <Panel><Empty icon={ScrollText} title="No games yet"><T v="muted" style={{ textAlign: 'center' }}>Finished rounds show up here with every player’s money.</T></Empty></Panel>
      )}
      {games?.map((g) => (
        <Pressable key={g.id} onPress={() => router.push(`/game/${g.id}`)}>
          <Panel style={s.row}>
            <View style={[s.medal, g.my_rank === 1 && { backgroundColor: C.gold2 }]}>
              {g.my_rank === 1 ? <Trophy size={18} color={C.goldInk} /> : <Text style={s.medalText}>{g.my_rank ?? '–'}</Text>}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="bold">{g.my_rank ? `${ordinal(g.my_rank)} of ${g.player_count}` : 'Unfinished'} · <Text style={{ color: C.gold2 }}>{money(g.my_total)}</Text></T>
              <T v="small">{dateTime(g.started_at)} · room {g.room_code}</T>
              <T v="small">{g.rounds_played}/{g.total_rounds} rounds{g.winner_name ? ` · winner ${g.winner_name} (${money(g.winner_total)})` : ''}</T>
            </View>
            <ChevronRight size={18} color={C.faint} />
          </Panel>
        </Pressable>
      ))}
    </Page>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  medal: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(120,80,190,0.5)', alignItems: 'center', justifyContent: 'center' },
  medalText: { fontFamily: F.num, fontSize: 18, color: C.text },
});
