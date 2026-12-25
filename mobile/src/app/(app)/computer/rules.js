import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import ConfigEditor, { configProblems } from '../../../components/ConfigEditor';
import { Btn, Header, Page, Spinner, T } from '../../../components/ui';
import * as repo from '../../../db/repo';
import { sanitizeConfig } from '../../../game/config';
import { success } from '../../../lib/haptics';
import { localMeta } from '../../../lib/localMeta';
import { said, tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { useToast } from '../../../state/toast';

const KEY = 'solo.raja-rani';
const copy = (x) => JSON.parse(JSON.stringify(x));

/** Roles, money and rules for playing against the computer. They are kept with the rest of the setup. */
export default function SoloRules() {
  const toast = useToast();
  const [saved, setSaved] = useState(null);
  const [cfg, setCfg] = useState(null);
  useLanguage();
  useEffect(() => {
    repo.getSetting(KEY).catch(() => null).then((s) => { setSaved(s ?? {}); setCfg(copy({ ...localMeta.defaultConfig, ...s?.rules })); });
  }, []);
  if (!cfg) return <Spinner />;
  const problems = configProblems(cfg, localMeta.limits);
  const save = async () => {
    const { config, errors } = sanitizeConfig(cfg);
    if (errors.length) return toast(said(errors[0]), 'error');
    try {
      await repo.setSetting(KEY, { ...saved, rules: config });
      success();
      router.back();
    } catch (e) {
      toast(e.message, 'error');
    }
    return undefined;
  };
  return (
    <Page
      header={<Header title={tr('raja.customize')} sub={tr('computer.mode.solo')} />}
      footer={<Btn title={tr('common.save')} size="lg" disabled={problems.length > 0} onPress={save} />}
    >
      {problems.length > 0 && <T v="small" style={{ color: '#ff9a9a' }}>{problems[0]}</T>}
      <ConfigEditor value={cfg} onChange={setCfg} meta={localMeta} solo />
      <Btn title={tr('raja.classic')} variant="ghost" size="sm" onPress={() => setCfg(copy(localMeta.defaultConfig))} />
    </Page>
  );
}
