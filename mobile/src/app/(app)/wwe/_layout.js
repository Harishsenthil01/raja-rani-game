import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Kit } from '../../../kit';
import { ARENA } from '../../../games/wwe/theme';
import { ArenaBackdrop } from '../../../games/wwe/Arena';
import { WweProvider, useWwe } from '../../../games/wwe/state';
import { onOnePhone } from '../../../games/registry';
import { VoiceProvider } from '../../../state/voice';

export const unstable_settings = { anchor: 'index' };

/** Everything in WWE Cards: its own look, its own background, its own connection to the table and its own voice line. */
export default function WweLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Kit theme={ARENA}>
      <View style={{ flex: 1, backgroundColor: ARENA.c.bg }}>
        <ArenaBackdrop />
        <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
          <WweProvider>
            <Voice>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 160 }} />
            </Voice>
          </WweProvider>
        </View>
      </View>
    </Kit>
  );
}

function Voice({ children }) {
  const { table } = useWwe();
  return <VoiceProvider room={table} channel="wwe:" paused={onOnePhone(usePathname())}>{children}</VoiceProvider>;
}
