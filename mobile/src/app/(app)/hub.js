import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, LogOut, UserRound, WifiOff } from 'lucide-react-native';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { api } from '../../lib/api';
import { useArrive } from '../../lib/motion';
import { tap } from '../../lib/haptics';
import { Avatar, Btn, Notice, Page, Panel, Row, T, useKit } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import { Wordmark } from '../../platform/Brand';
import SignOutSheet from '../../platform/SignOutSheet';
import { useCurtain } from '../../platform/Curtain';
import { openGame } from '../../platform/open';
import { GAMES, isOn } from '../../games/registry';

/** The dashboard: every game, any room you're still in, and your account. Rooms are made and joined inside each game. */
export default function Hub() {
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
    if (!game.offline && !isOn(game, meta)) return toast(meta ? `${game.name} isn’t switched on yet. It needs the latest game server.` : `${game.name} needs internet.`, 'error');
    openGame(curtain, game);
  };

  const wide = width >= 760;
  return (
    <Page maxWidth={920} header={<Top name={user.username} />} contentStyle={{ paddingTop: 4 }}>
      {offline && <Notice icon={WifiOff} tone="bad" title="You’re offline" text="Games you can play on one phone still work. Online rooms come back with your internet. Tap to retry." onPress={reconnect} />}

      <View style={wide && { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {GAMES.map((g, i) => (
          <View key={g.id} style={[wide ? { flexGrow: 1, flexBasis: '45%' } : i > 0 && { marginTop: 16 }]}>
            <Tile game={g} order={i} code={rooms[g.id]} on={isOn(g, meta)} offline={offline} known={!!meta} onPress={() => enter(g)} onResume={() => openGame(curtain, g, rooms[g.id])} />
          </View>
        ))}
      </View>

      <Panel>
        <Row gap={12}>
          <Avatar name={user.username} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bold" fit>{user.username}</T>
            <T v="small">One account for every game</T>
          </View>
        </Row>
        <Row>
          <Btn title="Profile" icon={UserRound} variant="second" flex onPress={() => router.push('/account')} />
          <Btn title="Sign out" icon={LogOut} variant="ghost" flex onPress={() => setLeaving(true)} />
        </Row>
      </Panel>
      <SignOutSheet open={leaving} onClose={() => setLeaving(false)} />
    </Page>
  );
}

function Top({ name }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.top, { paddingTop: insets.top + 14 }]}>
      <View style={{ flex: 1, gap: 8 }}>
        <Wordmark height={34} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 }}><T v="muted">{`Hi ${name},`}</T><T v="muted">what are we playing?</T></View>
      </View>
      <Pressable onPress={() => { tap(); router.push('/account'); }} accessibilityRole="button" accessibilityLabel="Your profile" hitSlop={6}>
        <Avatar name={name} size={46} ring />
      </Pressable>
    </View>
  );
}

function Tile({ game, order, code, on, offline, known, onPress, onResume }) {
  const k = useKit();
  const a = useArrive(order * 90);
  const [press] = useState(() => new Animated.Value(1));
  const to = (v) => () => Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const { Poster } = game;
  const note = offline ? (game.offline ? 'Plays on one phone while you’re offline' : 'Needs internet') : known && !on ? (game.offline ? 'Plays on one phone for now' : 'Not switched on yet') : game.line;
  return (
    <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { scale: press }] }}>
      <Pressable onPress={() => { tap(); onPress(); }} onPressIn={to(0.975)} onPressOut={to(1)} accessibilityRole="button" accessibilityLabel={`Play ${game.name}. ${game.players}`} style={[s.tile, { borderColor: k.c.line2 }]}>
        <View style={s.art}><Poster /></View>
        <View style={[s.foot, { backgroundColor: k.c.panel2 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: k.f.uiBold, fontSize: 14, lineHeight: 18, color: k.c.text }} numberOfLines={3}>{note}</Text>
            <Text style={{ fontFamily: k.f.ui, fontSize: 12.5, color: k.c.muted }}>{game.players}</Text>
          </View>
          <View style={[s.go, { backgroundColor: k.c.accent }]}><Text style={{ fontFamily: k.f.uiX, fontSize: 13.5, color: k.c.accentInk }}>Play now</Text></View>
        </View>
      </Pressable>
      {!!code && !offline && (
        <Pressable onPress={() => { tap(); onResume(); }} accessibilityRole="button" accessibilityLabel={`Back to room ${code}`} style={({ pressed }) => [s.resume, { backgroundColor: k.c.good }, pressed && { opacity: 0.8 }]}>
          <Text style={{ fontFamily: k.f.uiX, fontSize: 14, color: '#04231a', flex: 1 }}>You’re in room {code}</Text>
          <Text style={{ fontFamily: k.f.num, fontSize: 17, color: '#04231a' }}>Go back in</Text>
          <ArrowRight size={17} color="#04231a" strokeWidth={2.8} />
        </Pressable>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingBottom: 14, width: '100%', maxWidth: 920, alignSelf: 'center' },
  tile: { borderRadius: 22, borderWidth: 1, overflow: 'hidden', backgroundColor: '#0b1a1d' },
  art: { height: 172, overflow: 'hidden' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingLeft: 16, paddingRight: 12 },
  go: { height: 38, paddingHorizontal: 15, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46, paddingHorizontal: 16, marginTop: 8, borderRadius: 16 },
});
