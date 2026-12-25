import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Check, ChevronDown, Languages } from 'lucide-react-native';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { useKit } from '../../kit';
import { LANGUAGES, tr } from '.';
import { applyLanguage } from './LanguagePreferenceService';
import { useLanguage } from './TranslationProvider';

const WIDE = 190;
const ROW = 50;

/**
 * The language of the whole app, in a drop-down list: each language in its own letters, so everybody finds theirs.
 * It is on the dashboard, next to the profile picture, and in the settings (`wide`). That is after signing in, as the
 * user decided; the sign-in page follows the phone.
 */
export default function LanguageDropdown({ wide }) {
  const k = useKit();
  const now = useLanguage();
  const { width, height } = useWindowDimensions();
  const button = useRef(null);
  const [at, setAt] = useState(null); // where the button is, while the list is open
  const close = () => setAt(null);
  const open = () => {
    tap();
    button.current.measureInWindow((x, y, w, h) => setAt({ x, y, w, h }));
  };
  const { own, short } = LANGUAGES.find((l) => l.id === now);
  const list = at && { width: Math.max(WIDE, at.w), left: Math.max(12, Math.min(at.x + at.w - Math.max(WIDE, at.w), width - Math.max(WIDE, at.w) - 12)) };
  const tall = LANGUAGES.length * ROW + 10;
  if (at) list.top = at.y + at.h + 6 + tall > height - 12 ? at.y - tall - 6 : at.y + at.h + 6;
  return (
    <>
      <Pressable
        ref={button}
        onPress={open}
        accessibilityRole="combobox"
        accessibilityLabel={`${tr('account.language')}: ${own}`}
        accessibilityState={{ expanded: !!at }}
        hitSlop={4}
        style={({ pressed }) => [s.button, wide && { alignSelf: 'stretch', height: 50 }, { borderColor: at ? k.c.accent : k.c.line2, backgroundColor: k.c.well }, pressed && { opacity: 0.75 }]}
      >
        <Languages size={18} color={k.c.accent} strokeWidth={2.2} />
        <Text style={[{ fontFamily: k.f.uiBold, fontSize: 14.5, lineHeight: 22, color: k.c.text }, wide && { flex: 1, fontSize: 16, lineHeight: 24 }]} numberOfLines={1}>{wide ? own : short}</Text>
        <View style={at && { transform: [{ rotate: '180deg' }] }}><ChevronDown size={18} color={k.c.muted} strokeWidth={2.4} /></View>
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel={tr('common.close')} />
        <View style={[s.list, list, { backgroundColor: k.c.panel2, borderColor: k.c.line2 }]}>
          {LANGUAGES.map(({ id, own: name, name: english }) => {
            const on = id === now;
            return (
              <Pressable
                key={id}
                onPress={() => { tap(); close(); applyLanguage(id); }}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: on }}
                accessibilityLabel={english}
                style={({ pressed }) => [s.row, { backgroundColor: on ? k.c.accentSoft : pressed ? k.c.well : 'transparent' }]}
              >
                <Text style={{ flex: 1, fontFamily: k.f.uiBold, fontSize: 16, lineHeight: 24, color: on ? k.c.accent : k.c.text }}>{name}</Text>
                {on && <Check size={19} color={k.c.accent} strokeWidth={3} />}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1 },
  list: { position: 'absolute', padding: 4, borderRadius: 16, borderWidth: 1, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 14 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 12 },
});
