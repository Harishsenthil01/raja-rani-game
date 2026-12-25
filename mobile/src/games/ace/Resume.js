import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { CLUB } from './theme';

/** Takes you back to a room or a match you left open. */
export default function Resume({ title, text, onPress }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [s.box, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: CLUB.f.display, fontSize: 20, lineHeight: 26, color: '#06251a' }}>{title}</Text>
        <Text style={{ fontFamily: CLUB.f.uiBold, fontSize: 13.5, lineHeight: 18, color: '#0b3a29' }} numberOfLines={2}>{text}</Text>
      </View>
      <ArrowRight size={23} color="#06251a" strokeWidth={2.6} />
    </Pressable>
  );
}

const s = StyleSheet.create({ box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 11, borderWidth: 1.2, borderColor: '#c5f5dc', backgroundColor: '#7fdcae' } });
