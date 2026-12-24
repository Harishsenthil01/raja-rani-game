import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { Empty, Header, Page, Spinner } from '../../../../../kit';
import * as repo from '../../../../../db/repo';
import MatchDetail from '../../../../../games/bingo/MatchDetail';
import { seenBy } from '../../../../../games/bingo/local/record';

/** One match that was played on this phone. As online, only the winner's sheet is shown. */
export default function PassMatch() {
  const { id } = useLocalSearchParams();
  const [match, setMatch] = useState(undefined);
  useEffect(() => { repo.getMatch(Number(id)).then((m) => setMatch(m && seenBy(m, null)), () => setMatch(null)); }, [id]);
  if (match) return <MatchDetail match={match} />;
  return <Page header={<Header title="Match" />}>{match === null ? <Empty icon={Smartphone} title="Not on this phone" text="This match isn’t saved here." /> : <Spinner />}</Page>;
}
