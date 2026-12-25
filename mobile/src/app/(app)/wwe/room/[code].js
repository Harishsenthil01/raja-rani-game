import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Btn, Empty, Row, Spinner } from '../../../../kit';
import Final from '../../../../games/wwe/Final';
import Lobby from '../../../../games/wwe/Lobby';
import Match from '../../../../games/wwe/Match';
import { useWwe } from '../../../../games/wwe/state';
import RoomNews from '../../../../platform/missing/RoomNews';
import { useSkin } from '../../../../games/wwe/skin';

export default function WweRoom() {
  const { base, gameId, tr } = useSkin();
  useLanguage();
  const { code: raw } = useLocalSearchParams();
  const code = String(raw).toUpperCase();
  const { table, connected, send } = useWwe();
  const [error, setError] = useState('');
  const tried = useRef(false);
  const inside = useRef(false);
  if (table?.code === code) inside.current = true;

  useEffect(() => {
    if (!connected || table === undefined || table) return;
    if (inside.current) router.dismissTo(base); // removed by the host, or the room closed
    else if (!tried.current) {
      // Opened by a link or after the app was closed: join it once.
      tried.current = true;
      send(`${gameId}:join`, { code }).catch((e) => setError(e.message));
    }
  }, [connected, table, code, send, base, gameId]);

  if (table?.code === code) {
    if (table.status === 'playing') return <><Match key={table.match.startedAt} table={table} /><RoomNews room={table} /></>;
    if (table.status === 'finished') return <><Final table={table} /><RoomNews room={table} /></>;
    return <><Lobby table={table} /><RoomNews room={table} /></>;
  }
  if (table) {
    return (
      <Center>
        <Empty icon={DoorOpen} title={tr('common.open.other', { code: table.code })} text={tr('common.open.other.text', { game: tr(`common.game.${gameId}`) })} />
        <Row>
          <Btn title={tr('common.open.go', { code: table.code })} variant="second" flex onPress={() => router.replace(`${base}/room/${table.code}`)} />
          <Btn title={tr('common.open.join', { code })} flex onPress={() => send(`${gameId}:join`, { code }).catch((e) => setError(e.message))} />
        </Row>
      </Center>
    );
  }
  if (error) {
    return (
      <Center>
        <Empty icon={DoorOpen} title={tr('common.open.failed')} text={error} />
        <Btn title={tr('common.open.back', { game: tr(`common.game.${gameId}`) })} onPress={() => router.dismissTo(base)} />
      </Center>
    );
  }
  return <Spinner label={connected ? tr('common.open.joining') : tr('common.open.connecting')} />;
}

const Center = ({ children }) => <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' }}>{children}</View>;
