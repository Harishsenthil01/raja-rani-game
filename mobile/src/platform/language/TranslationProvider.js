import { useEffect, useState, useSyncExternalStore } from 'react';
import { loadSession } from '../../lib/api';
import { loadLetters } from '../../lib/letters';
import { loadPrefs } from '../settings/preferences';
import { language, setLanguage, subscribe } from './LanguageManager';
import { firstLanguage } from './LanguagePreferenceService';

/** The language in use. A screen that calls this is drawn again as soon as the language changes. */
export const useLanguage = () => useSyncExternalStore(subscribe, language, language);

/**
 * When the app starts: finds out the language and the settings of this phone and loads the letters for it.
 * The first screen waits for that. `onReady` tells the opening picture that it can leave.
 */
export function TranslationProvider({ children, onReady }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      const [id] = await Promise.all([loadSession().then(({ token }) => firstLanguage(!!token)).catch(() => 'en'), loadPrefs()]);
      await loadLetters(id).catch(() => {}); // the phone's own letters do as well
      setLanguage(id);
      setReady(true);
      onReady?.();
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ready ? children : null;
}
