import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { INK, PAPER } from './theme';

/** The green note that takes you back to a room or a match you left open. */
export default function Resume({ title, text, onPress }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [s.box, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: PAPER.f.display, fontSize: 21, lineHeight: 27, color: INK }}>{title}</Text>
        <Text style={{ fontFamily: PAPER.f.uiSemi, fontSize: 13.5, lineHeight: 18, color: INK }} numberOfLines={2}>{text}</Text>
      </View>
      <ArrowRight size={23} color={INK} strokeWidth={2.8} />
    </Pressable>
  );
}

const s = StyleSheet.create({ box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 15, ...PAPER.panel, backgroundColor: '#b9ecc6' } });
