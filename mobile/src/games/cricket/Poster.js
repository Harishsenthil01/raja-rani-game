import { Animated, Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useDrift } from '../../lib/motion';
import { MiniCard } from './Card';
import { fanOf } from './samples';
import { PosterLogo } from '../../platform/GameLogo';

const PLACE = [[-15, -56, 16], [15, 56, 16], [0, 0, 0]];
const CARDS = [fanOf('ipl')[2], fanOf('odi')[4], fanOf('odi')[2]];

/** Cricket Cards on the dashboard: the ground at night, an IPL card and two ODI cards. */
export default function CricketPoster() {
  const a = useDrift(2700, 900);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={require('../../../assets/cricket-ground-wide.jpg')} style={s.ground} resizeMode="cover" />
      <LinearGradient colors={['rgba(11,11,38,0.9)', 'rgba(11,11,38,0.42)', 'rgba(11,11,38,0)']} start={{ x: 0, y: 0.6 }} end={{ x: 1, y: 0.4 }} style={StyleSheet.absoluteFill} />
      <View style={s.cards}>
        {PLACE.map(([turn, x, y], i) => (
          <Animated.View key={i} style={{ position: 'absolute', transform: [{ translateX: x }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [y + 3, y - 4 - i] }) }, { rotate: `${turn}deg` }] }}>
            <MiniCard card={CARDS[i]} width={i === 2 ? 86 : 78} />
          </Animated.View>
        ))}
      </View>
      <PosterLogo id="cricket" />
    </View>
  );
}

const s = StyleSheet.create({
  ground: { position: 'absolute', width: '100%', height: '150%', top: '-14%' },
  cards: { position: 'absolute', right: 100, top: 32, alignItems: 'center' },
});
