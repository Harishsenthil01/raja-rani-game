import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { secure } from './storage';
import { isLanAddress } from './discover';
import { said, tr } from '../platform/language';

const TOKEN_KEY = 'rr_token';
const SERVER_KEY = 'rr_server';

// Where the online game server lives. A release build gets it at build time
// (EXPO_PUBLIC_SERVER_URL=https://your-server … npm run apk); no computer or Wi-Fi address is built in.
// Players can still enter an address on the sign-in screen. Empty = online play isn't set up.
const builtIn = process.env.EXPO_PUBLIC_SERVER_URL || Constants.expoConfig?.extra?.serverUrl || '';
let serverUrl = builtIn || (Platform.OS === 'web' && __DEV__ ? 'http://localhost:4000' : '');
/** The address and its settings only show in builds made without a server (for developers). */
export const showServer = !builtIn;
let token = null;

export const normalizeServer = (u) => {
  let s = String(u || '').trim().replace(/\/+$/, '');
  if (s && !/^https?:\/\//i.test(s)) s = `http://${s}`;
  return s;
};

export async function loadSession() {
  const [t, s] = await Promise.all([secure.get(TOKEN_KEY), secure.get(SERVER_KEY)]);
  token = t;
  // With a built-in server there is no address setting, so drop one saved by an earlier version.
  if (s && !builtIn) serverUrl = s;
  else if (s) await secure.del(SERVER_KEY);
  return { token, serverUrl };
}
export const getToken = () => token;
export const getServer = () => serverUrl;
export async function setToken(t) {
  token = t || null;
  if (t) await secure.set(TOKEN_KEY, t);
  else await secure.del(TOKEN_KEY);
}
export async function setServer(u) {
  serverUrl = normalizeServer(u);
  await secure.set(SERVER_KEY, serverUrl);
}

export class ApiError extends Error {
  /** `data`: everything the server said, for screens that go on from an error. */
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/** `raw: { bytes, type }` sends a file (a photo) as it is instead of JSON. */
export async function api(path, { method = 'GET', body, raw, timeout = method === 'POST' && !isLanAddress(serverUrl) ? 75000 : 12000 } = {}) {
  if (!serverUrl) throw new ApiError(0, tr('common.error.noServer'));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${serverUrl}/api${path}`, {
      method,
      signal: ctrl.signal,
      headers: { 'content-type': raw?.type ?? 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: raw ? raw.bytes : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, tr('common.error.unreachable'));
  } finally {
    clearTimeout(timer);
  }
  // The host answers 502–504 itself while a sleeping server starts: same as "not reachable yet".
  if (res.status >= 502 && res.status <= 504) throw new ApiError(0, tr('common.error.waking'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, said(data.error) || tr('common.error.any'), data);
  return data;
}
