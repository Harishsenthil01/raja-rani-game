import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Spinner } from '../../../../kit';
import Final from '../../../../games/wwe/Final';
import Match from '../../../../games/wwe/Match';
import { useSkin } from '../../../../games/wwe/skin';

/** The table on one phone. It takes up the match that was just dealt, or the one that was never finished. */
export default function PassPlay() {
  const { base, phone } = useSkin();
  const { Table, closeTable, hold, openTable, useLocalTable } = phone;
  useLanguage();
  const table = useLocalTable();
  useEffect(() => {
    const back = () => router.dismissTo(`${base}/pass`);
    openTable().then((found) => { if (!found) back(); }).catch(back);
    const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') hold(); });
    return () => { sub.remove(); closeTable(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!table) return <Spinner />;
  return (
    <Table>
      {table.status === 'finished' ? <Final table={table} /> : <Match key={table.match.startedAt} table={table} />}
    </Table>
  );
}
