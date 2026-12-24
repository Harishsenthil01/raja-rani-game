import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { Header, Page, T } from '../../../kit';
import { CardArt } from '../../../games/wwe/Card';
import { CREDITS } from '../../../games/wwe/photos';
import { ARENA } from '../../../games/wwe/theme';
import { tap } from '../../../lib/haptics';

const { c } = ARENA;
const open = (url) => { tap(); Linking.openURL(url).catch(() => {}); };

/** Who took each wrestler's photo, and the licence that lets us use it. */
export default function Credits() {
  return (
    <Page header={<Header title="Photo credits" />} contentStyle={{ gap: 9 }}>
      <T v="muted">These photos are shared by the people who took them under free licences. Each one was cut out and placed on a new background for its card. The changed pictures are shared under the same licence as the original.</T>
      {CREDITS.map((p) => (
        <View key={p.id} style={s.row}>
          <View style={{ width: 66, height: 58, borderRadius: 7, overflow: 'hidden', backgroundColor: '#101015' }}><CardArt art={{ stock: p.id }} small /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T v="bold" numberOfLines={1}>{p.name}</T>
            <T v="small" numberOfLines={2}>Photo by {p.artist}</T>
            <Pressable onPress={() => open(p.licenceUrl ?? p.page)} hitSlop={6} accessibilityRole="link"><T v="small" style={{ color: c.link }}>{p.licence}</T></Pressable>
          </View>
          <Pressable onPress={() => open(p.page)} hitSlop={10} accessibilityRole="link" accessibilityLabel={`Original photo of ${p.name}`} style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}><ExternalLink size={18} color={c.text} /></Pressable>
        </View>
      ))}
      <T v="small" style={{ paddingTop: 6 }}>WWE and the wrestlers’ names belong to their owners. Retro Game isn’t connected to WWE.</T>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 9, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  link: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: c.line2 },
});
