import { Animated, StyleSheet, View } from 'react-native';
import { useDrift } from '../../lib/motion';
import Finished from './Finished';
import { MODES } from './local/config';
import { Desk } from './Paper';
import { PosterLogo } from '../../platform/GameLogo';

const GRID = [4, 12, 1, 19, 22, 8, 15, 23, 5, 11, 17, 2, 9, 24, 6, 21, 13, 18, 3, 25, 7, 20, 10, 16, 14];
const CALLED = [12, 1, 15, 23, 8, 5, 11, 9, 6, 13, 3];

/** Paper Bingo on the dashboard: a sheet on a school desk and the logo. */
export default function BingoPoster() {
  const a = useDrift(2800, 250);
  const float = (from, to) => a.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View style={StyleSheet.absoluteFill}>
      <Desk />
      <Animated.View style={{ position: 'absolute', right: 26, top: 12, transform: [{ translateY: float(3, -3) }, { rotate: '7deg' }] }}>
        <Finished grid={GRID} lines={[1]} called={CALLED} mode={MODES[0]} width={176} tape={false} />
      </Animated.View>
      <PosterLogo id="bingo" />
    </View>
  );
}
