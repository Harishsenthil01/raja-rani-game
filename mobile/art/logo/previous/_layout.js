import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Stack, ThemeProvider, DarkTheme, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Cinzel_700Bold, Cinzel_800ExtraBold } from '@expo-google-fonts/cinzel';
import {
  BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold, BarlowCondensed_800ExtraBold_Italic, BarlowCondensed_900Black, BarlowCondensed_900Black_Italic,
} from '@expo-google-fonts/barlow-condensed';
import { AbrilFatface_400Regular } from '@expo-google-fonts/abril-fatface';
import { Chewy_400Regular } from '@expo-google-fonts/chewy';
import { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Jost_500Medium, Jost_600SemiBold, Jost_700Bold } from '@expo-google-fonts/jost';
import { Kalam_700Bold } from '@expo-google-fonts/kalam';
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { AuthProvider } from '../state/auth';
import { RoomProvider, useRoom } from '../state/room';
import { VoiceProvider } from '../state/voice';
import { ToastProvider } from '../state/toast';
import { CurtainProvider } from '../platform/Curtain';
import { gameAt, onOnePhone } from '../games/registry';
import { RETRO } from '../platform/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Upright everywhere except at the card table (the room screen turns it sideways while playing).
if (Platform.OS !== 'web') ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent', card: 'transparent' } };

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Cinzel_700Bold, Cinzel_800ExtraBold, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold, BarlowCondensed_800ExtraBold_Italic, BarlowCondensed_900Black, BarlowCondensed_900Black_Italic,
    Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
    Chewy_400Regular, Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold, Kalam_700Bold,
    AbrilFatface_400Regular, Jost_500Medium, Jost_600SemiBold, Jost_700Bold,
  });
  const ready = loaded || !!error;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  return (
    <SafeAreaProvider>
      <View style={s.root}>
        <Court />
        {ready && (
          <ThemeProvider value={theme}>
            <ToastProvider>
              <AuthProvider>
                <RoomProvider>
                  <RajaRaniVoice>
                    <CurtainProvider>
                      <SideInsets>
                        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 180 }} />
                      </SideInsets>
                    </CurtainProvider>
                  </RajaRaniVoice>
                </RoomProvider>
              </AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        )}
      </View>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

/**
 * The palace stays put behind every Raja Rani screen; those are transparent glass on top. Other screens
 * bring their own background, so it's only put up the first time Raja Rani opens (never while the app starts).
 */
function Court() {
  const here = gameAt(usePathname())?.id === 'raja-rani';
  const [up, setUp] = useState(here);
  if (here && !up) setUp(true);
  return up && (
    <>
      <Palace />
      <LinearGradient colors={['rgba(10,4,26,0.25)', 'rgba(10,4,26,0.5)', 'rgba(8,3,20,0.72)']} style={StyleSheet.absoluteFill} />
    </>
  );
}

/** Raja Rani's voice line. It stays on around the app, and hangs up while you play on one phone or are in another game, which has its own. */
function RajaRaniVoice({ children }) {
  const { room } = useRoom();
  const path = usePathname();
  const game = gameAt(path);
  return <VoiceProvider room={room} paused={onOnePhone(path) || (!!game && game.id !== 'raja-rani')}>{children}</VoiceProvider>;
}

/** Keep every screen clear of the notch and navigation buttons when the phone is sideways. A game that paints to the edges does this itself. */
function SideInsets({ children }) {
  const insets = useSafeAreaInsets();
  const edges = gameAt(usePathname())?.edges;
  return <View style={{ flex: 1, paddingLeft: edges ? 0 : insets.left, paddingRight: edges ? 0 : insets.right }}>{children}</View>;
}

/**
 * The palace art is landscape (1.6 : 1). Plain "cover" scaling crops a phone screen to wherever it lands,
 * so measure the screen and pin the palace to the bottom centre: the main dome and golden gate sit in the
 * middle on every phone, tablet and window, and the night sky (the picture's own top colour) fills above.
 */
const RATIO = 1800 / 1125;
function Palace() {
  const [box, setBox] = useState(null);
  let img = null;
  if (box) {
    const h = Math.max(box.h * 0.72, box.w / RATIO);
    const w = h * RATIO;
    img = { width: w, height: h, left: (box.w - w) / 2, top: box.h - h };
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#0b0421', overflow: 'hidden' }]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {img && <Image source={require('../../assets/palace.png')} style={{ position: 'absolute', ...img }} resizeMode="stretch" />}
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: RETRO.c.bg } });
