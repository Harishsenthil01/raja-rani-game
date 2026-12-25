import { Stack } from 'expo-router';
import { Kit } from '../../../kit';
import { PALACE } from '../../../games/raja-rani/theme';

export const unstable_settings = { anchor: 'index' };

/** Raja Rani against the computer. These pages are built with the shared kit, in the palace's colours. */
export default function RajaRaniComputer() {
  return <Kit theme={PALACE}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 180 }} /></Kit>;
}

// A screen that fails to draw shows this instead of closing the app.
export { default as ErrorBoundary } from '../../../components/Crash';
