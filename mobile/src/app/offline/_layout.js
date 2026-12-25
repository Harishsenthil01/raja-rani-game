import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../state/auth';

/**
 * Pass & Play is part of Raja Rani, so it opens once you're signed in. From then on it needs no server
 * and no internet: the phone keeps its own copy of the account.
 */
export default function OfflineLayout() {
  const { status } = useAuth();
  if (status !== 'in') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade', animationDuration: 180 }} />;
}

// A screen that fails to draw shows this instead of closing the app.
export { default as ErrorBoundary } from '../../components/Crash';
