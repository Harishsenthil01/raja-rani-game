import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Page, Spinner } from '../../../../kit';
import MatchDetail from '../../../../games/bingo/MatchDetail';
import { cachedApi } from '../../../../lib/cachedApi';
import { useAuth } from '../../../../state/auth';

/** One online match from the history. */
export default function BingoMatch() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { cachedApi(`/bingo/history/${id}`).then((d) => { setMatch(d.match); setError(''); }).catch((e) => setError(e.message)); }, [id]);
  useEffect(load, [load]);
  if (match) return <MatchDetail match={match} me={user?.id} />;
  return <Page header={<Header title="Match" />}>{error ? <Empty icon={WifiOff} title="Can’t load this match" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
}
