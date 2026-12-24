import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { RotateCcw } from 'lucide-react-native';
import { Btn, Header, IconBtn, Page, Panel, Spinner } from '../../../../kit';
import { CardSets, MoreRules } from '../../../../games/wwe/Rules';
import { BASE_SET, ownSets, phoneDeck } from '../../../../games/wwe/local/cards';
import { localGame } from '../../../../games/wwe/local/match';
import { readRules, saveRules } from '../../../../games/wwe/local/rules';
import { fail } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

/** The rules of Pass & Play that rarely change. Every choice is kept at once. */
export default function PassRules() {
  const toast = useToast();
  const [value, setValue] = useState(null);
  const [sets, setSets] = useState([BASE_SET]);
  useEffect(() => {
    readRules().then(setValue, () => setValue(localGame.defaultConfig));
    ownSets().then((own) => setSets([BASE_SET, ...own])).catch(() => {}); // without internet: only what this phone has
  }, []);

  const keep = (next) => { setValue(next); saveRules(next); };
  const set = async (patch) => {
    const before = value;
    keep({ ...value, ...patch });
    if (!patch.setId) return;
    // Fetch its cards now, so the set works without internet later.
    try {
      await phoneDeck(patch.setId);
    } catch (e) {
      keep(before);
      fail();
      toast(`These cards aren’t on this phone yet. ${e.message}`, 'error');
    }
  };
  const reset = () => { keep({ ...localGame.defaultConfig, setId: value.setId }); toast('Standard rules are back'); };

  return (
    <Page
      header={<Header title="More rules" sub="Pass & Play" right={<IconBtn icon={RotateCcw} label="Back to the standard rules" disabled={!value} onPress={reset} />} />}
      footer={<Btn title="Done" size="lg" onPress={() => router.back()} />}
    >
      {!value ? <Spinner /> : (
        <>
          <Panel><CardSets value={value} set={set} sets={sets} /></Panel>
          <MoreRules value={value} set={set} rules={localGame.rules} />
        </>
      )}
    </Page>
  );
}
