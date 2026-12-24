import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Header, Page, Panel, Spinner, T } from '../../../components/ui';
import Scoreboard from '../../../components/Scoreboard';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime } from '../../../lib/format';
import { C } from '../../../lib/theme';

export default function GameDetail() {
  const { id } = useLocalSearchParams();
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { cachedApi(`/history/${id}`).then((d) => setGame(d.game)).catch((e) => setError(e.message)); }, [id]);
  const history = game
    ? Array.from({ length: game.rounds_played }, (_, i) => ({
        number: i + 1,
        results: game.rounds.filter((r) => r.round_number === i + 1).map((r) => ({ userId: r.user_id, earned: r.earned, role: r.role_name })),
      }))
    : [];
  const totals = game ? Object.fromEntries(game.players.map((p) => [p.user_id, p.total])) : {};
  return (
    <Page header={<Header title={game ? `Room ${game.room_code}` : 'Game'} sub={game ? dateTime(game.started_at) : ''} />}>
      {!game && !error && <View style={{ height: 300 }}><Spinner /></View>}
      {!!error && <T v="small" style={{ color: C.bad }}>{error}</T>}
      {game && (
        <>
          <T v="muted">Hosted by {game.host_name ?? 'someone'} · {game.rounds_played}/{game.total_rounds} rounds{game.ended_at ? '' : ' · unfinished'}</T>
          <Panel crest>
            <T v="h2" style={{ marginBottom: 8, marginTop: 6 }}>Scoreboard</T>
            <Scoreboard history={history} players={game.players.map((p) => ({ userId: p.user_id, username: p.username }))} totals={totals} totalRounds={game.rounds_played} />
          </Panel>
        </>
      )}
    </Page>
  );
}
