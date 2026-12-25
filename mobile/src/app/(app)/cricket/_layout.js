import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Kit } from '../../../kit';
import { Ground } from '../../../games/cricket/Deco';
import CricketSkin from '../../../games/cricket/skin';
import { GROUND } from '../../../games/cricket/theme';
import { WweProvider, useWwe } from '../../../games/wwe/state';
import { onOnePhone } from '../../../games/registry';
import { VoiceProvider } from '../../../state/voice';

export const unstable_settings = { anchor: 'index' };

/**
 * Everything in Cricket Cards: its own look and ground, its own connection to the table and its own voice line. Most of
 * its pages are those of WWE Cards; inside <CricketSkin> they are cricket's, down to the last word.
 */
export default function CricketLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Kit theme={GROUND}>
      <CricketSkin>
        <View style={{ flex: 1, backgroundColor: GROUND.c.bg }}>
          <Ground />
          <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
            <WweProvider gameId="cricket">
              <Voice>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 160 }} />
              </Voice>
            </WweProvider>
          </View>
        </View>
      </CricketSkin>
    </Kit>
  );
}

function Voice({ children }) {
  const { table } = useWwe();
  return <VoiceProvider room={table} channel="cricket:" paused={onOnePhone(usePathname())}>{children}</VoiceProvider>;
}
