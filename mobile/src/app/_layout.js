import { useCallback, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { DarkTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthProvider } from '../state/auth';
import { RoomProvider, useRoom } from '../state/room';
import { VoiceProvider } from '../state/voice';
import { ToastProvider } from '../state/toast';
import { CurtainProvider } from '../platform/Curtain';
import { Splash } from '../platform/Splash';
import { gameAt, onOnePhone } from '../games/registry';
import { onScreen, watchCrashes } from '../lib/crashes';
import { RETRO } from '../platform/theme';
import { TranslationProvider } from '../platform/language/TranslationProvider';
import Music from '../platform/sound/Music';

SplashScreen.preventAutoHideAsync().catch(() => {});
watchCrashes();
// Upright everywhere except at the card table (the room screen turns it sideways while playing).
if (Platform.OS !== 'web') ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent', card: 'transparent' } };

export default function RootLayout() {
  const [ready, setReady] = useState(false); // the letters, the language and the settings of this phone are there
  const [opening, setOpening] = useState(true);
  const opened = useCallback(() => setOpening(false), []);

  return (
    <SafeAreaProvider>
      <View style={s.root}>
        <Court />
        <TranslationProvider onReady={() => setReady(true)}>
          <ThemeProvider value={theme}>
            <Music />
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
        </TranslationProvider>
        {opening && <Splash ready={ready} onDone={opened} />}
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
  const path = usePathname();
  onScreen(path);
  const edges = gameAt(path)?.edges;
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
