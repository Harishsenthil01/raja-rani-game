import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../state/auth';
import { Spinner } from '../../kit';
import { RetroScreen } from '../../platform/Screen';

// The dashboard is always underneath, so Back from any game (or a link into one) leads to it.
export const unstable_settings = { anchor: 'hub' };

/** Every signed-in screen lives here, so none of them renders before the saved session has loaded. */
export default function SignedIn() {
  const { status } = useAuth();
  if (status === 'loading') return <RetroScreen><Spinner /></RetroScreen>;
  if (status === 'out') return <Redirect href="/login" />;
  if (status !== 'in') return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 180 }}>
      <Stack.Screen name="scores" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

// A screen that fails to draw shows this instead of closing the app.
export { Crash as ErrorBoundary } from '../../platform/Screen';
