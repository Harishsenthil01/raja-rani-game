import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import { usePathname } from 'expo-router';
import Text from '../lib/Text';
import { gameAt } from '../games/registry';
import { RETRO } from '../platform/theme';
import { C, F } from '../lib/theme';
import { said } from '../platform/language';

/** Pop-up messages wear the colours of the game you're in; Raja Rani's are the palace ones. */
function useColours() {
  const game = gameAt(usePathname());
  if (game && !game.theme) return { bad: C.bad, good: C.good, info: C.gold2, text: C.text, back: 'rgba(30,12,64,0.97)' };
  const { c } = game?.theme ?? RETRO;
  return { bad: c.bad, good: c.good, info: c.accent, text: c.text, back: c.sheet };
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const y = useRef(new Animated.Value(-120)).current;
  const timer = useRef(null);

  const show = useCallback((text, tone = 'info') => {
    clearTimeout(timer.current);
    setMsg({ text: said(text), tone, key: Date.now() }); // the rules speak English
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    timer.current = setTimeout(() => {
      Animated.timing(y, { toValue: -140, duration: 220, useNativeDriver: true }).start(() => setMsg(null));
    }, 2800);
  }, [y]);

  const Icon = msg?.tone === 'error' ? CircleAlert : msg?.tone === 'success' ? CircleCheck : Info;
  const colours = useColours();
  const color = msg?.tone === 'error' ? colours.bad : msg?.tone === 'success' ? colours.good : colours.info;
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <Animated.View pointerEvents="none" style={[s.wrap, { top: insets.top + 8, transform: [{ translateY: y }] }]}>
          <View style={[s.toast, { borderColor: color, backgroundColor: colours.back }]}>
            <Icon size={18} color={color} />
            <Text style={[s.text, { color: colours.text }]}>{msg.text}</Text>
          </View>
        </Animated.View>
      )}
    </ToastCtx.Provider>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 100, elevation: 100 },
  toast: { flexDirection: 'row', gap: 10, alignItems: 'center', maxWidth: 520, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1 },
  text: { fontFamily: F.uiSemi, fontSize: 14, flexShrink: 1 },
});
