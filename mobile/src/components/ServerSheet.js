import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../state/auth';
import { normalizeServer } from '../lib/api';
import { isLanAddress } from '../lib/discover';
import { Radar } from 'lucide-react-native';
import { Btn, Field, Row, Sheet, T } from './ui';
import { C } from '../lib/theme';
import { tr } from '../platform/language';

/** Point the app at a game server: a hosted URL, or this computer's address on the same Wi-Fi. */
export default function ServerSheet({ open, onClose }) {
  const { server, changeServer, searchWifi, reach, searchProgress } = useAuth();
  const [value, setValue] = useState(server);
  const [state, setState] = useState(null); // null | 'testing' | 'ok' | message
  useEffect(() => {
    if (open) { setValue(server); setState(null); }
  }, [open, server]);

  const test = async () => {
    setState('testing');
    const url = normalizeServer(value);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(`${url}/api/health`, { signal: ctrl.signal });
      clearTimeout(t);
      const body = await res.json().catch(() => ({}));
      const ok = res.ok && body.app === 'raja-rani';
      setState(ok ? 'ok' : res.ok ? tr('raja.srv.other') : tr('raja.srv.error', { code: res.status }));
      return ok;
    } catch {
      setState(tr('raja.srv.none'));
      return false;
    }
  };
  const save = async () => {
    await changeServer(value);
    onClose();
  };
  const find = async () => {
    setState(null);
    const found = await searchWifi();
    if (found) {
      setValue(found);
      setState('ok');
    } else {
      setState(tr('raja.srv.wifi'));
    }
  };
  const looking = reach === 'searching';

  return (
    <Sheet open={open} onClose={onClose} title={tr('raja.srv.title')}>
      <T v="muted">{tr('raja.srv.text')}</T>
      <Field label={tr('raja.srv.address')} value={value} onChangeText={(t) => { setValue(t); setState(null); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://raja-rani.example.com" />
      {state && state !== 'testing' && (
        <T v="small" style={{ color: state === 'ok' ? C.good : C.bad }}>{state === 'ok' ? tr('raja.srv.ok') : state}</T>
      )}
      {(__DEV__ || isLanAddress(value) || isLanAddress(server)) && (
        <Btn title={looking ? tr('raja.srv.searching', { n: Math.round(searchProgress * 100) }) : tr('raja.srv.search')} variant="ghost" icon={Radar} loading={looking} onPress={find} />
      )}
      <Row>
        <Btn title={tr('raja.srv.test')} variant="ghost" flex loading={state === 'testing'} disabled={!value.trim()} onPress={test} />
        <Btn title={tr('common.save')} flex disabled={!value.trim()} onPress={save} />
      </Row>
      <View />
    </Sheet>
  );
}
