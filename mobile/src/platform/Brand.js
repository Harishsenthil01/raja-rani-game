import { Image, StyleSheet, View } from 'react-native';
import { LOGO, NIGHT, WORDMARK } from './logo';
import { RETRO } from './theme';

/** RETRO GAME on one line. `height` is the height it takes up. */
export function Wordmark({ height = 40, style }) {
  return <Image source={WORDMARK.src} style={[{ height, width: (height * WORDMARK.w) / WORDMARK.h }, style]} resizeMode="contain" fadeDuration={0} accessible accessibilityRole="header" accessibilityLabel="Retro Game" />;
}

/** The whole logo, the same picture as the app's icon and its opening. */
export function Logo({ height = 200, style }) {
  return <Image source={LOGO.src} style={[{ height, width: (height * LOGO.w) / LOGO.h }, style]} resizeMode="contain" fadeDuration={0} accessible accessibilityRole="header" accessibilityLabel="Retro Game" />;
}

/** Retro Game's background: petrol night with rays of light, the same as behind the opening. */
export function RetroBackdrop() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: RETRO.c.bg, overflow: 'hidden' }]}>
      <Image source={NIGHT} style={{ width: '100%', height: '100%' }} resizeMode="cover" fadeDuration={0} />
    </View>
  );
}
