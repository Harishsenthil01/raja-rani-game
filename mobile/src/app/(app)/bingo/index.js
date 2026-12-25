import { Animated, useWindowDimensions, View } from 'react-native';
import { Star } from '../../../games/bingo/Paper';
import Resume from '../../../games/bingo/Resume';
import { HowSheet } from '../../../games/bingo/Sheets';
import { localGame } from '../../../games/bingo/local/match';
import { useBingo } from '../../../games/bingo/state';
import { useArrive, useDrift } from '../../../lib/motion';
import GameHome from '../../../platform/GameHome';
import GameLogo, { HERO } from '../../../platform/GameLogo';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

export default function BingoHome() {
  useLanguage();
  const { table } = useBingo();
  return <GameHome id="bingo" game={localGame} base="/bingo" hero={<Hero />} table={table} Resume={Resume} HowSheet={HowSheet} short={[1, 2, 3, 4].map((n) => tr(`bingo.short.${n}`))} />;
}

/** The logo on squared paper, with a star that somebody has drawn. */
function Hero() {
  const drift = useDrift(2600);
  const enter = useArrive(60);
  const { width } = useWindowDimensions();
  const float = (from, to) => drift.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View style={{ height: HERO, width: '100%', alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="header" accessibilityLabel={tr('common.game.bingo')}>
      <Animated.View style={{ transform: [{ translateY: float(2, -2) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}><GameLogo id="bingo" height={Math.min(214, (width - 40) / 1.5)} /></Animated.View>
      {width >= 390 && <Animated.View style={{ position: 'absolute', left: 6, top: 6, transform: [{ translateY: float(-3, 3) }] }}><Star size={40} /></Animated.View>}
    </View>
  );
}
