import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, getServer, getToken, loadSession, setServer } from '../lib/api';
import { findServer, isLanAddress, ping, portOf } from '../lib/discover';
import { sendCrashes } from '../lib/crashes';
import * as repo from '../db/repo';
import * as accounts from '../platform/auth/UserAuthService';
import { closeSession, openSession, renewSession } from '../platform/auth/SessionManager';
import { settingsOnEntering, takeSettings } from '../platform/settings/AccountSettings';
import { setLanguage } from '../platform/language';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading'); // loading | out | in
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [savedConfig, setSavedConfig] = useState(null);
  const [server, setServerState] = useState(getServer());
  // Can the app reach the server? unknown | ok | down | searching | waking
  const [reach, setReach] = useState('unknown');
  const [offline, setOffline] = useState(false); // signed in from the phone's saved copy, server not reachable
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchResult, setSearchResult] = useState(null); // null | 'no-wifi' | 'not-found' | 'unsupported'
  const searching = useRef(false);

  const hasMeta = useRef(false);
  const loadMeta = useCallback(() => api('/meta').then((m) => { hasMeta.current = true; setMeta(m); sendCrashes(); }).catch(() => {}), []);

  /** The account as the server knows it. */
  const loadAccount = useCallback(async () => {
    const me = await api('/me');
    setUser(me.user);
    setSavedConfig(me.savedConfig);
    repo.cacheSet('me', me).catch(() => {});
    takeSettings(me.preferences).catch(() => {});
  }, []);

  const refresh = useCallback(async () => {
    try {
      await loadAccount();
      setOffline(false);
      setStatus('in');
      if (!hasMeta.current) loadMeta(); // the app started without internet
    } catch (e) {
      if (e.status === 401) {
        await closeSession();
        setStatus('out');
        return;
      }
      // Server unreachable (no internet, server down): open the app with this phone's saved copy of
      // the account, so the profile and its totals still show. Online rooms wait until it's back.
      const saved = await repo.cacheGet('me').catch(() => null);
      if (saved?.value?.user) {
        setUser(saved.value.user);
        setSavedConfig(saved.value.savedConfig ?? null);
        setOffline(true);
        setStatus('in');
      } else {
        setStatus((s) => (s === 'loading' ? 'offline' : s));
      }
    }
  }, [loadMeta, loadAccount]);

  const changeServer = useCallback(async (url) => {
    await setServer(url);
    setServerState(getServer());
    loadMeta();
    const ok = await ping(getServer());
    setReach(ok ? 'ok' : 'down');
  }, [loadMeta]);

  /** Is the current server answering? */
  const checkServer = useCallback(async () => {
    const ok = await ping(getServer());
    setReach(ok ? 'ok' : 'down');
    return ok;
  }, []);

  /** A free hosted server sleeps when idle and needs up to a minute to start: wait for it. */
  const wakeServer = useCallback(async () => {
    const url = getServer();
    if (!url || isLanAddress(url)) return false;
    setReach('waking');
    const end = Date.now() + 90000;
    let ok = false;
    let quick = 0;
    while (!ok && Date.now() < end && getServer() === url) {
      const began = Date.now();
      ok = await ping(url, 30000);
      if (!ok && Date.now() - began < 2000) {
        if (++quick > 3) break; // keeps failing at once: no internet
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    if (getServer() === url) setReach(ok ? 'ok' : 'down');
    return ok;
  }, []);

  /** Look for the game server on this phone's Wi-Fi and switch to it if found. */
  const searchWifi = useCallback(async () => {
    if (searching.current) return null;
    searching.current = true;
    setReach('searching');
    setSearchProgress(0);
    setSearchResult(null);
    try {
      const { found, reason } = await findServer({ port: portOf(getServer()), onProgress: setSearchProgress });
      if (found) {
        await changeServer(found);
        setReach('ok');
        if (getToken()) await refresh();
        else setStatus((st) => (st === 'offline' || st === 'loading' ? 'out' : st));
        return found;
      }
      setSearchResult(reason);
      setReach('down');
      return null;
    } finally {
      searching.current = false;
    }
  }, [changeServer, refresh]);

  /** Try again: the saved server first, then (for a Wi-Fi address) search the Wi-Fi. */
  const reconnect = useCallback(async () => {
    setReach('unknown');
    if (await checkServer()) {
      if (getToken()) await refresh();
      else setStatus((st) => (st === 'offline' ? 'out' : st));
      return true;
    }
    if (isLanAddress(getServer())) return !!(await searchWifi());
    if (!(await wakeServer())) return false;
    loadMeta();
    if (getToken()) await refresh();
    else setStatus((st) => (st === 'offline' ? 'out' : st));
    return true;
  }, [checkServer, refresh, searchWifi, wakeServer, loadMeta]);

  useEffect(() => {
    (async () => {
      const { token, serverUrl } = await loadSession();
      setServerState(serverUrl);
      const up = serverUrl ? await checkServer() : (setReach('down'), false);
      if (!up && isLanAddress(serverUrl)) {
        // The computer's Wi-Fi address changes from time to time: go and find it.
        const found = await searchWifi();
        if (found) return; // searchWifi already signed in / showed sign-in
      } else if (!up && serverUrl) {
        // Hosted server asleep: keep the app usable and finish signing in once it answers.
        wakeServer().then((ok) => {
          if (!ok) return;
          loadMeta();
          if (getToken()) refresh();
          else setStatus((st) => (st === 'offline' ? 'out' : st));
        });
      }
      loadMeta();
      if (token) await refresh();
      else setStatus('out');
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The sign-in page is always in English, so the language only changes once the app has left it.
  const speakNext = useRef(null);
  useLayoutEffect(() => {
    if (status === 'in' && speakNext.current) setLanguage(speakNext.current);
    speakNext.current = null;
  }, [status]);

  /** Somebody has signed in, whichever way they did it. */
  const enter = useCallback(async (result) => {
    if (!result) return null; // they closed Google's window
    await openSession(result);
    speakNext.current = await settingsOnEntering(result.preferences);
    setUser(result.user);
    setOffline(false);
    setStatus('in');
    loadMeta();
    loadAccount().catch(() => {});
    return result;
  }, [loadMeta, loadAccount]);
  const signIn = useCallback((login, password) => accounts.signIn(login, password).then(enter), [enter]);
  const signUp = useCallback((details) => accounts.signUp(details).then(enter), [enter]);
  const signInWithGoogle = useCallback((how) => accounts.continueWithGoogle(how).then(enter), [enter]);

  /** Something about the account has changed. A result with a token replaces the old one: it carries the name, and a new password ends the others. */
  const change = useCallback(async (result) => {
    if (!result) return null;
    if (result.token) await renewSession(result);
    setUser(result.user);
    return result.user;
  }, []);
  const rename = useCallback((username) => accounts.changeName(username).then(change), [change]);
  const changePassword = useCallback((current, password) => accounts.changePassword(current, password).then(change), [change]);
  const setEmail = useCallback((email) => accounts.setEmail(email).then(async (result) => { await change(result); return result; }), [change]);
  const connectGoogle = useCallback(() => accounts.connectGoogle().then(change), [change]);
  const disconnectGoogle = useCallback(() => accounts.disconnectGoogle().then(change), [change]);

  const logout = useCallback(async () => {
    await closeSession();
    setOffline(false);
    setUser(null);
    setSavedConfig(null);
    setStatus('out');
  }, []);
  /** The account goes for good, and with it what this phone kept for it: its matches against the computer. */
  const deleteAccount = useCallback(async (proof) => {
    await accounts.deleteAccount(proof);
    await repo.forgetOwner(String(user.id)).catch(() => {});
    await logout();
  }, [user, logout]);

  return (
    <AuthCtx.Provider value={{ status, offline, user, meta, savedConfig, setSavedConfig, server, changeServer, signIn, signUp, signInWithGoogle, rename, changePassword, setEmail, connectGoogle, disconnectGoogle, deleteAccount, logout, refresh, reach, checkServer, searchWifi, reconnect, searchProgress, searchResult }}>
      {children}
    </AuthCtx.Provider>
  );
}
