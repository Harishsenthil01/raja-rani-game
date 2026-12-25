import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Btn, T } from './ui';
import { noteCrash, sendCrashes } from '../lib/crashes';
import { C } from '../lib/theme';
import { tr } from '../platform/language';

/** Shown instead of closing the app when a screen fails to draw. */
export default function Crash({ error, retry }) {
  useEffect(() => { console.warn('screen failed:', error?.message); noteCrash(error).then(sendCrashes); }, [error]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
      <T v="h1" style={{ textAlign: 'center', color: C.gold2 }}>{tr('common.crash.title')}</T>
      <T v="muted" style={{ textAlign: 'center' }}>{tr('common.crash.text')}</T>
      <Btn title={tr('common.again')} onPress={retry} />
      <Btn title={tr('common.crash.start')} variant="ghost" onPress={() => { router.replace('/'); retry(); }} />
    </View>
  );
}
