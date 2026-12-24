import { View } from 'react-native';
import { router } from 'expo-router';
import { useRoom } from '../../state/room';
import { Header, Page, Panel, Spinner } from '../../components/ui';
import Scoreboard, { scoredPlayers } from '../../components/Scoreboard';

export default function Scores() {
  const { room } = useRoom();
  if (!room?.game) return <Spinner />;
  const g = room.game;
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(10,4,26,0.98)' }}>
      <Page header={<Header title="Scoreboard" sub={`Room ${room.code}`} onBack={() => router.back()} />}>
        <Panel crest>
          <View style={{ height: 8 }} />
          <Scoreboard history={g.history} players={scoredPlayers(room)} totals={g.totals} me={room.me} totalRounds={g.totalRounds} />
        </Panel>
      </Page>
    </View>
  );
}
