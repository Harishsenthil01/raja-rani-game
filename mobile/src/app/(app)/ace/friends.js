import { Panels } from '../../../games/ace/Deco';
import Resume from '../../../games/ace/Resume';
import { localGame } from '../../../games/ace/local/match';
import { useAce } from '../../../games/ace/state';
import FriendsPage from '../../../platform/FriendsPage';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function AceFriends() {
  useLanguage();
  const live = useAce();
  return <FriendsPage id="ace" base="/ace" live={live} limits={localGame} rules={() => live.rules} Resume={Resume} Deco={Panels} />;
}
