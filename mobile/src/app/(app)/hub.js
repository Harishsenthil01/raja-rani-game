import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, LogOut, Settings, UserRound, WifiOff } from 'lucide-react-native';
import { language, tr } from '../../platform/language';
import LanguageDropdown from '../../platform/language/LanguagePicker';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { SIZE, SPACE } from '../../lib/design';
import Fit from '../../lib/Fit';
import Text from '../../lib/Text';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { api } from '../../lib/api';
import { useArrive } from '../../lib/motion';
import { tap } from '../../lib/haptics';
import { Avatar, Btn, IconBtn, Notice, Page, Panel, Row, T, useKit } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import { Wordmark } from '../../platform/Brand';
import SignOutSheet from '../../platform/SignOutSheet';
import { useCurtain } from '../../platform/Curtain';
import { openGame } from '../../platform/open';
import { GAMES, isOn, lineOf, nameOf, playersOf } from '../../games/registry';

/** The dashboard: every game, any room you're still in, and your account. Rooms are made and joined inside each game. */
export default function Hub() {
  useLanguage();
  return <RetroScreen><Dashboard /></RetroScreen>;
}

function Dashboard() {
  const { user, meta, offline, reconnect } = useAuth();
  const curtain = useCurtain();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [rooms, setRooms] = useState({});
  const [leaving, setLeaving] = useState(false);

  const refresh = useCallback(() => {
    api('/me').then((me) => setRooms(me.rooms ?? { 'raja-rani': me.activeRoom })).catch(() => {});
  }, []);
  useFocusEffect(refresh);

  const enter = (game) => {
    if (!game.offline && !isOn(game, meta)) return toast(tr(meta ? 'account.game.off' : 'account.game.net', { game: nameOf(game) }), 'error');
    openGame(curtain, game);
  };

  const wide = width >= 760;
  return (
    <Page maxWidth={920} header={<Top user={user} />} contentStyle={{ paddingTop: 4 }}>
      {offline && <Notice icon={WifiOff} tone="bad" title={tr('common.offline')} text={tr('common.offline.rooms')} onPress={reconnect} />}

      <View style={wide && { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {GAMES.map((g, i) => (
          <View key={g.id} style={[wide ? { flexGrow: 1, flexBasis: '45%' } : i > 0 && { marginTop: 16 }]}>
            <Tile game={g} order={i} code={rooms[g.id]} on={isOn(g, meta)} offline={offline} known={!!meta} onPress={() => enter(g)} onResume={() => openGame(curtain, g, rooms[g.id])} />
          </View>
        ))}
      </View>

      <Panel>
        <Row gap={12}>
          <Avatar name={user.username} photo={user.photo} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bold" fit>{user.username}</T>
            <T v="small">{tr('account.one')}</T>
          </View>
          <IconBtn icon={LogOut} label={tr('account.signOut')} onPress={() => setLeaving(true)} />
        </Row>
        <Row>
          <Btn title={tr('account.profile')} icon={UserRound} variant="second" flex onPress={() => router.push('/account')} />
          <Btn title={tr('account.settings')} icon={Settings} variant="second" flex onPress={() => router.push('/settings')} />
        </Row>
      </Panel>
      <SignOutSheet open={leaving} onClose={() => setLeaving(false)} />
    </Page>
  );
}

function Top({ user }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const room = Math.min(width, 920) - 36 - 44 - 126 - 2 * 10; // next to the language and the profile picture
  return (
    <View style={[s.top, { paddingTop: insets.top }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm + 2, minHeight: SIZE.bar }}>
        <View style={{ flex: 1 }}><Wordmark height={Math.min(34, room / 5.5)} /></View>
        <LanguageDropdown />
        <Pressable onPress={() => { tap(); router.push('/account'); }} accessibilityRole="button" accessibilityLabel={tr('account.profile.title')} hitSlop={4}>
          <Avatar name={user.username} photo={user.photo} size={SIZE.icon} ring />
        </Pressable>
      </View>
      <T v="muted">{tr('account.hi', { name: user.username })}</T>
    </View>
  );
}

function Tile({ game, order, code, on, offline, known, onPress, onResume }) {
  const k = useKit();
  const a = useArrive(order * 90);
  const [press] = useState(() => new Animated.Value(1));
  const to = (v) => () => Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const { width } = useWindowDimensions();
  const { Poster } = game;
  const note = offline ? tr(game.offline ? 'account.tile.offline' : 'account.tile.net') : known && !on ? tr(game.offline ? 'account.tile.phone' : 'account.tile.off') : lineOf(game);
  const stacked = language() !== 'en' && width < 480; // their "Play now" is long, so it gets a line of its own
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { scale: press }] }}>
      <Pressable onPress={() => { tap(); onPress(); }} onPressIn={to(0.975)} onPressOut={to(1)} accessibilityRole="button" accessibilityLabel={`${tr('account.game.play', { game: nameOf(game) })}. ${playersOf(game)}`} style={[s.tile, { borderColor: k.c.line2 }]}>
        <View style={s.art}><Poster /></View>
        <View style={[s.foot, { backgroundColor: k.c.panel2 }, stacked && { flexDirection: 'column', alignItems: 'stretch', gap: 9 }]}>
          <View style={!stacked && { flex: 1 }}>
            {language() !== 'en' && <Text style={{ fontFamily: k.f.uiX, fontSize: 16.5, lineHeight: 25, color: k.c.accent }}>{nameOf(game)}</Text>}
            <Text style={{ fontFamily: k.f.uiBold, fontSize: 14, lineHeight: 19, color: k.c.text }}>{note}</Text>
            <Text style={{ fontFamily: k.f.ui, fontSize: 12.5, lineHeight: 18, color: k.c.muted }}>{playersOf(game)}</Text>
          </View>
          <View style={[s.go, { backgroundColor: k.c.accent }]}><Text style={{ fontFamily: k.f.uiX, fontSize: 13.5, color: k.c.accentInk }}>{tr('common.playNow')}</Text></View>
        </View>
      </Pressable>
      {!!code && !offline && (
        <Pressable onPress={() => { tap(); onResume(); }} accessibilityRole="button" accessibilityLabel={`${tr('account.room.in', { code })}. ${tr('account.room.back')}`} style={({ pressed }) => [s.resume, { backgroundColor: k.c.good }, pressed && { opacity: 0.8 }]}>
          <Text style={{ fontFamily: k.f.uiX, fontSize: 14, color: '#04231a', flex: 1 }}>{tr('account.room.in', { code })}</Text>
          <Fit style={{ fontFamily: k.f.num, fontSize: 17, color: '#04231a', flexShrink: 1 }} min={0.7}>{tr('account.room.back')}</Fit>
          <ArrowRight size={17} color="#04231a" strokeWidth={2.8} />
        </Pressable>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  top: { gap: SPACE.xs, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, width: '100%', maxWidth: 920, alignSelf: 'center' },
  tile: { borderRadius: 22, borderWidth: 1, overflow: 'hidden', backgroundColor: '#0b1a1d' },
  art: { height: 172, overflow: 'hidden' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingLeft: 16, paddingRight: 12 },
  go: { height: 38, paddingHorizontal: 15, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46, paddingHorizontal: 16, marginTop: 8, borderRadius: 16 },
});
