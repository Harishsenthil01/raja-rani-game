import { Animated, Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import RoleCard from '../../components/RoleCard';
import { useDrift } from '../../lib/motion';
import { PosterLogo } from '../../platform/GameLogo';

const CARDS = [
  [{ id: 'rani', name: 'Rani', icon: 'tiara', color: 'rose', amount: 500 }, 2, -15, -52, 14],
  [{ id: 'mandri', name: 'Mandri', icon: 'scroll', color: 'teal', amount: 300 }, 3, 15, 52, 14],
  [{ id: 'raja', name: 'Raja', icon: 'crown', color: 'gold', amount: 1000 }, 1, 0, 0, 0],
];

/** Raja Rani on the dashboard: its own palace, cards and gold lettering. */
export default function RajaRaniPoster() {
  const a = useDrift(3000);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={require('../../../assets/palace.png')} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />
      <LinearGradient colors={['rgba(26,8,60,0.95)', 'rgba(38,12,84,0.6)', 'rgba(38,12,84,0.15)']} start={{ x: 0, y: 0.6 }} end={{ x: 1, y: 0.4 }} style={StyleSheet.absoluteFill} />
      <View style={s.cards}>
        {CARDS.map(([role, rank, turn, x, y], i) => (
          <Animated.View key={role.name} style={{ position: 'absolute', transform: [{ translateX: x }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [y + 3, y - 4 - i] }) }, { rotate: `${turn}deg` }] }}>
            <RoleCard role={role} rank={rank} size="tile" showAmount={false} />
          </Animated.View>
        ))}
      </View>
      <PosterLogo id="raja-rani" />
    </View>
  );
}

const s = StyleSheet.create({
  cards: { position: 'absolute', right: 96, top: 34, alignItems: 'center' },
});
