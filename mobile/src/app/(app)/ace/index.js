import { Animated } from 'react-native';
import { Emblem, Panels, Title } from '../../../games/ace/Deco';
import { OpenFan } from '../../../games/ace/Poster';
import Resume from '../../../games/ace/Resume';
import { HowSheet } from '../../../games/ace/Sheets';
import { localGame } from '../../../games/ace/local/match';
import { useAce } from '../../../games/ace/state';
import { useArrive } from '../../../lib/motion';
import GameHome from '../../../platform/GameHome';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function AceHome() {
  useLanguage();
  const { table } = useAce();
  return <GameHome id="ace" game={localGame} base="/ace" hero={<Hero />} table={table} Resume={Resume} HowSheet={HowSheet} Deco={Panels} short={[1, 2, 3, 4].map((n) => tr(`ace.short.${n}`))} />;
}

/** The name of the game over a hand of cards. */
function Hero() {
  const enter = useArrive(60);
  return (
    <Animated.View style={{ height: 236, alignItems: 'center', opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }) }}>
      <Emblem size={44} style={{ marginBottom: -4 }} />
      <Title size={55} />
      <OpenFan w={65} spread={14} style={{ marginTop: 14 }} />
    </Animated.View>
  );
}
