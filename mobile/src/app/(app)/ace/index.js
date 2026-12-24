import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloudOff, Plus, WifiOff } from 'lucide-react-native';
import { Btn, CodeInput, Notice, Page, Panel, Row, Sheet, T } from '../../../kit';
import { Emblem, Inlay, Title } from '../../../games/ace/Deco';
import { OpenFan } from '../../../games/ace/Poster';
import Resume from '../../../games/ace/Resume';
import Suit from '../../../games/ace/Suit';
import { useAce } from '../../../games/ace/state';
import { CLUB, IVORY, suitInk } from '../../../games/ace/theme';
import { gameById } from '../../../games/registry';
import DashboardButton from '../../../platform/DashboardButton';
import { activeMatch } from '../../../db/repo';
import Fit from '../../../lib/Fit';
import { api } from '../../../lib/api';
import { cachedApi } from '../../../lib/cachedApi';
import { fail, success, tap } from '../../../lib/haptics';
import { useArrive } from '../../../lib/motion';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';

const { c, f } = CLUB;

export default function AceHome() {
  const insets = useSafeAreaInsets();
  const { offline, meta, reconnect } = useAuth();
  const { table, connected, send, game } = useAce();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [unfinished, setUnfinished] = useState(null); // the round a match on this phone stopped at
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(null); // what to do after leaving the current room
  useFocusEffect(useCallback(() => {
    cachedApi('/stats').then((d) => setStats(d.games.ace)).catch(() => {});
    activeMatch('ace').then((m) => setUnfinished(m?.state.match.round ?? null)).catch(() => {});
  }, []));

  const join = async () => {
    setBusy(true);
    try {
      const res = await send('ace:join', { code });
      success();
      setCode('');
      router.push(`/ace/room/${res.code}`);
    } catch (e) {
      fail();
      // A code from another game is an easy mistake, so say which game it belongs to.
      const other = await api(`/lobby/${code}`).then((r) => gameById(r.game)).catch(() => null);
      toast(other && other.id !== 'ace' ? `${code} is a ${other.name} room. Open ${other.name} from Retro Game to join it.` : e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  // Starting something new means leaving the room you're in, so that is asked first.
  const guarded = (run) => () => (table && table.code !== code ? setMoving(() => run) : run());

  return (
    <Page contentStyle={{ paddingTop: insets.top + 8, gap: 15 }}>
      <DashboardButton color={c.text} border={c.line2} background={c.well} radius={10} />
      <Hero />

      {offline && <Notice icon={WifiOff} tone="bad" title="You’re offline" text="Pass & Play works without internet. Online rooms come back with it. Tap to retry." onPress={reconnect} />}
      {!offline && !!meta && !game && <Notice icon={CloudOff} title="Online rooms aren’t on yet" text="They need the latest game server. Pass & Play works on this phone." />}
      {table && (
        <Resume
          title={{ playing: 'Your match is on', finished: 'Your match is over' }[table.status] ?? `Room ${table.code} is open`}
          text={{ playing: `Room ${table.code}, round ${table.match?.round} of ${table.match?.rounds}`, finished: 'See the result or play again' }[table.status] ?? `${table.players.length} of ${table.config.maxPlayers} players are in`}
          onPress={() => router.push(`/ace/room/${table.code}`)}
        />
      )}

      <Panel tone="strong" style={{ paddingBottom: 21, paddingTop: 17 }}>
        <Inlay back="#0d3829" />
        <T v="h2">Create a new room</T>
        <T v="muted">Your friends join with a code, everyone on their own phone.</T>
        <Btn title="Create room" icon={Plus} size="lg" disabled={!connected || !game} onPress={guarded(() => router.push('/ace/create'))} />
      </Panel>

      <Panel style={{ paddingBottom: 21, paddingTop: 17 }}>
        <Inlay />
        <T v="h2">Join a room</T>
        <CodeInput value={code} onChange={setCode} onSubmit={() => code.length === 6 && guarded(join)()} />
        <Btn title="Join" variant="second" loading={busy} disabled={code.length !== 6 || !connected} onPress={guarded(join)} />
      </Panel>

      <View style={{ gap: 11 }}>
        <Row gap={11}>
          <Tile suit="S" title="Pass & Play" text={unfinished ? `Your match waits in round ${unfinished}` : 'One phone, no internet'} to="/ace/pass" />
          <Tile suit="H" title="Game rules" text="Try a few turns" to="/ace/rules" />
        </Row>
        <Row gap={11}>
          <Tile suit="C" title="Previous games" text="Every match and round" to="/ace/history" />
          <Tile suit="D" title="Statistics" text={stats?.played ? `${stats.wins} won, ${stats.winRate}%` : 'Your numbers and cards'} to="/ace/stats" />
        </Row>
      </View>

      <Sheet open={!!moving} onClose={() => setMoving(null)} title={`Leave room ${table?.code ?? ''}?`}>
        <T v="muted">{table?.status === 'playing' ? 'You’re still in a match. The others play on without you.' : 'You’re still in that room. Starting something new takes you out of it.'}</T>
        <Row>
          <Btn title="Go back in" variant="second" flex onPress={() => { setMoving(null); router.push(`/ace/room/${table.code}`); }} />
          <Btn title="Leave it" flex onPress={async () => { const run = moving; setMoving(null); await send('ace:leave').catch(() => {}); run(); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

/** One of the four ways on, each a card with a suit of its own. */
function Tile({ suit, title, text, to }) {
  return (
    <Pressable onPress={() => { tap(); router.push(to); }} style={({ pressed }) => [s.tile, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <Suit suit={suit} size={27} />
      <View style={{ minWidth: 0 }}>
        <Fit style={{ fontFamily: f.display, fontSize: 19, lineHeight: 24, color: suitInk(suit) }} min={0.8}>{title}</Fit>
        <Text style={{ fontFamily: f.uiSemi, fontSize: 13, lineHeight: 17, color: '#4c4c55' }} numberOfLines={2}>{text}</Text>
      </View>
      <View style={{ position: 'absolute', right: 11, top: 11, transform: [{ rotate: '180deg' }], opacity: 0.16 }}><Suit suit={suit} size={44} /></View>
    </Pressable>
  );
}

/** The name of the game over a hand of cards. */
function Hero() {
  const enter = useArrive(60);
  return (
    <Animated.View style={{ height: 262, alignItems: 'center', opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), marginTop: -44 }}>
      <Emblem size={58} style={{ marginBottom: -5 }} />
      <Title size={66} />
      <OpenFan w={78} spread={14} style={{ marginTop: 19 }} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  tile: { flex: 1, minHeight: 104, justifyContent: 'space-between', gap: 9, padding: 13, overflow: 'hidden', borderRadius: 10, backgroundColor: IVORY, borderBottomWidth: 4, borderBottomColor: '#a6803a', boxShadow: '0px 5px 12px rgba(0,0,0,0.4)' },
});
