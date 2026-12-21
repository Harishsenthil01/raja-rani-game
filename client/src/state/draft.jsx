import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './auth.jsx';

// The config a host is preparing before the room exists (Create → Customize → Create).
const DraftCtx = createContext(null);
export const useDraft = () => useContext(DraftCtx);
const KEY = 'rr.draft';

export function DraftProvider({ children }) {
  const { meta, savedConfig } = useAuth();
  const [draft, setDraft] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY));
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!draft && meta) setDraft(structuredClone(savedConfig ?? meta.defaultConfig));
  }, [draft, meta, savedConfig]);
  useEffect(() => {
    if (draft) sessionStorage.setItem(KEY, JSON.stringify(draft));
  }, [draft]);
  const reset = (cfg) => setDraft(structuredClone(cfg ?? savedConfig ?? meta.defaultConfig));
  return <DraftCtx.Provider value={{ draft, setDraft, reset }}>{children}</DraftCtx.Provider>;
}
