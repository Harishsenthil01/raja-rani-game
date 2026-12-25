import { api } from './api';
import { cacheGet, cacheSet } from '../db/repo';

/**
 * GET from the server, keeping the latest answer in the phone's database. Without internet
 * (or when the server is down) the saved answer is returned instead, marked with `offlineAt`.
 * Only read-only data goes through here; moves in an online game always need the server.
 */
export async function cachedApi(path) {
  const key = `GET ${path}`;
  try {
    const data = await api(path);
    cacheSet(key, data).catch(() => {});
    return data;
  } catch (e) {
    if (e.status !== 0) throw e; // a real answer from the server (e.g. signed out): don't hide it
    const saved = await cacheGet(key).catch(() => null);
    if (!saved) throw e;
    return { ...saved.value, offlineAt: saved.at };
  }
}
