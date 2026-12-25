import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { RotateCcw } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Btn, Header, IconBtn, Page, Panel, Spinner } from '../../../../kit';
import { CardSets, MoreRules } from '../../../../games/wwe/Rules';
import { fail } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';
import { useSkin } from '../../../../games/wwe/skin';

/** The rules of Pass & Play that rarely change. Every choice is kept at once. */
export default function PassRules() {
  const { parts, phone, tr } = useSkin();
  const { deckOf, localGame, readRules, saveRules } = phone;
  useLanguage();
  const toast = useToast();
  const [value, setValue] = useState(null);
  const [sets, setSets] = useState(phone.firstSets);
  useEffect(() => {
    readRules().then(setValue, () => setValue(localGame.defaultConfig));
    phone.allSets().then(setSets).catch(() => {}); // without internet: only what this phone has
  }, [phone, localGame, readRules]);

  const keep = (next) => { setValue(next); saveRules(next); };
  const set = async (patch) => {
    const before = value;
    keep({ ...value, ...patch });
    if (!patch.setId) return;
    // Fetch its cards now, so the set works without internet later.
    try {
      await deckOf(patch.setId);
    } catch (e) {
      keep(before);
      fail();
      toast(tr('wwe.set.notHere', { why: e.message }), 'error');
    }
  };
  const reset = () => { keep({ ...localGame.defaultConfig, setId: value.setId }); toast(tr('common.new.standard.done')); };

  return (
    <Page
      header={<Header title={tr('wwe.set.moreTitle')} sub={tr('common.pass')} right={<IconBtn icon={RotateCcw} label={tr('common.new.standard')} disabled={!value} onPress={reset} />} />}
      footer={<Btn title={tr('common.done')} size="lg" onPress={() => router.back()} />}
    >
      {!value ? <Spinner /> : (
        <>
          {!parts.Formats && <Panel><CardSets value={value} set={set} sets={sets} /></Panel>}
          <MoreRules value={value} set={set} rules={localGame.rules} />
        </>
      )}
    </Page>
  );
}
