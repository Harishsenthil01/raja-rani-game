import { useCallback } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';

// Everybody who wants it sideways right now. Two matches can lie on top of each other for a moment (an invitation is
// opened in the middle of one), and it doesn't matter which of them notices first that the other one is in front.
const wanting = new Set();
const settle = () => {
  if (Platform.OS !== 'web') ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock[wanting.size ? 'LANDSCAPE' : 'PORTRAIT_UP']).catch(() => {});
};

/** Turns the phone sideways while the page that uses it is in front and `on`, and upright again afterwards. */
export function useSideways(on = true) {
  useFocusEffect(useCallback(() => {
    if (!on) return undefined;
    const me = {};
    wanting.add(me);
    settle();
    return () => { wanting.delete(me); settle(); };
  }, [on]));
}
