import { View } from 'react-native';
import { router } from 'expo-router';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { useRoom, whereOf } from '../../state/room';
import { solo } from '../../games/raja-rani/computer/match';
import { WithCompany } from '../../platform/computer/ComputerSetup';
import { Header, Page, Panel, Spinner } from '../../components/ui';
import Scoreboard, { scoredPlayers } from '../../components/Scoreboard';
import { tr } from '../../platform/language';
import { useSideways } from '../../lib/orientation';

export default function Scores() {
  useLanguage();
  const { room: online, connected } = useRoom();
  const table = solo.useTable(); // a match against the computer lies under this page
  const room = table?.game ? table : online;
  useSideways(room?.status === 'playing' || room?.status === 'round_end'); // as the match under it
  if (!room?.game) return <Spinner />;
  const g = room.game;
  return (
    <View style={{ flex: 1, backgroundColor: '#0a041a' }}>
      <Page header={<Header title={tr('raja.scoreboard')} sub={whereOf(room, connected || room.solo)} onBack={() => router.back()} />}>
        <Panel crest>
          <View style={{ height: 8 }} />
          <WithCompany players={room.players}><Scoreboard history={g.history} players={scoredPlayers(room)} totals={g.totals} me={room.me} totalRounds={g.totalRounds} /></WithCompany>
        </Panel>
      </Page>
    </View>
  );
}
