import { MiniCard } from '../../../games/wwe/Card';
import Resume from '../../../games/wwe/Resume';
import { HowSheet } from '../../../games/wwe/Sheets';
import { localGame } from '../../../games/wwe/local/match';
import { SAMPLES } from '../../../games/wwe/samples';
import { useWwe } from '../../../games/wwe/state';
import GameHome from '../../../platform/GameHome';
import { CardHero } from '../../../platform/GameLogo';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function WweHome() {
  useLanguage();
  const { table } = useWwe();
  return (
    <GameHome
      id="wwe" game={localGame} base="/wwe" hero={<Hero />} table={table} Resume={Resume} HowSheet={HowSheet}
      short={[1, 2, 3, 4].map((n) => tr(`wwe.short.${n}`))} cards={{ title: tr('wwe.manager'), to: '/wwe/sets' }}
    />
  );
}

const FAN = [1, 0, 3, 4, 2]; // which of the samples, the last one is in the middle
const Hero = () => <CardHero id="wwe" card={(i, w) => <MiniCard card={SAMPLES[FAN[i]]} width={w} />} />;
