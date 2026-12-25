import { Tape } from '../../../games/bingo/Paper';
import Resume from '../../../games/bingo/Resume';
import { localGame } from '../../../games/bingo/local/match';
import { useBingo } from '../../../games/bingo/state';
import FriendsPage from '../../../platform/FriendsPage';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function BingoFriends() {
  useLanguage();
  const live = useBingo();
  return <FriendsPage id="bingo" base="/bingo" live={live} limits={localGame} rules={() => ({ ...live.rules, name: '' })} Resume={Resume} ornament={<Tape w={72} turn={4} style={{ top: -12, right: 26 }} />} />;
}
