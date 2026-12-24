import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, DoorOpen, Plus, SlidersHorizontal, Smartphone, Trophy, WifiOff } from 'lucide-react-native';
import { useAuth } from '../../../state/auth';
import { useRoom } from '../../../state/room';
import { useToast } from '../../../state/toast';
import { cachedApi } from '../../../lib/cachedApi';
import { Avatar, Btn, CodeInput, Page, Panel, Row, Sheet, T } from '../../../components/ui';
import PlayerCard from '../../../components/PlayerCard';
import { CardFan } from '../../../components/CardFan';
import DashboardButton from '../../../platform/DashboardButton';
import { money, ordinal, shortDate } from '../../../lib/format';
import { C, F } from '../../../lib/theme';
import { fail, success } from '../../../lib/haptics';

const STATUS = { lobby: 'In the lobby', playing: 'Game in progress', round_end: 'Between rounds', finished: 'Game over' };

export default function Home() {
  const { user, savedConfig, meta, offline, reconnect } = useAuth();
  const { room, emit, connected } = useRoom();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [games, setGames] = useState([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null);

  useFocusEffect(useCallback(() => {
    cachedApi('/profile').then((d) => setStats(d.stats)).catch(() => {});
    cachedApi('/history').then((d) => setGames(d.games.slice(0, 3))).catch(() => {});
  }, []));

  // Fast path: one tap makes a room with your saved setup; tweak it later in the lobby.
  const [confirm, setConfirm] = useState(false);
  const quickCreate = async (force = false) => {
    if (!force && room && ['playing', 'round_end'].includes(room.status)) return setConfirm(true);
    setConfirm(false);
    setBusy('create');
    try {
      const res = await emit('room:create', { config: savedConfig ?? meta?.defaultConfig });
      success();
      router.push(`/room/${res.code}`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (code.length !== 6) return;
    setBusy('join');
    try {
      await emit('room:join', { code });
      success();
      router.push(`/room/${code}`);
      setCode('');
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page tabs>
      <Row gap={12} style={{ marginTop: 50 }}>
        <DashboardButton color={C.gold2} border="rgba(233,185,73,0.45)" background="rgba(60,28,120,0.6)" radius={17} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.word}>RAJA RANI</Text>
          <T v="muted">Vanakkam, {user.username}!</T>
        </View>
        <Pressable onPress={() => router.push('/profile')} accessibilityLabel="Your profile"><Avatar name={user.username} size={42} ring /></Pressable>
      </Row>

      {offline && (
        <Pressable onPress={reconnect} style={s.offlineBar} accessibilityRole="button" accessibilityLabel="Offline. Tap to retry">
          <WifiOff size={18} color={C.bad} />
          <View style={{ flex: 1 }}>
            <Text style={s.offlineTitle}>You’re offline</Text>
            <T v="small">Online rooms need internet. Your profile and history are from this phone’s saved copy. Tap to retry.</T>
          </View>
        </Pressable>
      )}

      <Pressable onPress={() => router.push('/offline')} style={s.pnp} accessibilityRole="button">
        <View style={s.pnpIcon}><Smartphone size={20} color={C.goldInk} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.resumeTitle}>Pass & Play</Text>
          <T v="small">One phone, 3–5 players · works without internet</T>
        </View>
        <ChevronRight size={20} color={C.text} />
      </Pressable>

      {room && (
        <Pressable onPress={() => router.push(`/room/${room.code}`)} style={s.resume} accessibilityRole="button">
          <View style={s.pulse} />
          <View style={{ flex: 1 }}>
            <Text style={s.resumeTitle}>Back to room {room.code}</Text>
            <T v="small">{STATUS[room.status]} · {room.players.filter((p) => !p.left).length} players</T>
          </View>
          <ChevronRight size={20} color={C.text} />
        </Pressable>
      )}

      <PlayerCard stats={stats} />

      <Panel crest tone="royal" style={{ overflow: 'hidden' }}>
        <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 6 }}><CardFan size="xs" /></View>
        <T v="h1" style={{ textAlign: 'center', marginTop: 10 }}>Host a game</T>
        <T v="muted" style={{ textAlign: 'center', marginBottom: 14 }}>Get a Room ID in one tap and share it. Change roles and money any time in the lobby.</T>
        <Btn title="Create room" icon={Plus} size="lg" loading={busy === 'create'} disabled={!connected} onPress={() => quickCreate()} />
        <Pressable onPress={() => router.push('/create')} style={s.link} accessibilityRole="button">
          <SlidersHorizontal size={15} color={C.gold2} />
          <Text style={s.linkText}>Customize roles first</Text>
        </Pressable>
      </Panel>

      <Panel>
        <Row gap={8} style={{ marginBottom: 12 }}>
          <DoorOpen size={18} color={C.gold2} />
          <T v="h2">Join with a Room ID</T>
        </Row>
        <CodeInput value={code} onChange={setCode} onSubmit={join} />
        <Btn title="Join room" variant="violet" style={{ marginTop: 12 }} disabled={code.length !== 6 || !connected} loading={busy === 'join'} onPress={join} />
        {!connected && <T v="small" style={{ marginTop: 8, textAlign: 'center' }}>Connecting to the game server…</T>}
      </Panel>

      {games.length > 0 && (
        <Panel>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <T v="h2">Recent games</T>
            <Pressable onPress={() => router.push('/history')}><Text style={s.linkText}>See all</Text></Pressable>
          </Row>
          {games.map((g) => (
            <Pressable key={g.id} onPress={() => router.push(`/game/${g.id}`)} style={s.game}>
              <View style={[s.rank, g.my_rank === 1 && { backgroundColor: C.gold2 }]}>
                {g.my_rank === 1 ? <Trophy size={16} color={C.goldInk} /> : <Text style={s.rankText}>{g.my_rank ?? '–'}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <T v="bold">{g.my_rank ? `${ordinal(g.my_rank)} of ${g.player_count}` : 'Unfinished'} · {money(g.my_total)}</T>
                <T v="small">{shortDate(g.started_at)} · room {g.room_code} · {g.rounds_played} rounds</T>
              </View>
              <ChevronRight size={18} color={C.faint} />
            </Pressable>
          ))}
        </Panel>
      )}

      <Panel>
        <T v="h2" style={{ marginBottom: 8 }}>How to play</T>
        {[
          'Everyone gets a secret card: Raja, Rani, Mandri, Police or Thief.',
          'The Raja starts: tap who you think is the Rani.',
          'Right? They hunt next, down the chain to the Thief.',
          'Wrong? Cards swap and the accused takes over the hunt.',
          'Keep your card’s money each round. Richest after the last round wins.',
        ].map((t, i) => (
          <Row key={i} gap={10} style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <Text style={s.step}>{i + 1}</Text>
            <T v="muted" style={{ flex: 1 }}>{t}</T>
          </Row>
        ))}
      </Panel>
      <Sheet open={confirm} onClose={() => setConfirm(false)}>
        <T v="h1">You’re still in a game</T>
        <T v="muted">Room {room?.code} is mid-game. Creating a new room takes you out of it — the others can keep playing.</T>
        <Row>
          <Btn title="Back to game" variant="ghost" flex onPress={() => { setConfirm(false); router.push(`/room/${room.code}`); }} />
          <Btn title="Leave & create" flex onPress={() => quickCreate(true)} />
        </Row>
      </Sheet>
    </Page>
  );
}

const s = StyleSheet.create({
  offlineBar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: 'rgba(80,20,40,0.55)', borderWidth: 1, borderColor: 'rgba(255,122,122,0.45)' },
  offlineTitle: { fontFamily: F.uiX, fontSize: 15, color: C.text },
  pnp: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: 'rgba(60,28,120,0.6)', borderWidth: 1, borderColor: 'rgba(233,185,73,0.45)' },
  pnpIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.gold2, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: F.displayX, fontSize: 24, color: C.gold2, letterSpacing: 2 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: 'rgba(70,211,154,0.14)', borderWidth: 1, borderColor: 'rgba(70,211,154,0.4)' },
  resumeTitle: { fontFamily: F.uiBold, fontSize: 15, color: C.text },
  pulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.good },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 12 },
  linkText: { fontFamily: F.uiBold, fontSize: 14, color: C.gold2 },
  game: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
  rank: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(120,80,190,0.5)', alignItems: 'center', justifyContent: 'center' },
  rankText: { fontFamily: F.num, fontSize: 16, color: C.text },
  step: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', textAlign: 'center', lineHeight: 24, backgroundColor: 'rgba(233,185,73,0.2)', color: C.gold2, fontFamily: F.num, fontSize: 14 },
});
