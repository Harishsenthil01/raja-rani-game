import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { useRoom } from '../../../state/room';
import { Btn, Empty, Row, Spinner, T } from '../../../components/ui';
import Lobby from '../../../components/room/Lobby';
import Deal from '../../../components/room/Deal';
import Game from '../../../components/room/Game';
import RoundResult from '../../../components/room/RoundResult';
import Final from '../../../components/room/Final';
import SidewaysBar from '../../../components/room/SidewaysBar';

export default function RoomScreen() {
  const { code: raw } = useLocalSearchParams();
  const code = String(raw).toUpperCase();
  const { room, connected, emit } = useRoom();
  const [error, setError] = useState('');
  const tried = useRef(false);
  const inside = useRef(false);
  if (room?.code === code) inside.current = true;

  useEffect(() => {
    if (!connected || room === undefined || room) return;
    if (inside.current) router.dismissTo('/home'); // removed by the host, or left on another phone
    else if (!tried.current) {
      // Opening a room we're not in (deep link, reopened app): join it once.
      tried.current = true;
      emit('room:join', { code }).catch((e) => setError(e.message));
    }
  }, [connected, room, code, emit]);

  if (error && !room) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
        <Empty icon={DoorOpen} title="Can’t open this room"><T v="muted" style={{ textAlign: 'center' }}>{error}</T></Empty>
        <Btn title="Back home" onPress={() => router.dismissTo('/home')} />
      </View>
    );
  }
  if (room && room.code !== code) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
        <Empty icon={DoorOpen} title={`You’re in room ${room.code}`}><T v="muted" style={{ textAlign: 'center' }}>You can only be in one room at a time.</T></Empty>
        <Row>
          <Btn title={`Go to ${room.code}`} variant="ghost" flex onPress={() => router.replace(`/room/${room.code}`)} />
          <Btn title={`Switch to ${code}`} flex onPress={() => emit('room:join', { code }).catch((e) => setError(e.message))} />
        </Row>
      </View>
    );
  }
  if (!room) return <Spinner label={connected ? 'Joining room…' : 'Connecting…'} />;
  return <><SidewaysBar /><Main room={room} /></>;
}

/** Turn the phone sideways while cards are on the table; upright for the lobby and the final results. */
function useTableOrientation(landscape) {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.lockAsync(landscape ? ScreenOrientation.OrientationLock.LANDSCAPE : ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, [landscape]);
  useEffect(() => () => {
    if (Platform.OS !== 'web') ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
}

function Main({ room }) {
  useTableOrientation(room.status === 'playing' || room.status === 'round_end');
  // When a round ends, hold the table a moment so everyone sees the last catch and the cards flip up.
  const [hold, setHold] = useState(false);
  const prev = useRef(room.status);
  useEffect(() => {
    const was = prev.current;
    prev.current = room.status;
    if (was === 'playing' && ['round_end', 'finished'].includes(room.status) && room.round?.phase === 'done') {
      setHold(true);
      const t = setTimeout(() => setHold(false), 3600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [room.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hold && room.round?.phase === 'done') return <Game room={room} />;
  if (room.status === 'lobby') return <Lobby room={room} />;
  if (room.status === 'playing') return room.round?.phase === 'reveal' ? <Deal room={room} /> : <Game room={room} />;
  if (room.status === 'round_end') return <RoundResult room={room} />;
  return <Final room={room} />;
}
