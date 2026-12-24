import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, CircleHelp, CloudOff, History, Plus, Smartphone, WifiOff } from 'lucide-react-native';
import { Btn, CodeInput, Link, Notice, Page, Panel, Row, Sheet, T } from '../../../kit';
import HowTo from '../../../games/bingo/HowTo';
import { Pencil, Star, StickyNote, Tape } from '../../../games/bingo/Paper';
import Resume from '../../../games/bingo/Resume';
import { HowSheet } from '../../../games/bingo/Sheets';
import { useBingo } from '../../../games/bingo/state';
import { INK, NOTE, PAPER, crayon } from '../../../games/bingo/theme';
import { gameById } from '../../../games/registry';
import DashboardButton from '../../../platform/DashboardButton';
import { activeMatch } from '../../../db/repo';
import { api } from '../../../lib/api';
import { cachedApi } from '../../../lib/cachedApi';
import { fail, success, tap } from '../../../lib/haptics';
import { useArrive, useDrift } from '../../../lib/motion';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';

const { c, f } = PAPER;

export default function BingoHome() {
  const insets = useSafeAreaInsets();
  const { offline, meta, reconnect } = useAuth();
  const { table, connected, send, game } = useBingo();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [unfinished, setUnfinished] = useState(null); // the round a match on this phone stopped at
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [how, setHow] = useState(false);
  const [moving, setMoving] = useState(null); // what to do after leaving the current room
  useFocusEffect(useCallback(() => {
    cachedApi('/stats').then((d) => setStats(d.games.bingo)).catch(() => {});
    activeMatch('bingo').then((m) => setUnfinished(m?.state.match.round ?? null)).catch(() => {});
  }, []));

  const join = async () => {
    setBusy(true);
    try {
      const res = await send('bingo:join', { code });
      success();
      setCode('');
      router.push(`/bingo/room/${res.code}`);
    } catch (e) {
      fail();
      // A code from another game is an easy mistake, so say which game it belongs to.
      const other = await api(`/lobby/${code}`).then((r) => gameById(r.game)).catch(() => null);
      toast(other && other.id !== 'bingo' ? `${code} is a ${other.name} room. Open ${other.name} from Retro Game to join it.` : e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  // Starting something new means leaving the room you're in, so that is asked first.
  const guarded = (run) => () => (table && table.code !== code ? setMoving(() => run) : run());

  return (
    <Page contentStyle={{ paddingTop: insets.top + 8, gap: 16 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <DashboardButton color={INK} border={c.line2} background="#ffffff" radius={13} />
        <Link title="How to play" icon={CircleHelp} onPress={() => setHow(true)} />
      </Row>

      <Hero />

      {offline && <Notice icon={WifiOff} tone="bad" title="You’re offline" text="Pass & Play works without internet. Online rooms come back with it. Tap to retry." onPress={reconnect} />}
      {!offline && !!meta && !game && <Notice icon={CloudOff} title="Online rooms aren’t on yet" text="They need the latest game server. Pass & Play works on this phone." />}
      {table && (
        <Resume
          title={{ playing: 'Your match is on', finished: 'Your match is over' }[table.status] ?? `Room ${table.code} is open`}
          text={{ playing: `Room ${table.code}, round ${table.match?.round}`, finished: 'See the result or play again' }[table.status] ?? `${table.players.length} of ${table.config.maxPlayers} players are in`}
          onPress={() => router.push(`/bingo/room/${table.code}`)}
        />
      )}

      <Panel tone="strong" style={{ paddingBottom: 21 }}>
        <Tape w={72} turn={4} style={{ top: -12, right: 26 }} />
        <T v="h2">Play with friends</T>
        <T v="muted" style={{ color: INK }}>Everyone on their own phone, anywhere.</T>
        <Btn title="Create room" icon={Plus} size="lg" disabled={!connected || !game} onPress={guarded(() => router.push('/bingo/create'))} />
      </Panel>

      <Panel style={{ paddingBottom: 21 }}>
        <T v="h2">Join a room</T>
        <CodeInput value={code} onChange={setCode} onSubmit={() => code.length === 6 && guarded(join)()} />
        <Btn title="Join" variant="second" loading={busy} disabled={code.length !== 6 || !connected} onPress={guarded(join)} />
      </Panel>

      <Tile icon={Smartphone} color="#bfe3ff" title="Pass & Play" text={unfinished ? `Your match is waiting in round ${unfinished}` : 'One phone, 2 to 8 players, no internet'} to="/bingo/pass" />
      <Tile icon={History} color="#ffd9e4" title="Match history" text="Your matches, with every call" to="/bingo/history" />

      {stats?.played > 0 && (
        <View style={s.stats}>
          {[['Matches', stats.played], ['Won', stats.wins], ['Win rate', `${stats.winRate}%`]].map(([label, v], i) => (
            <View key={label} style={[{ flex: 1, alignItems: 'center' }, i > 0 && { borderLeftWidth: 1.5, borderLeftColor: c.line }]}>
              <Text style={{ fontFamily: f.display, fontSize: 28, lineHeight: 36, color: INK }}>{v}</Text>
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
        <T v="muted">{table?.status === 'playing' ? 'You’re still in a match. The others play on without you.' : 'You’re still in that room. Starting something new takes you out of it.'}</T>
        <Row>
          <Btn title="Go back in" variant="second" flex onPress={() => { setMoving(null); router.push(`/bingo/room/${table.code}`); }} />
          <Btn title="Leave it" flex onPress={async () => { const run = moving; setMoving(null); await send('bingo:leave').catch(() => {}); run(); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

function Tile({ icon: Icon, color, title, text, to }) {
  return (
    <Pressable onPress={() => { tap(); router.push(to); }} style={({ pressed }) => [s.tile, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <View style={[s.tileIcon, { backgroundColor: color }]}><Icon size={22} color={INK} strokeWidth={2.3} /></View>
      <View style={{ flex: 1, minWidth: 0 }}><T v="h2">{title}</T><T v="small">{text}</T></View>
      <ChevronRight size={22} color={c.muted} />
    </Pressable>
  );
}

/** The title in crayon, on squared paper with a few things lying around. */
function Hero() {
  const a = useDrift(2600);
  const enter = useArrive(60);
  const float = (from, to) => a.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View style={{ height: 172, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="header" accessibilityLabel="Paper Bingo">
      <Animated.View style={{ alignItems: 'center', transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <Text style={{ fontFamily: f.display, fontSize: 34, lineHeight: 44, color: INK, transform: [{ rotate: '-3deg' }], marginBottom: -8 }}>Paper</Text>
        <View style={{ flexDirection: 'row' }}>
          {[...'BINGO'].map((ch, i) => <Animated.Text key={i} style={{ fontFamily: f.display, fontSize: 82, lineHeight: 104, color: crayon(i), marginHorizontal: 2, transform: [{ translateY: float(i % 2 ? 3 : -3, i % 2 ? -3 : 3) }, { rotate: `${[-6, 4, -3, 5, -4][i]}deg` }] }}>{ch}</Animated.Text>)}
        </View>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 6, top: 14, transform: [{ translateY: float(2, -4) }] }}><StickyNote size={46} turn={-11}>7</StickyNote></Animated.View>
      <Animated.View style={{ position: 'absolute', right: 8, top: 10, transform: [{ translateY: float(-3, 3) }] }}><Star size={44} /></Animated.View>
      <Animated.View style={{ position: 'absolute', right: 4, bottom: 0, transform: [{ translateY: float(2, -2) }, { rotate: '-24deg' }] }}><Pencil w={88} /></Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, paddingHorizontal: 13, ...PAPER.panel, backgroundColor: c.panel },
  tileIcon: { width: 44, height: 44, borderRadius: 10, borderBottomRightRadius: 16, borderWidth: 1.6, borderColor: INK, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', paddingVertical: 10, ...PAPER.panel, backgroundColor: NOTE },
});
