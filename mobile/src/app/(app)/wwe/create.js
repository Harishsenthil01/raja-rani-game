import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { RotateCcw, WifiOff } from 'lucide-react-native';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { Btn, Empty, Header, IconBtn, Page, Spinner } from '../../../kit';
import RulesForm from '../../../games/wwe/Rules';
import { useWwe } from '../../../games/wwe/state';
import { api } from '../../../lib/api';
import { fail, success } from '../../../lib/haptics';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';
import { useSkin } from '../../../games/wwe/skin';

/** Set the rules for a new room, or (with ?room=CODE) change them in the lobby. */
export default function Create() {
  const { gameId, tr } = useSkin();
  useLanguage();
  const { room } = useLocalSearchParams();
  const { game, table } = useWwe();
  const { meta, offline } = useAuth();
  const editing = Boolean(room);
  if (!meta && offline) return <Page header={<Header title={tr('wwe.set.match')} />}><Empty icon={WifiOff} title={tr('common.offline')} text={tr('common.offline.create')} /></Page>;
  // The form starts from the server's rules (or the room's), so it waits until they are here.
  if (!meta || (editing && table === undefined)) return <Page header={<Header title={tr('wwe.set.match')} />}><Spinner /></Page>;
  if (!game) return <Page header={<Header title={tr('wwe.set.match')} />}><Empty title={tr('common.new.missing')} text={tr('common.new.missing.text', { game: tr(`common.game.${gameId}`) })} /></Page>;
  return <Form editing={editing} />;
}

function Form({ editing }) {
  const { gameId, base, setsPath, tr } = useSkin();
  const { game, rules, saveRules, table, send } = useWwe();
  const toast = useToast();
  const [value, setValue] = useState(() => (editing && table ? table.config : rules));
  const [sets, setSets] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    api(setsPath).then((d) => {
      setSets(d.sets);
      // A set that was deleted since it was last used falls back to the built-in one.
      setValue((v) => (v.setId && !d.sets.some((s) => s.id === v.setId) ? { ...v, setId: null } : v));
    }).catch((e) => setError(e.message));
  }, [setsPath]));

  const submit = async () => {
    setBusy(true);
    try {
      if (editing) {
        await send(`${gameId}:config`, { config: value });
        saveRules(value);
        success();
        router.back();
      } else {
        const { code } = await send(`${gameId}:create`, { config: value });
        saveRules(value);
        success();
        router.replace(`${base}/room/${code}`);
      }
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title={editing ? tr('wwe.set.match') : tr('common.newMatch')} right={<IconBtn icon={RotateCcw} label={tr('common.new.standard')} onPress={() => { setValue({ ...game.defaultConfig, setId: value.setId }); toast(tr('common.new.standard.done')); }} />} />}
      footer={<Btn title={editing ? tr('common.new.save') : tr('common.create')} size="lg" loading={busy} disabled={!sets} onPress={submit} />}
    >
      {error && !sets ? <Empty title={tr('wwe.set.failed')} text={error} /> : !sets ? <Spinner /> : <RulesForm value={value} onChange={setValue} game={game} sets={sets} minPlayers={editing ? table?.players.length : undefined} />}
    </Page>
  );
}
