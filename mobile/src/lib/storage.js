import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Secrets (the login token) live in the platform keystore: Android Keystore / iOS Keychain.
 * The web preview has no keystore, so it falls back to localStorage there.
 */
const web = Platform.OS === 'web';
export const secure = {
  get: async (k) => (web ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k)),
  set: async (k, v) => (web ? globalThis.localStorage?.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: async (k) => (web ? globalThis.localStorage?.removeItem(k) : SecureStore.deleteItemAsync(k)),
};
