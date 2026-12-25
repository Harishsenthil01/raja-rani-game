import { CardArt } from '../../../games/wwe/Card';
import CreditsPage from '../../../games/wwe/CreditsPage';
import { CREDITS } from '../../../games/wwe/photos';
import { T } from '../../../kit';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function WweCredits() {
  useLanguage();
  return (
    <CreditsPage
      people={CREDITS} photoOf={(id) => <CardArt art={{ stock: id }} small />}
      below={<T v="small">{tr('wwe.credits.wwe')}</T>}
    />
  );
}
