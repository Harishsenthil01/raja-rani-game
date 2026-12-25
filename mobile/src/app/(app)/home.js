import RoleCard from '../../components/RoleCard';
import { defaultConfig } from '../../game/config';
import { HowSheet } from '../../games/raja-rani/HowTo';
import { solo } from '../../games/raja-rani/computer/match';
import { PALACE } from '../../games/raja-rani/theme';
import { Kit } from '../../kit';
import GameHome from '../../platform/GameHome';
import { CardHero } from '../../platform/GameLogo';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { useRoom } from '../../state/room';
import { RoomResumeBar } from './friends';

/** Raja Rani's first page. */
export default function Home() {
  useLanguage();
  const { room } = useRoom();
  return (
    <Kit theme={PALACE}>
      <GameHome
        id="raja-rani" game={solo.game} base="" hero={<Hero />} resume={<RoomResumeBar room={room} />} HowSheet={HowSheet}
        short={[1, 2, 3, 4].map((n) => tr(`raja.short.${n}`))}
      />
    </Kit>
  );
}

const ROLES = defaultConfig().roles;
const FAN = [3, 1, 4, 2, 0]; // the Raja is in the middle
const Hero = () => <CardHero id="raja-rani" wide={77} card={(i) => <RoleCard role={ROLES[FAN[i]]} rank={FAN[i] + 1} size="tile" showAmount={false} />} />;
