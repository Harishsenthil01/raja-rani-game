/**
 * Many cards to scroll through, with a box to find one: the wrestlers of a set, and all the cricketers. Every row is
 * equally high, so the list knows where each one belongs without having drawn it. It draws three screens ahead of the
 * finger, which is enough for the hardest fling, and no more: Android keeps every photo that is drawn in its graphics
 * memory, and with all 200 there it ran over and loaded them again for every picture.
 *
 * items    what is shown;  keyOf(item);  cardOf(item) → the card
 * find     { value, onChange, label }: the search box, if there is one
 * above    what stands over the search box, below what stands under it;  empty what is there instead of cards
 * onPress(item, index), labelOf(item), roleOf(item) → { accessibilityRole, accessibilityState }
 * over(item, width)   what the page draws on a card, such as a mark
 */
import { memo, useCallback, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { Field } from '../../kit';
import { SPACE } from '../../lib/design';
import { MiniCard, RATIO } from './Card';

const GAP = 10;
const WIDEST = 860;

const Cell = memo(function Cell({ item, index, card, width, dim, label, role, over, onPress }) {
  return (
    <Pressable onPress={() => onPress(item, index)} accessibilityRole="button" accessibilityLabel={label} {...role} style={({ pressed }) => [{ width, height: width * RATIO, opacity: dim ? 0.42 : 1 }, pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }]}>
      <MiniCard card={card} width={width} />
      {over?.(item, width)}
    </Pressable>
  );
});

export default function CardGrid({ items, keyOf, cardOf, find, above, below, empty, onPress, labelOf, roleOf, isDim, over }) {
  const { width } = useWindowDimensions();
  const [top, setTop] = useState(0); // how high everything over the cards is
  const area = Math.min(width, WIDEST) - SPACE.lg * 2;
  const cols = Math.max(3, Math.floor((area + GAP) / 132));
  const w = Math.floor((area - GAP * (cols - 1)) / cols);
  const row = w * RATIO + GAP;
  const layout = useCallback((_, index) => ({ length: row, offset: top + row * index, index }), [row, top]);
  const head = above || below || find;
  return (
    <FlatList
      key={cols}
      data={items}
      numColumns={cols}
      keyExtractor={(item) => String(keyOf(item))}
      getItemLayout={layout}
      columnWrapperStyle={{ gap: GAP, height: row }}
      contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      updateCellsBatchingPeriod={16}
      windowSize={7}
      removeClippedSubviews={false}
      ListHeaderComponent={head ? (
        <View style={{ gap: SPACE.md, paddingBottom: SPACE.lg }} onLayout={(e) => setTop(e.nativeEvent.layout.height)}>
          {above}
          {find && <Field icon={Search} value={find.value} onChangeText={find.onChange} placeholder={find.label} accessibilityLabel={find.label} autoCorrect={false} returnKeyType="search" />}
          {below}
        </View>
      ) : null}
      ListEmptyComponent={empty}
      renderItem={({ item, index }) => <Cell item={item} index={index} card={cardOf(item)} width={w} dim={isDim?.(item)} label={labelOf(item)} role={roleOf?.(item)} over={over} onPress={onPress} />}
    />
  );
}
