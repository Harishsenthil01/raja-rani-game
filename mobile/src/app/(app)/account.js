import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LogOut, Pencil, Settings } from 'lucide-react-native';
import { said, tr, word } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import Text from '../../lib/Text';
import { useAuth } from '../../state/auth';
import Fit from '../../lib/Fit';
import { cachedApi } from '../../lib/cachedApi';
import { shortDate } from '../../lib/format';
import { Avatar, Btn, Header, IconBtn, Page, Panel, Row, T, useKit } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import RenameSheet from '../../platform/RenameSheet';
import SignOutSheet from '../../platform/SignOutSheet';
import { useCurtain } from '../../platform/Curtain';
import { openGame } from '../../platform/open';
import { GAMES, isOn, nameOf } from '../../games/registry';

/** One profile for every game: the player, and how they're doing in each. */
export default function Account() {
  useLanguage();
  return <RetroScreen><Profile /></RetroScreen>;
}

function Profile() {
  const k = useKit();
  const { user, meta, offline } = useAuth();
  const curtain = useCurtain();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useFocusEffect(useCallback(() => {
    cachedApi('/stats').then((d) => { setStats(d.games); setError(''); })
      // A server from before Retro Game only knows Raja Rani's own profile.
      .catch(() => cachedApi('/profile').then(({ stats: r }) => setStats({ 'raja-rani': { played: r.games, wins: r.wins, winRate: r.win_rate, details: [] } })))
      .catch((e) => setError(e.message));
  }, []));

  return (
    <Page header={<Header title={tr('account.profile.title')} right={<IconBtn icon={Settings} label={tr('account.settings')} onPress={() => router.push('/settings')} />} />}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <Avatar name={user.username} photo={user.photo} size={88} ring />
        <Pressable onPress={() => setEditing(true)} style={s.name} accessibilityRole="button" accessibilityLabel={tr('account.rename.title')} hitSlop={8}>
          <Fit style={{ fontFamily: k.f.uiX, fontSize: 25, color: k.c.text, flexShrink: 1 }} min={0.5}>{user.username}</Fit>
          <Pencil size={17} color={k.c.accent} />
        </Pressable>
        {!!user.createdAt && <T v="small">{tr('account.since', { date: shortDate(user.createdAt) })}</T>}
      </View>
      {!!error && !stats && <T v="muted" style={{ textAlign: 'center' }}>{error}</T>}

      {GAMES.filter((g) => stats?.[g.id]).map((g) => {
        const r = stats[g.id];
        return (
          <Panel key={g.id} style={{ gap: 14 }}>
            <Row>
              <View style={{ width: 5, height: 24, borderRadius: 3, backgroundColor: g.accent }} />
              <T v="h2" style={{ flex: 1 }}>{nameOf(g)}</T>
              {!offline && isOn(g, meta) && <Btn title={tr('raja.tab.play')} size="sm" variant="second" label={tr('account.game.play', { game: nameOf(g) })} onPress={() => openGame(curtain, g)} />}
            </Row>
            <View style={[s.big, { backgroundColor: k.c.well }]}>
              {[[tr('common.stat.played'), r.played], [tr('common.stat.won'), r.wins], [tr('common.stat.rate'), `${r.winRate}%`]].map(([label, v], i) => (
                <View key={label} style={[s.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: k.c.line }]}>
                  <Text style={{ fontFamily: k.f.display, fontSize: 30, lineHeight: 33, color: k.c.text }}>{v}</Text>
                  <T v="small">{label}</T>
                </View>
              ))}
            </View>
            {r.played > 0 && r.details.length > 0 && (
              <View>
                {r.details.map((d, i) => (
                  <View key={d.label} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
                    <T v="muted" style={{ flex: 1 }}>{said(d.label)}</T>
                    <T v="bold">{said(word(String(d.value)))}</T>
                  </View>
                ))}
              </View>
            )}
            {r.played === 0 && <T v="small">{tr('account.none')}</T>}
          </Panel>
        );
      })}

      <Btn title={tr('account.signOut')} icon={LogOut} variant="danger" onPress={() => setLeaving(true)} />
      <SignOutSheet open={leaving} onClose={() => setLeaving(false)} />
      <RenameSheet open={editing} onClose={() => setEditing(false)} />
    </Page>
  );
}

const s = StyleSheet.create({
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '90%' },
  big: { flexDirection: 'row', borderRadius: 14, paddingVertical: 12 },
  stat: { flex: 1, alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
});
