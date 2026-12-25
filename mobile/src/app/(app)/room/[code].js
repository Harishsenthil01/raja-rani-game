import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { useRoom } from '../../../state/room';
import { Btn, Empty, Row, Sheet, Spinner, T } from '../../../components/ui';
import Lobby from '../../../components/room/Lobby';
import Deal from '../../../components/room/Deal';
import Game from '../../../components/room/Game';
import RoundResult from '../../../components/room/RoundResult';
import Final from '../../../components/room/Final';
import SidewaysBar from '../../../components/room/SidewaysBar';
import RoomNews from '../../../platform/missing/RoomNews';
import { tr } from '../../../platform/language';
import { useSideways } from '../../../lib/orientation';

const UI = { Btn, Sheet, T };

export default function RoomScreen() {
  useLanguage();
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
        <Empty icon={DoorOpen} title={tr('common.open.failed')}><T v="muted" style={{ textAlign: 'center' }}>{error}</T></Empty>
        <Btn title={tr('raja.open.home')} onPress={() => router.dismissTo('/home')} />
      </View>
    );
  }
  if (room && room.code !== code) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
        <Empty icon={DoorOpen} title={tr('common.open.other', { code: room.code })}><T v="muted" style={{ textAlign: 'center' }}>{tr('raja.open.text')}</T></Empty>
        <Row>
          <Btn title={tr('common.open.go', { code: room.code })} variant="ghost" flex onPress={() => router.replace(`/room/${room.code}`)} />
          <Btn title={tr('raja.open.switch', { code })} flex onPress={() => emit('room:join', { code }).catch((e) => setError(e.message))} />
        </Row>
      </View>
    );
  }
  if (!room) return <Spinner label={connected ? tr('raja.open.joining') : tr('common.open.connecting')} />;
  return <><SidewaysBar /><RoomMain room={room} /><RoomNews room={room} outs ui={UI} /></>;
}

/** The screen for whatever is going on in a room. A game against the computer uses it as well. */
export function RoomMain({ room }) {
  useSideways(room.status === 'playing' || room.status === 'round_end');
  // When a round ends, hold the table a moment so everyone sees the last catch and the cards flip up. It is decided
  // while drawing: an effect comes too late, the results would flash up and the table would lose its last arrow.
  const [was, setWas] = useState(room.status);
  const [hold, setHold] = useState(false);
  if (was !== room.status) {
    setWas(room.status);
    setHold(was === 'playing' && ['round_end', 'finished'].includes(room.status) && room.round?.phase === 'done');
  }
  useEffect(() => {
    if (!hold) return undefined;
    const t = setTimeout(() => setHold(false), 3600);
    return () => clearTimeout(t);
  }, [hold]);
  if (hold && room.round?.phase === 'done') return <Game room={room} />;
  if (room.status === 'lobby') return <Lobby room={room} />;
  if (room.status === 'playing') return room.round?.phase === 'reveal' ? <Deal room={room} /> : <Game room={room} />;
  if (room.status === 'round_end') return <RoundResult room={room} />;
  return <Final room={room} />;
}
