import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import Text from '../../lib/Text';
import { IconBtn, T } from '../../kit';
import { RATIO, SplitCard, TrumpCard } from './Card';
import { themed } from './skin';

/** Leaf through cards at full size. `start` is the card to open at; null keeps it closed. */
export default function Viewer({ cards, attributes, start, onClose }) {
  const { credit, c, s, tr, parts } = useLook();
  const shape = parts.tall ?? RATIO; // with a lot of figures a card may be higher here than at the table
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(null);
  const open = start !== null && start !== undefined;
  const wide = W > H * 1.15;
  const room = H - insets.top - insets.bottom;
  const w = wide ? Math.min(W - 40, 820, (room - 116) * 2.35) : Math.min(W * 0.86, 440, (room - 150) / shape);
  const now = Math.min(at ?? start ?? 0, cards.length - 1);
  const by = open ? credit(cards[now]) : null;
  const close = () => { setAt(null); onClose(); };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={s.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={tr('common.close')} />
        <View style={[s.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
          {cards.length > 1 ? <Text style={s.count}>{tr('common.of', { n: now + 1, max: cards.length })}</Text> : <View />}
          <IconBtn icon={X} label={tr('wwe.card.close')} onPress={close} />
        </View>
        {open && (
          <FlatList
            data={cards}
            keyExtractor={(card) => String(card.id)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            onScroll={(e) => setAt(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / W)))}
            scrollEventThrottle={64}
            style={{ flexGrow: 0 }}
            renderItem={({ item }) => (
              <Pressable onPress={close} accessible={false} style={{ width: W, alignItems: 'center', justifyContent: 'center' }}>
                {wide ? <SplitCard card={item} attributes={attributes} width={w} height={w / 2.35} /> : <TrumpCard card={item} attributes={attributes} width={w} height={w * shape} />}
              </Pressable>
            )}
          />
        )}
        <View style={{ minHeight: 54, paddingTop: 14, paddingHorizontal: 24, alignItems: 'center' }} pointerEvents="none">
          {cards.length > 1 && <T v="small">{tr('wwe.card.swipe')}</T>}
          {by && <T v="small" style={{ color: c.faint, textAlign: 'center' }} numberOfLines={2}>{tr('wwe.card.photo', { by: by.artist, licence: by.licence })}</T>}
        </View>
      </View>
    </Modal>
  );
}

const useLook = themed((c, f) => ({
  wrap: { flex: 1, backgroundColor: 'rgba(5,5,8,0.93)', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  count: { fontFamily: f.num, fontSize: 21, color: c.text },
}));
