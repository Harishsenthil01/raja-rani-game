import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { LogOut, Server } from 'lucide-react-native';
import { useAuth } from '../../../state/auth';
import { showServer } from '../../../lib/api';
import { cachedApi } from '../../../lib/cachedApi';
import { Btn, Page, Panel, Row, T } from '../../../components/ui';
import PlayerCard from '../../../components/PlayerCard';
import ServerSheet from '../../../components/ServerSheet';
import { RoleChip } from '../../../components/RoleCard';
import { money, plural, shortDate } from '../../../lib/format';
import { C, F } from '../../../lib/theme';

export default function Profile() {
  const { logout, meta, server } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editServer, setEditServer] = useState(false);
  useFocusEffect(useCallback(() => { cachedApi('/profile').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, []));
  const s = data?.stats;
  const roles = new Map((meta?.defaultConfig.roles ?? []).map((r) => [r.name.toLowerCase(), r]));
  const maxTimes = Math.max(1, ...(s?.roles ?? []).map((r) => r.times));
  const accuracy = s && s.correct + s.wrong > 0 ? Math.round((s.correct / (s.correct + s.wrong)) * 100) : null;
  return (
    <Page tabs>
      <View style={{ height: 50 }} />
      <PlayerCard stats={s} big />
      {!!error && !data && <T v="small" style={{ color: C.bad, textAlign: 'center' }}>{error}</T>}
      {data && <T v="small" style={{ textAlign: 'center' }}>Playing since {shortDate(data.user.createdAt)}</T>}
      {s && (
        <>
          <View style={st.grid}>
            {[['Rounds', s.rounds], ['Best game', money(s.best_game)], ['Best round', money(s.best_round)], ['Guess accuracy', accuracy === null ? '–' : `${accuracy}%`]].map(([k, v]) => (
              <View key={k} style={st.cell}>
                <Panel style={st.tile}>
                  <Text style={st.tileValue} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
                  <T v="label" style={{ fontSize: 11 }}>{k}</T>
                </Panel>
              </View>
            ))}
          </View>
          <Panel>
            <T v="h2" style={{ marginBottom: 10 }}>Roles you get</T>
            {s.roles.length === 0 ? <T v="muted">Play a round to see which roles you get most.</T> : s.roles.map((r) => (
              <Row key={r.role_name} style={{ marginBottom: 8 }}>
                <View style={{ width: 108 }}><RoleChip role={roles.get(r.role_name.toLowerCase()) ?? { name: r.role_name, color: 'violet', icon: 'star' }} small /></View>
                <View style={st.barTrack}><View style={[st.bar, { width: `${(r.times / maxTimes) * 100}%` }]} /></View>
                <Text style={st.times}>{r.times}×</Text>
              </Row>
            ))}
            <T v="small" style={{ marginTop: 6 }}>{plural(s.correct, 'right guess', 'right guesses')}, {s.wrong} wrong{s.penalties ? ` · ${money(s.penalties)} in penalties` : ''}</T>
          </Panel>
        </>
      )}
      {showServer && <Panel>
        <Row gap={8}><Server size={16} color={C.gold2} /><T v="bold" style={{ flex: 1 }} numberOfLines={1}>{server.replace(/^https?:\/\//, '')}</T></Row>
        <Btn title="Change server" variant="ghost" size="sm" style={{ marginTop: 10 }} onPress={() => setEditServer(true)} />
      </Panel>}
      <Btn title="Sign out" icon={LogOut} variant="danger" onPress={logout} />
      {showServer && <ServerSheet open={editServer} onClose={() => setEditServer(false)} />}
    </Page>
  );
}
const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexGrow: 1, flexBasis: '40%' },
  tile: { alignItems: 'center', gap: 4, padding: 14 },
  tileValue: { fontFamily: F.num, fontSize: 26, color: C.gold2 },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: C.well, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 5, backgroundColor: C.gold },
  times: { width: 34, textAlign: 'right', fontFamily: F.num, fontSize: 16, color: C.text },
});
