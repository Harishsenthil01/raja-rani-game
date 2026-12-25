import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Kit, T } from '../kit';
import { noteCrash, sendCrashes } from '../lib/crashes';
import { RetroBackdrop } from './Brand';
import { RETRO } from './theme';
import { tr } from './language';

/** Every shared screen (sign-in, dashboard, profile): Retro Game's colours on its own background. */
export function RetroScreen({ children }) {
  return (
    <Kit theme={RETRO}>
      <View style={{ flex: 1, backgroundColor: RETRO.c.bg }}>
        <RetroBackdrop />
        {children}
      </View>
    </Kit>
  );
}

/** Shown instead of closing the app when a screen fails to draw. */
export function Crash({ error, retry }) {
  useEffect(() => { console.warn('screen failed:', error?.message); noteCrash(error).then(sendCrashes); }, [error]);
  return (
    <RetroScreen>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
        <T v="h1" style={{ textAlign: 'center' }}>{tr('common.crash.title')}</T>
        <T v="muted" style={{ textAlign: 'center' }}>{tr('common.crash.text')}</T>
        <Btn title={tr('common.again')} onPress={retry} />
        <Btn title={tr('common.crash.start')} variant="ghost" onPress={() => { router.replace('/'); retry(); }} />
      </View>
    </RetroScreen>
  );
}
