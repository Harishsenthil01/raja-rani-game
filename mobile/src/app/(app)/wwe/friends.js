import Resume from '../../../games/wwe/Resume';
import { localGame } from '../../../games/wwe/local/match';
import { useSkin } from '../../../games/wwe/skin';
import { useWwe } from '../../../games/wwe/state';
import { api } from '../../../lib/api';
import FriendsPage from '../../../platform/FriendsPage';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function WweFriends() {
  useLanguage();
  const { parts, phone, gameId, base, setsPath, tr } = useSkin();
  const live = useWwe();
  const { rules, saveRules } = live;
  // The rules used last time, unless their card set has been deleted since.
  const last = async () => {
    const sets = rules.setId ? await api(setsPath).then((d) => d.sets).catch(() => null) : null;
    return sets && !sets.some((s) => s.id === rules.setId) ? { ...rules, setId: null } : rules;
  };
  return (
    <FriendsPage
      id={gameId} base={base} live={live} limits={localGame} rules={last} Resume={Resume} leaving={tr('wwe.leave.playing')}
      choice={parts.Formats && <parts.Formats value={rules.setId ?? phone.firstSets[0].id} sets={phone.firstSets} onChange={(setId) => saveRules({ ...rules, setId, cardLimit: 0 })} />}
    />
  );
}
