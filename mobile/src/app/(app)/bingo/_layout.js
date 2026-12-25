import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Kit } from '../../../kit';
import { Notebook } from '../../../games/bingo/Paper';
import { BingoProvider, useBingo } from '../../../games/bingo/state';
import { PAPER } from '../../../games/bingo/theme';
import { onOnePhone } from '../../../games/registry';
import { Backdrop } from '../../../platform/Backdrop';
import { VoiceProvider } from '../../../state/voice';

export const unstable_settings = { anchor: 'index' };

/** Everything in Paper Bingo: its own look, its own page behind it, its own connection to the table and its own voice line. */
export default function BingoLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Kit theme={PAPER}>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: PAPER.c.bg }}>
        <Backdrop usual={<Notebook />}>
          <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
            <BingoProvider>
              <Voice>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 160 }} />
              </Voice>
            </BingoProvider>
          </View>
        </Backdrop>
      </View>
    </Kit>
  );
}

function Voice({ children }) {
  const { table } = useBingo();
  return <VoiceProvider room={table} channel="bingo:" paused={onOnePhone(usePathname())}>{children}</VoiceProvider>;
}
