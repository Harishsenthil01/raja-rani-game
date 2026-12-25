/** Who took the photos, and the licences that let us use them. WWE Cards and Cricket Cards show it the same way. */
import { memo } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Copyright, ExternalLink } from 'lucide-react-native';
import { Header, IconBtn, Page, T } from '../../kit';
import { SPACE } from '../../lib/design';
import { tap } from '../../lib/haptics';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import Information from './Information';
import { themed } from './skin';

export const openPage = (url) => { tap(); Linking.openURL(url).catch(() => {}); };

/** The © at the top of every page with photos. It leads to this list. */
export const CreditsButton = ({ base }) => <IconBtn icon={Copyright} label={tr('wwe.sets.credits')} onPress={() => router.push(`${base}/credits`)} />;

const Row = memo(function Row({ who, photo, look: { s, c } }) {
  return (
    <View style={s.row}>
      <View style={s.photo}>{photo}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <T v="bold" fit>{who.name}</T>
        <T v="small" numberOfLines={2}>{tr('wwe.credits.by', { by: who.artist })}</T>
        <Pressable onPress={() => openPage(who.licenceUrl ?? who.page)} hitSlop={6} accessibilityRole="link"><T v="small" style={{ color: c.link }}>{who.licence}</T></Pressable>
      </View>
      <Pressable onPress={() => openPage(who.page)} hitSlop={10} accessibilityRole="link" accessibilityLabel={tr('wwe.credits.link', { name: who.name })} style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}><ExternalLink size={18} color={c.text} /></Pressable>
    </View>
  );
});

/** people: [{ id, name, artist, licence, licenceUrl, page }];  photoOf(id) draws one;  above, below: what else there is to say, before and after them */
export default function CreditsPage({ people, photoOf, above, below }) {
  const look = useLook();
  useLanguage();
  return (
    <Page scroll={false} header={<Header title={tr('wwe.sets.credits')} />}>
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.xl, gap: SPACE.sm + 1 }}
        initialNumToRender={10}
        maxToRenderPerBatch={16}
        windowSize={11}
        removeClippedSubviews={false}
        ListHeaderComponent={<View style={{ gap: SPACE.lg, paddingBottom: SPACE.sm }}><Information />{above}</View>}
        ListFooterComponent={<View style={{ gap: SPACE.sm, paddingTop: SPACE.sm }}>{below}</View>}
        renderItem={({ item }) => <Row who={item} photo={photoOf(item.id)} look={look} />}
      />
    </Page>
  );
}

const useLook = themed((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 9, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  photo: { width: 66, height: 59, borderRadius: 8, overflow: 'hidden', backgroundColor: c.well },
  link: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.line2 },
}));
