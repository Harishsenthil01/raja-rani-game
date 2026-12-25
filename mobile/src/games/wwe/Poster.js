import { Animated, Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MiniCard } from './Card';
import { SAMPLES } from './samples';
import { useDrift } from '../../lib/motion';
import { PosterLogo } from '../../platform/GameLogo';

const PLACE = [[-15, -56, 16], [15, 56, 16], [0, 0, 0]];

/** WWE Cards on the dashboard: the arena and three trump cards. */
export default function WwePoster() {
  const a = useDrift(2700, 500);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={require('../../../assets/arena.jpg')} style={s.arena} resizeMode="cover" />
      <LinearGradient colors={['rgba(8,7,10,0.94)', 'rgba(20,6,10,0.55)', 'rgba(20,6,10,0.05)']} start={{ x: 0, y: 0.6 }} end={{ x: 1, y: 0.4 }} style={StyleSheet.absoluteFill} />
      <View style={s.cards}>
        {PLACE.map(([turn, x, y], i) => (
          <Animated.View key={i} style={{ position: 'absolute', transform: [{ translateX: x }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [y + 3, y - 4 - i] }) }, { rotate: `${turn}deg` }] }}>
            <MiniCard card={SAMPLES[i]} width={i === 2 ? 86 : 78} />
          </Animated.View>
        ))}
      </View>
      <PosterLogo id="wwe" />
    </View>
  );
}

const s = StyleSheet.create({
  arena: { position: 'absolute', width: '100%', height: '320%', top: '-88%' },
  cards: { position: 'absolute', right: 100, top: 32, alignItems: 'center' },
});
