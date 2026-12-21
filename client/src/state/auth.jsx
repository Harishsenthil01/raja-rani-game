import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from '../lib/api.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading'); // loading | in | out
  const [user, setUser] = useState(null);
  const [savedConfig, setSavedConfig] = useState(null);
  const [meta, setMeta] = useState(null);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setStatus('out');
      return null;
    }
    try {
      const me = await api('/me');
      setUser(me.user);
      setSavedConfig(me.savedConfig);
      setStatus('in');
      return me;
    } catch (e) {
      if (e.status === 401) tokenStore.set(null);
      setStatus(e.status === 401 ? 'out' : 'in');
      return null;
    }
  }, []);

  useEffect(() => {
    api('/meta').then(setMeta).catch(() => {});
    refresh();
  }, [refresh]);

  const authenticate = useCallback(async (mode, username, password) => {
    const res = await api(`/auth/${mode}`, { method: 'POST', body: { username, password } });
    tokenStore.set(res.token);
    setUser(res.user);
    setStatus('in');
    refresh();
  }, [refresh]);

  const rename = useCallback(async (username) => {
    const res = await api('/me', { method: 'PUT', body: { username } });
    tokenStore.set(res.token); // new token carries the new name; the socket reconnects with it
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
    setSavedConfig(null);
    setStatus('out');
  }, []);

  return (
    <AuthCtx.Provider value={{ status, user, meta, savedConfig, setSavedConfig, authenticate, rename, logout, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}
