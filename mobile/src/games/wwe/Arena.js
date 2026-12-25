import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Text from '../../lib/Text';
import { themed } from './skin';
import { ARENA } from './theme';

/** The arena behind every WWE Cards screen. `dim` for screens with a lot to read. */
export function ArenaBackdrop({ dim }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ARENA.c.bg }]}>
      <Image source={require('../../../assets/arena.jpg')} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: dim ? 0.5 : 1 }]} resizeMode="cover" />
      <LinearGradient colors={['rgba(10,9,12,0.15)', 'rgba(10,9,12,0.25)', 'rgba(10,9,12,0.88)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Text on a slanted block, for titles and announcements. */
export function Slab({ children, color, ink = '#fff', size = 22, style }) {
  const { c, f, s } = useLook();
  return (
    <View style={[s.slab, { backgroundColor: color ?? c.accent, paddingHorizontal: size * 0.6, borderRadius: size * 0.14 }, style]}>
      <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.28, letterSpacing: size * 0.03, color: ink, textTransform: 'uppercase', transform: [{ skewX: '10deg' }] }} numberOfLines={1}>{children}</Text>
    </View>
  );
}

const useLook = themed(() => ({ slab: { alignSelf: 'center', transform: [{ skewX: '-10deg' }] } }));
