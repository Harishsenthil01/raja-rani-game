import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { RotateCcw, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, IconBtn, Page, Spinner } from '../../../kit';
import RulesForm from '../../../games/wwe/Rules';
import { useWwe } from '../../../games/wwe/state';
import { api } from '../../../lib/api';
import { fail, success } from '../../../lib/haptics';
import { useAuth } from '../../../state/auth';
import { useToast } from '../../../state/toast';

/** Set the rules for a new room, or (with ?room=CODE) change them in the lobby. */
export default function Create() {
  const { room } = useLocalSearchParams();
  const { game, table } = useWwe();
  const { meta, offline } = useAuth();
  const editing = Boolean(room);
  if (!meta && offline) return <Page header={<Header title="Match rules" />}><Empty icon={WifiOff} title="You’re offline" text="Online rooms come back with your internet. Pass & Play works without it." /></Page>;
  // The form starts from the server's rules (or the room's), so it waits until they are here.
  if (!meta || (editing && table === undefined)) return <Page header={<Header title="Match rules" />}><Spinner /></Page>;
  if (!game) return <Page header={<Header title="Match rules" />}><Empty title="Not available" text="This game server doesn’t have WWE Cards yet." /></Page>;
  return <Form editing={editing} />;
}

function Form({ editing }) {
  const { game, rules, saveRules, table, send } = useWwe();
  const toast = useToast();
  const [value, setValue] = useState(() => (editing && table ? table.config : rules));
  const [sets, setSets] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    api('/wwe/sets').then((d) => {
      setSets(d.sets);
      // A set that was deleted since it was last used falls back to the built-in one.
      setValue((v) => (v.setId && !d.sets.some((s) => s.id === v.setId) ? { ...v, setId: null } : v));
    }).catch((e) => setError(e.message));
  }, []));

  const submit = async () => {
    setBusy(true);
    try {
      if (editing) {
        await send('wwe:config', { config: value });
        saveRules(value);
        success();
        router.back();
      } else {
        const { code } = await send('wwe:create', { config: value });
        saveRules(value);
        success();
        router.replace(`/wwe/room/${code}`);
      }
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title={editing ? 'Match rules' : 'New match'} right={<IconBtn icon={RotateCcw} label="Back to the standard rules" onPress={() => { setValue({ ...game.defaultConfig, setId: value.setId }); toast('Standard rules are back'); }} />} />}
      footer={<Btn title={editing ? 'Save rules' : 'Create room'} size="lg" loading={busy} disabled={!sets} onPress={submit} />}
    >
      {error && !sets ? <Empty title="Can’t load the card sets" text={error} /> : !sets ? <Spinner /> : <RulesForm value={value} onChange={setValue} game={game} sets={sets} minPlayers={editing ? table?.players.length : undefined} />}
    </Page>
  );
}
