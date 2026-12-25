import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useLanguage } from '../../platform/language/TranslationProvider';
import ConfigEditor, { configProblems } from '../../components/ConfigEditor';
import { Btn, Header, Page, Spinner, T } from '../../components/ui';
import * as repo from '../../db/repo';
import { localMeta, OFFLINE_CONFIG_KEY } from '../../lib/localMeta';
import { sanitizeConfig } from '../../game/config';
import { useToast } from '../../state/toast';
import { success } from '../../lib/haptics';
import { tr } from '../../platform/language';

/** Roles, money and rules for Pass & Play, saved on this phone. */
export default function OfflineSettings() {
  useLanguage();
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  useEffect(() => {
    repo.getSetting(OFFLINE_CONFIG_KEY)
      .then((saved) => setCfg(JSON.parse(JSON.stringify(saved ?? localMeta.defaultConfig))))
      .catch(() => setCfg(JSON.parse(JSON.stringify(localMeta.defaultConfig))));
  }, []);
  if (!cfg) return <Spinner />;
  const problems = configProblems(cfg, localMeta.limits);
  const save = async () => {
    const { config, errors } = sanitizeConfig(cfg);
    if (errors.length) {
      toast(errors[0], 'error');
      return;
    }
    try {
      await repo.setSetting(OFFLINE_CONFIG_KEY, config);
      success();
      router.back();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Page
      header={<Header title={tr('raja.cfg.roles')} sub={tr('raja.pp.saved')} />}
      footer={<Btn title={tr('common.save')} size="lg" disabled={problems.length > 0} onPress={save} />}
    >
      {problems.length > 0 && <T v="small" style={{ color: '#ff9a9a' }}>{problems[0]}</T>}
      <ConfigEditor value={cfg} onChange={setCfg} meta={localMeta} />
      <Btn title={tr('raja.classic')} variant="ghost" size="sm" onPress={() => setCfg(JSON.parse(JSON.stringify(localMeta.defaultConfig)))} />
    </Page>
  );
}
