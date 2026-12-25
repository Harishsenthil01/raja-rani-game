/** Pass & Play: before the match the phone goes round, and everybody fills in their own sheet. */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Btn, Header, Page, Panel, T } from '../../kit';
import { fail, success } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { tr } from '../../platform/language';
import Fill from './Fill';
import Handover from './Handover';
import { People } from './People';
import { modeOf, useOwnSheet } from './fillIn';
import { sheetsSoFar } from './local/match';
import { useBingo } from './state';

/** Shown with a new `key` for every player, so nobody finds anything of the one before. */
export default function Filling({ table }) {
  useLanguage();
  const { send } = useBingo();
  const toast = useToast();
  const mode = modeOf(table.config);
  const sheet = useOwnSheet(mode, { others: sheetsSoFar() });
  const { me, players } = table;
  const name = players.find((p) => p.userId === me).username;
  if (table.waiting) return <View style={{ flex: 1 }}><Handover table={table} /></View>;
  const ready = async () => {
    try {
      success();
      await send('bingo:sheet', { grid: sheet.stored.grid });
    } catch (e) {
      fail();
      toast(e.message, 'error');
    }
  };
  return (
    <Page
      header={<Header title={tr('bingo.sheet', { name })} sub={tr('bingo.label.sheet', mode)} onBack={() => router.dismissTo('/bingo/pass')} />}
      footer={(
        <>
          <T v="small" style={{ textAlign: 'center' }}>{tr(sheet.full ? 'bingo.fill.confirm' : 'bingo.fill.first')}</T>
          <Btn title={tr('common.ready.me')} icon={Check} size="lg" disabled={!sheet.full} onPress={ready} style={{ marginBottom: 5 }} />
        </>
      )}
    >
      <Panel style={{ marginTop: 6 }}><Fill sheet={sheet} /></Panel>
      <Panel style={{ gap: 4 }}>
        <T v="h2">{tr('common.players.title')}</T>
        <People players={players} />
      </Panel>
    </Page>
  );
}
