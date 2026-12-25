import { Pressable, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { themed } from './skin';

/** The green bar that takes you back to a room or a match you left open. */
export default function Resume({ title, text, onPress }) {
  const { s } = useLook();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [s.box, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.text} numberOfLines={2}>{text}</Text>
      </View>
      <ArrowRight size={22} color="#04231a" strokeWidth={2.8} />
    </Pressable>
  );
}

const useLook = themed((c, f) => ({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 11, backgroundColor: c.good },
  title: { fontFamily: f.display, fontSize: 21, lineHeight: 24, color: '#04231a', textTransform: 'uppercase' },
  text: { fontFamily: f.uiSemi, fontSize: 13, color: '#0b3b2b' },
}));
