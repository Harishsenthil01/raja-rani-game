import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { Btn, Empty, Row, Spinner } from '../../../../kit';
import Final from '../../../../games/wwe/Final';
import Lobby from '../../../../games/wwe/Lobby';
import Match from '../../../../games/wwe/Match';
import { useWwe } from '../../../../games/wwe/state';

export default function WweRoom() {
  const { code: raw } = useLocalSearchParams();
  const code = String(raw).toUpperCase();
  const { table, connected, send } = useWwe();
  const [error, setError] = useState('');
  const tried = useRef(false);
  const inside = useRef(false);
  if (table?.code === code) inside.current = true;

  useEffect(() => {
    if (!connected || table === undefined || table) return;
    if (inside.current) router.dismissTo('/wwe'); // removed by the host, or the room closed
    else if (!tried.current) {
      // Opened by a link or after the app was closed: join it once.
      tried.current = true;
      send('wwe:join', { code }).catch((e) => setError(e.message));
    }
  }, [connected, table, code, send]);

  if (table?.code === code) {
    if (table.status === 'playing') return <Match key={table.match.startedAt} table={table} />;
    if (table.status === 'finished') return <Final table={table} />;
    return <Lobby table={table} />;
  }
  if (table) {
    return (
      <Center>
        <Empty icon={DoorOpen} title={`You’re in room ${table.code}`} text="You can only be in one WWE Cards room at a time." />
        <Row>
          <Btn title={`Go to ${table.code}`} variant="second" flex onPress={() => router.replace(`/wwe/room/${table.code}`)} />
          <Btn title={`Join ${code}`} flex onPress={() => send('wwe:join', { code }).catch((e) => setError(e.message))} />
        </Row>
      </Center>
    );
  }
  if (error) {
    return (
      <Center>
        <Empty icon={DoorOpen} title="Can’t open this room" text={error} />
        <Btn title="Back to WWE Cards" onPress={() => router.dismissTo('/wwe')} />
      </Center>
    );
  }
  return <Spinner label={connected ? 'Joining the room…' : 'Connecting…'} />;
}

const Center = ({ children }) => <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' }}>{children}</View>;
