import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Spinner } from '../../../../kit';
import Filling from '../../../../games/bingo/Filling';
import Final from '../../../../games/bingo/Final';
import Match from '../../../../games/bingo/Match';
import LocalTable from '../../../../games/bingo/local/Table';
import { closeTable, hold, openTable, useLocalTable } from '../../../../games/bingo/local/match';

/** The table on one phone. It takes up the match that was just started, or the one that was never finished. */
export default function PassPlay() {
  useLanguage();
  const table = useLocalTable();
  useEffect(() => {
    const back = () => router.dismissTo('/bingo/pass');
    openTable().then((found) => { if (!found) back(); }).catch(back);
    const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') hold(); });
    return () => { sub.remove(); closeTable(); };
  }, []);
  if (!table) return <Spinner />;
  return (
    <LocalTable>
      {table.status === 'filling' ? <Filling key={table.me} table={table} /> : table.status === 'finished' ? <Final table={table} /> : <Match key={table.match.startedAt} table={table} />}
    </LocalTable>
  );
}
