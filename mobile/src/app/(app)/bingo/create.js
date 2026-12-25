import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { RotateCcw, WifiOff } from 'lucide-react-native';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { Btn, Empty, Header, IconBtn, Page, Spinner } from '../../../kit';
import RulesForm from '../../../games/bingo/Rules';
import { useBingo } from '../../../games/bingo/state';
import { fail, success } from '../../../lib/haptics';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';
import { tr } from '../../../platform/language';

/** Name a new room and set its rules, or (with ?room=CODE) change them in the waiting room. */
export default function Create() {
  useLanguage();
  const { room } = useLocalSearchParams();
  const { game, table } = useBingo();
  const { meta, offline } = useAuth();
  const editing = Boolean(room);
  const title = editing ? tr('common.new.rules') : tr('common.new.room');
  if (!meta && offline) return <Page header={<Header title={title} />}><Empty icon={WifiOff} title={tr('common.offline')} text={tr('common.offline.create')} /></Page>;
  // The form starts from the server's rules (or the room's), so it waits until they are here.
  if (!meta || (editing && table === undefined)) return <Page header={<Header title={title} />}><Spinner /></Page>;
  if (!game) return <Page header={<Header title={title} />}><Empty title={tr('common.new.missing')} text={tr('common.new.missing.text', { game: tr('common.game.bingo') })} /></Page>;
  return <Form editing={editing} title={title} />;
}

function Form({ editing, title }) {
  const { game, rules, saveRules, table, send } = useBingo();
  const toast = useToast();
  const [value, setValue] = useState(() => (editing && table ? table.config : { ...rules, name: '' }));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const res = await send(editing ? 'bingo:config' : 'bingo:create', { config: value });
      saveRules(value);
      success();
      if (editing) router.back();
      else router.replace(`/bingo/room/${res.code}`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title={title} right={<IconBtn icon={RotateCcw} label={tr('common.new.standard')} onPress={() => { setValue({ ...game.defaultConfig, name: value.name }); toast(tr('common.new.standard.done')); }} />} />}
      footer={<Btn title={editing ? tr('common.new.save') : tr('common.create')} size="lg" loading={busy} onPress={submit} style={{ marginBottom: 5 }} />}
    >
      <RulesForm value={value} onChange={setValue} game={game} minPlayers={editing ? table?.players.length : undefined} />
    </Page>
  );
}
