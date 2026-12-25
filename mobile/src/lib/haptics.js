import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { prefs } from '../platform/settings/preferences';
import { play } from '../platform/sound/Sounds';

/** What a player feels and hears, the same in every game. Both can be switched off in the settings. */
const feel = (sound, buzz) => () => {
  play(sound);
  if (buzz && Platform.OS !== 'web' && prefs().vibration) buzz().catch(() => {});
};
const push = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

export const tap = feel('tap', () => Haptics.selectionAsync()); // a button
export const bump = feel('card', push); // a card lands, or something big moves
export const mark = feel('mark', push); // a cross on a sheet of paper
export const success = feel('good', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const fail = feel('bad', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
export const warn = feel('turn', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)); // it is your turn, or the phone goes on to you
export const win = feel('win', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)); // the end of a match
/** Only to hear: a card on its way, also somebody else's. */
export const card = feel('card');
