import { Platform } from 'react-native';

/* Find a Raja Rani server on the phone's Wi-Fi: ask every address on the local network
   (x.y.z.1–254) for /api/health and keep the first that answers as Raja Rani. */

let Network = null;
try {
  Network = require('expo-network');
} catch {}

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

export function isLanAddress(url) {
  try {
    const host = new URL(url).hostname;
    return isPrivate(host) || host === 'localhost' || host.endsWith('.local');
  } catch {
    return false;
  }
}

export async function ping(base, timeout = 4000) {
  if (!base) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    return res.ok && body.app === 'raja-rani';
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/**
 * @returns {Promise<{ found: string|null, reason?: 'no-wifi'|'not-found'|'unsupported' }>}
 */
export async function findServer({ port = 4000, onProgress, signal } = {}) {
  if (Platform.OS === 'web' || !Network?.getIpAddressAsync) return { found: null, reason: 'unsupported' };
  let ip = '';
  try {
    ip = await Network.getIpAddressAsync();
  } catch {}
  if (!ip || !isPrivate(ip)) return { found: null, reason: 'no-wifi' };

  const prefix = ip.split('.').slice(0, 3).join('.');
  const mine = Number(ip.split('.')[3]);
  const hosts = [];
  if (prefix === '10.0.2') hosts.push('10.0.2.2'); // Android emulator: the computer it runs on
  // Routers usually hand out low numbers first, so check those early.
  for (let i = 1; i <= 254; i++) if (i !== mine) hosts.push(`${prefix}.${i}`);

  let done = 0;
  let found = null;
  const queue = [...hosts];
  const worker = async () => {
    while (queue.length && !found && !signal?.aborted) {
      const h = queue.shift();
      const base = `http://${h}:${port}`;
      if (await ping(base, 1500)) found = found ?? base;
      done++;
      onProgress?.(done / hosts.length);
    }
  };
  await Promise.all(Array.from({ length: 48 }, worker));
  return found ? { found } : { found: null, reason: 'not-found' };
}

export function portOf(url, fallback = 4000) {
  try {
    const u = new URL(url);
    return Number(u.port) || fallback;
  } catch {
    return fallback;
  }
}
