import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../state/auth';
import { useRoom } from '../state/room';
import { useToast } from '../state/toast';
import { api } from '../lib/api';
import ConfigEditor, { configProblems } from './ConfigEditor';
import { Btn, Header, Page, Row, Spinner, T, Toggle } from './ui';
import { fail, success } from '../lib/haptics';
import { tr } from '../platform/language';

/** mode "draft": customise, then create a room. mode "room": the host edits the live room. */
export default function ConfigScreen({ mode }) {
  const { meta, savedConfig, setSavedConfig } = useAuth();
  const { room, emit } = useRoom();
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  const [saveDefault, setSaveDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (cfg || !meta) return;
    setCfg(JSON.parse(JSON.stringify(mode === 'room' && room ? room.config : savedConfig ?? meta.defaultConfig)));
  }, [meta, room, savedConfig, mode, cfg]);
  if (!cfg || !meta) return <Spinner />;
  const problems = configProblems(cfg, meta.limits);
  const seated = room ? room.players.filter((p) => !p.left).length : 0;

  const submit = async () => {
    setBusy(true);
    try {
      if (saveDefault) {
        await api('/me/config', { method: 'PUT', body: { config: cfg } }).then((r) => setSavedConfig(r.config ?? cfg)).catch(() => {});
      }
      if (mode === 'room') {
        await emit('room:config', { config: cfg });
        success();
        toast(tr('raja.cfg.saved'), 'success');
        router.back();
      } else {
        const res = await emit('room:create', { config: cfg });
        success();
        router.replace(`/room/${res.code}`);
      }
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title={tr(mode === 'room' ? 'common.settings' : 'raja.cfg.customize')} sub={mode === 'room' ? tr('common.room', { code: room?.code }) : tr('raja.cfg.roles.sub')} />}
      footer={(
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="muted">{tr('raja.cfg.default')}</T>
            <Toggle value={saveDefault} onChange={setSaveDefault} label={tr('raja.cfg.default')} />
          </Row>
          <Btn title={mode === 'room' ? tr('raja.cfg.save') : tr('common.create')} size="lg" loading={busy} disabled={problems.length > 0} onPress={submit} />
        </>
      )}
    >
      <ConfigEditor value={cfg} onChange={setCfg} meta={meta} minPlayers={mode === 'room' ? Math.max(3, seated) : 3} />
      <Btn title={tr('raja.classic')} variant="ghost" size="sm" onPress={() => setCfg(JSON.parse(JSON.stringify(meta.defaultConfig)))} />
    </Page>
  );
}
