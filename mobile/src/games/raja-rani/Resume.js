import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { C, F } from '../../lib/theme';

/** The green bar that takes you back to a room or a game you left open. */
export default function Resume({ title, text, onPress }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [s.box, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <View style={s.pulse} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: F.uiBold, fontSize: 15, lineHeight: 21, color: C.text }}>{title}</Text>
        <Text style={{ fontFamily: F.ui, fontSize: 12.5, lineHeight: 17, color: C.muted }} numberOfLines={3}>{text}</Text>
      </View>
      <ChevronRight size={20} color={C.text} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: 'rgba(70,211,154,0.14)', borderWidth: 1, borderColor: 'rgba(70,211,154,0.4)' },
  pulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.good },
});
