import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, CircleHelp, CloudOff, History, Layers, Play, SlidersHorizontal, Smartphone, WifiOff } from 'lucide-react-native';
import { Btn, CodeInput, Link, Notice, Page, Panel, Row, Sheet, T } from '../../../kit';
import { MiniCard } from '../../../games/wwe/Card';
import { Slab } from '../../../games/wwe/Arena';
import HowTo from '../../../games/wwe/HowTo';
import Resume from '../../../games/wwe/Resume';
import { HowSheet } from '../../../games/wwe/Sheets';
import { SAMPLES } from '../../../games/wwe/samples';
import { useWwe } from '../../../games/wwe/state';
import { ARENA } from '../../../games/wwe/theme';
import { gameById } from '../../../games/registry';
import DashboardButton from '../../../platform/DashboardButton';
import { activeMatch } from '../../../db/repo';
import { api } from '../../../lib/api';
import { cachedApi } from '../../../lib/cachedApi';
import { fail, success, tap } from '../../../lib/haptics';
import { useArrive, useDrift } from '../../../lib/motion';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';

const { c, f } = ARENA;

export default function WweHome() {
  const insets = useSafeAreaInsets();
  const { offline, meta, reconnect } = useAuth();
  const { table, connected, send, rules, game } = useWwe();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [unfinished, setUnfinished] = useState(null); // the round a match on this phone stopped at
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [how, setHow] = useState(false);
  const [moving, setMoving] = useState(null); // what to do after leaving the current room
  useFocusEffect(useCallback(() => {
    cachedApi('/stats').then((d) => setStats(d.games.wwe)).catch(() => {});
    activeMatch('wwe').then((m) => setUnfinished(m?.state.match.round ?? null)).catch(() => {});
  }, []));

  const go = async (what, event, payload) => {
    setBusy(what);
    try {
      const res = await send(event, payload);
      success();
      setCode('');
      router.push(`/wwe/room/${res.code}`);
    } catch (e) {
      fail();
      // A code from another game is an easy mistake, so say which game it belongs to.
      const other = what === 'join' ? await api(`/lobby/${code}`).then((r) => gameById(r.game)).catch(() => null) : null;
      toast(other && other.id !== 'wwe' ? `${code} is a ${other.name} room. Open ${other.name} from Retro Game to join it.` : e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const create = async () => {
    // The rules used last time, unless their card set has been deleted since.
    const sets = rules.setId ? await api('/wwe/sets').then((d) => d.sets).catch(() => null) : null;
    const config = sets && !sets.some((s) => s.id === rules.setId) ? { ...rules, setId: null } : rules;
    return go('create', 'wwe:create', { config });
  };
  const join = () => go('join', 'wwe:join', { code });
  // Starting something new means leaving the room you're in, so that is asked first.
  const guarded = (run) => () => (table && table.code !== code ? setMoving(() => run) : run());

  return (
    <Page contentStyle={{ paddingTop: insets.top + 8, gap: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <DashboardButton radius={11} />
        <Link title="How to play" icon={CircleHelp} onPress={() => setHow(true)} />
      </Row>

      <Hero />

      {offline && <Notice icon={WifiOff} tone="bad" title="You’re offline" text="Pass & Play works without internet. Online rooms come back with it. Tap to retry." onPress={reconnect} />}
      {!offline && !!meta && !game && <Notice icon={CloudOff} title="Online rooms aren’t on yet" text="They need the latest game server. Pass & Play works on this phone." />}
      {table && (
        <Resume
          title={{ playing: 'Your match is on', finished: 'Your match is over' }[table.status] ?? `Room ${table.code} is open`}
          text={{ playing: `Room ${table.code}, round ${table.match?.round}`, finished: 'See the result or play again' }[table.status] ?? `${table.players.length} of ${table.config.maxPlayers} players are in`}
          onPress={() => router.push(`/wwe/room/${table.code}`)}
        />
      )}

      <Pressable onPress={() => { tap(); router.push('/wwe/pass'); }} style={({ pressed }) => [s.pass, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel="Pass and Play on one phone">
        <View style={s.passIcon}><Smartphone size={22} color={c.goldInk} strokeWidth={2.3} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="h2">Pass & Play</T>
          <T v="small">{unfinished ? `Your match is waiting in round ${unfinished}` : 'One phone, 2–8 players, no internet'}</T>
        </View>
        <ChevronRight size={21} color={c.muted} />
      </Pressable>

      <Panel tone="strong">
        <Btn title="Create room" icon={Play} size="lg" loading={busy === 'create'} disabled={!connected || !game} onPress={guarded(create)} />
        <Link title="Set the rules first" icon={SlidersHorizontal} disabled={!connected || !game} onPress={guarded(() => router.push('/wwe/create'))} />
      </Panel>

      <Panel>
        <T v="h2">Join a room</T>
        <CodeInput value={code} onChange={setCode} onSubmit={() => code.length === 6 && guarded(join)()} />
        <Btn title="Join" variant="second" loading={busy === 'join'} disabled={code.length !== 6 || !connected} onPress={guarded(join)} />
      </Panel>

      <Row gap={10}>
        {[[Layers, 'Card manager', '/wwe/sets'], [History, 'Match history', '/wwe/history']].map(([Icon, label, to]) => (
          <Pressable key={to} onPress={() => { tap(); router.push(to); }} style={({ pressed }) => [s.tile, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={label}>
            <Icon size={23} color={c.accent} strokeWidth={2.2} />
            <Text style={{ fontFamily: f.uiBold, fontSize: 14.5, color: c.text }}>{label}</Text>
          </Pressable>
        ))}
      </Row>

      {stats?.played > 0 && (
        <View style={s.stats}>
          {[['Matches', stats.played], ['Titles', stats.wins], ['Win rate', `${stats.winRate}%`]].map(([label, v], i) => (
            <View key={label} style={[{ flex: 1, alignItems: 'center' }, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.line }]}>
              <Text style={{ fontFamily: f.num, fontSize: 28, lineHeight: 31, color: i === 1 ? c.gold : c.text }}>{v}</Text>
              <T v="small">{label}</T>
            </View>
          ))}
        </View>
      )}

      <Panel>
        <T v="h2">How to play</T>
        <HowTo />
      </Panel>

      <HowSheet open={how} onClose={() => setHow(false)} />
      <Sheet open={!!moving} onClose={() => setMoving(null)} title={`Leave room ${table?.code ?? ''}?`}>
        <T v="muted">{table?.status === 'playing' ? 'You’re still in a match. Leaving puts your cards in the pot.' : 'You’re still in that room. Starting something new takes you out of it.'}</T>
        <Row>
          <Btn title="Go back in" variant="second" flex onPress={() => { setMoving(null); router.push(`/wwe/room/${table.code}`); }} />
          <Btn title="Leave it" flex onPress={async () => { const run = moving; setMoving(null); await send('wwe:leave').catch(() => {}); run(); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const FAN = [[1, -26, -104, 30, 0.8], [0, -13, -58, 9, 0.92], [3, 26, 104, 30, 0.8], [4, 13, 58, 9, 0.92], [2, 0, 0, 0, 1.06]];

/** The title over a hand of cards. */
function Hero() {
  const { width } = useWindowDimensions();
  const a = useDrift(2600);
  const enter = useArrive(60);
  const w = Math.min(118, width * 0.27);
  return (
    <View style={{ alignItems: 'center', gap: 4 }} accessible accessibilityRole="header" accessibilityLabel="WWE Cards">
      <View style={{ height: w * 1.46 + 46, width: '100%', alignItems: 'center' }}>
        {FAN.map(([i, turn, x, y, k]) => (
          <Animated.View key={i} style={{ position: 'absolute', top: 8, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [0, (x * w) / 100] }) }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [y + 3, y - 3] }) }, { rotate: enter.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${turn}deg`] }) }, { scale: k }] }}>
            <MiniCard card={SAMPLES[i]} width={w} />
          </Animated.View>
        ))}
      </View>
      <Row gap={2} style={{ marginTop: -4 }}>
        <Text style={s.wwe}>WWE</Text>
        <Slab size={38}>Cards</Slab>
      </Row>
    </View>
  );
}

const s = StyleSheet.create({
  wwe: { fontFamily: f.display, fontSize: 60, lineHeight: 62, color: '#fff', paddingHorizontal: 6 },
  pass: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 12, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(247,201,72,0.45)', backgroundColor: c.panel },
  passIcon: { width: 42, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 14, borderRadius: 13, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  stats: { flexDirection: 'row', paddingVertical: 11, borderRadius: 13, backgroundColor: c.panel, borderWidth: 1, borderColor: c.line },
});
