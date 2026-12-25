/** The table of a match against the computer: opens and saves it, pauses it, and says who is a computer. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FastForward, Pause, Play } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Row, Sheet, Spinner, T, useKit } from '../../kit';
import { useAuth } from '../../state/auth';
import { NoVoice } from '../../state/voice';
import { tr } from '../language';
import { useLanguage } from '../language/TranslationProvider';
import { usePrefs } from '../settings/preferences';
import { Company, facesOf } from './Robot';

const SoloCtx = createContext(null);
/** { solo, base, ask } inside a match against the computer, else null. `ask()`: pause, and ask whether to stop. */
export const useSolo = () => useContext(SoloCtx);

/**
 * `children(table)`: the game's own screens. `base`: the page the match was started from.
 * `asks`: for a game whose table has no question of its own before leaving (Raja Rani); then it is asked here, also
 * for the phone's Back button.
 */
export default function SoloPlay({ solo, base, children, asks }) {
  const table = solo.useTable();
  const { user } = useAuth();
  const { speed } = usePrefs();
  useLanguage();
  useEffect(() => {
    const away = () => router.dismissTo(base);
    solo.open({ owner: user.id, speed }).then((found) => { if (!found) away(); }).catch(away);
    const sub = AppState.addEventListener('change', (now) => { if (now !== 'active') solo.hold(); });
    return () => { sub.remove(); solo.close(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const people = JSON.stringify(table?.players.map(({ username, computer, hue }) => ({ username, computer, hue })) ?? []);
  const company = useMemo(() => ({ faces: facesOf(JSON.parse(people)), thinking: table?.thinking ?? null }), [people, table?.thinking]);
  const [asking, setAsking] = useState(false);
  const ask = useCallback(() => { solo.hold(); setAsking(true); }, [solo]);
  const running = !!table && table.status !== 'finished';
  useFocusEffect(useCallback(() => { // only while the table is in front, not when the scoreboard lies over it
    if (!asks || !running || Platform.OS === 'web') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { ask(); return true; });
    return () => sub.remove();
  }, [asks, running, ask]));
  const here = useMemo(() => ({ solo, base, ask }), [solo, base, ask]);
  if (!table) return <Spinner />;
  return (
    <SoloCtx.Provider value={here}>
      <NoVoice>
        <Company value={company}>
          <View style={{ flex: 1 }}>
            {children(table)}
            {table.watching && !table.paused && <Skip solo={solo} />}
            {table.paused && <Paused solo={solo} />}
            {asks && <StopSheet open={asking} onClose={() => setAsking(false)} />}
          </View>
        </Company>
      </NoVoice>
    </SoloCtx.Provider>
  );
}

function Paused({ solo }) {
  const k = useKit();
  return (
    <View style={[StyleSheet.absoluteFill, s.cover]} accessibilityViewIsModal>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: k.c.bg, opacity: 0.93 }]} />
      <Pause size={40} color={k.c.accent} strokeWidth={2.4} />
      <T v="h1" style={{ textAlign: 'center' }}>{tr('computer.paused')}</T>
      <T v="muted" style={{ textAlign: 'center', maxWidth: 330 }}>{tr('computer.paused.text')}</T>
      <Btn title={tr('computer.resume')} icon={Play} size="lg" onPress={solo.carryOn} style={{ minWidth: 230, marginTop: 6 }} />
    </View>
  );
}

/** There is nothing left to do but watch, so the rest can be played at once. */
function Skip({ solo }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.skip, { bottom: insets.bottom + 9, right: insets.right + 10 }]}>
      <Btn title={tr('computer.skip')} icon={FastForward} variant="second" size="sm" onPress={solo.skip} />
    </View>
  );
}

/** Leaving a running match: it is saved, or it ends here. `end`: what ending it now means in this game. */
export function StopSheet({ open, onClose, end }) {
  const { solo, base } = useSolo();
  const stay = () => { onClose(); solo.carryOn(); };
  const finish = () => {
    onClose();
    if (!solo.endNow()) router.dismissTo(base); // nothing had been played, so there is no result to show
  };
  return (
    <Sheet open={open} onClose={stay} title={tr('computer.stop.title')}>
      <T v="muted">{tr('computer.stop.text')}</T>
      <Row>
        <Btn title={tr('computer.stop.keep')} variant="second" flex onPress={stay} />
        <Btn title={tr('computer.stop.save')} flex onPress={() => { onClose(); router.dismissTo(base); }} />
      </Row>
      <Btn title={end ?? tr('computer.stop.end')} variant="ghost" size="sm" onPress={finish} style={{ marginTop: 6 }} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  cover: { zIndex: 90, alignItems: 'center', justifyContent: 'center', gap: 9, padding: 24 },
  skip: { position: 'absolute', zIndex: 60 },
});
