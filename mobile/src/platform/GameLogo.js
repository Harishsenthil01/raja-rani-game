/**
 * The name of a game as its logo. They are pictures, drawn by mobile/art/names/make.mjs, and all have the same shape, so
 * they stand equally large everywhere. Ace in Cards draws its own (games/ace/Deco.js). A new game adds its picture here.
 */
import { useWindowDimensions, Animated, Image, View } from 'react-native';
import { useArrive, useDrift } from '../lib/motion';
import { tr } from './language';

const LOGOS = {
  'raja-rani': require('../../assets/names/raja-rani.png'),
  wwe: require('../../assets/names/wwe.png'),
  bingo: require('../../assets/names/bingo.png'),
  cricket: require('../../assets/names/cricket.png'),
};

export default function GameLogo({ id, height, style }) {
  return <Image source={LOGOS[id]} style={[{ width: height * 1.5, height }, style]} resizeMode="contain" fadeDuration={0} accessible={false} />;
}

/** The logo on a game's tile on the dashboard: at the left, a little smaller on a narrow phone, so that the cards beside it keep their room. */
export function PosterLogo({ id }) {
  const { width } = useWindowDimensions();
  const height = Math.min(114, width * 0.285);
  return <GameLogo id={id} height={height} style={{ position: 'absolute', left: 8, top: 74 - height / 2 }} />;
}

export const HERO = 236; // as high as the picture on the first page of every game
const FAN = [[-26, -104, 30, 0.8], [-13, -58, 9, 0.92], [26, 104, 30, 0.8], [13, 58, 9, 0.92], [0, 0, 0, 1.06]]; // turned how far, where, how large

/** The picture on the first page: five cards spread out like a hand, and the logo in front of them. `card(i, width)`: from the left outwards in, the last one in the middle. */
export function CardHero({ id, card, wide = 102, logo = 146 }) {
  const { width } = useWindowDimensions();
  const drift = useDrift(2600);
  const enter = useArrive(60);
  const w = Math.min(wide, width * 0.25 * (wide / 102));
  const reach = Math.min(1.08, width / 375);
  return (
    <View style={{ height: HERO, width: '100%', alignItems: 'center' }} accessible accessibilityRole="header" accessibilityLabel={tr(`common.game.${id}`)}>
      {FAN.map(([turn, x, y, size], i) => (
        <Animated.View key={i} style={{ position: 'absolute', top: 6, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [0, x * reach] }) }, { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [y + 3, y - 3] }) }, { rotate: enter.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${turn}deg`] }) }, { scale: size }] }}>
          {card(i, w)}
        </Animated.View>
      ))}
      <Animated.View style={{ position: 'absolute', bottom: 0, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}><GameLogo id={id} height={logo} /></Animated.View>
    </View>
  );
}
