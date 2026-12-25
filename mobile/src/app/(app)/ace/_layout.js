import { Image, Platform, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Kit } from '../../../kit';
import { Hall } from '../../../games/ace/Deco';
import { BACK, FACES } from '../../../games/ace/faces';
import { AceProvider, useAce } from '../../../games/ace/state';
import { CLUB } from '../../../games/ace/theme';
import { onOnePhone } from '../../../games/registry';
import { Backdrop } from '../../../platform/Backdrop';
import { VoiceProvider } from '../../../state/voice';

export const unstable_settings = { anchor: 'index' };

/** Everything in Ace in Cards: its own look, its own room behind it, its own connection to the table and its own voice line. */
export default function AceLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Kit theme={CLUB}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: CLUB.c.bg }}>
        <Backdrop usual={<Hall />}>
          {Platform.OS === 'web' && <Deck />}
          <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
            <AceProvider>
              <Voice>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 160 }} />
              </Voice>
            </AceProvider>
          </View>
        </Backdrop>
      </View>
    </Kit>
  );
}

/** In a browser pictures are loaded when they are first shown. This has the whole deck ready before the first deal. */
const Deck = () => (
  <View style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }} pointerEvents="none" aria-hidden>
    {[BACK, ...Object.values(FACES)].map((source, i) => <Image key={i} source={source} style={{ width: 1, height: 1 }} />)}
  </View>
);

function Voice({ children }) {
  const { table } = useAce();
  return <VoiceProvider room={table} channel="ace:" paused={onOnePhone(usePathname())}>{children}</VoiceProvider>;
}
