import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Header, Page, Panel, Spinner, T } from '../../../components/ui';
import Scoreboard from '../../../components/Scoreboard';
import * as repo from '../../../db/repo';
import { dateTime } from '../../../lib/format';
import { C } from '../../../lib/theme';

/** A finished Pass & Play game, read from this phone's database. */
export default function OfflineGame() {
  const { id } = useLocalSearchParams();
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    repo.getGame(Number(id)).then((g) => (g ? setGame(g) : setError('This game is not on this phone.'))).catch((e) => setError(e.message));
  }, [id]);
  const totals = game ? Object.fromEntries(game.players.map((p) => [p.userId, p.total])) : {};
  return (
    <Page header={<Header title="Pass & Play game" sub={game ? dateTime(game.finished_at ?? game.updated_at) : ''} />}>
      {!game && !error && <View style={{ height: 300 }}><Spinner /></View>}
      {!!error && <T v="small" style={{ color: C.bad }}>{error}</T>}
      {game && (
        <>
          <T v="muted">{game.rounds_played}/{game.total_rounds} rounds{game.end_reason ? ` · ${game.end_reason}` : ''}</T>
          <Panel>
            <Scoreboard history={game.history} players={game.players} totals={totals} totalRounds={game.rounds_played} />
          </Panel>
        </>
      )}
    </Page>
  );
}
