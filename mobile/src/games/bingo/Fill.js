/** Your sheet before a match: let the game fill it in, or write the numbers in box by box. */
import { memo, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Dices, Lock, PencilLine, RotateCcw, Shuffle, Undo2 } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Btn, Chip, Link, Row, T } from '../../kit';
import { tap } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { tr } from '../../platform/language';
import { Boxes } from './Grid';
import { Squares, StickyNote, Tape } from './Paper';
import { MODES } from './fillIn';
import { INK, NOTE, PAPER } from './theme';

const { c, f } = PAPER;

/** 5 × 5 up to 8 × 8. */
export function Sizes({ value, onChange, modes = MODES }) {
  return <View style={{ flexDirection: 'row', gap: 7 }}>{modes.map((m) => <Chip even key={m.id} label={`${m.size} × ${m.size}`} on={value === m.id} onPress={() => value !== m.id && onChange(m.id)} />)}</View>;
}

function Way({ icon: Icon, name, text, on, brief, onPress }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${name}. ${text}`}
      style={({ pressed }) => [s.way, on && s.wayOn, pressed && { opacity: 0.75 }]}
    >
      <Icon size={27} color={on ? INK : c.accent} strokeWidth={2.2} />
      <Text style={s.wayName}>{name}</Text>
      {!brief && <Text style={s.wayText}>{text}</Text>}
    </Pressable>
  );
}

/** A number, just written. */
const Number = memo(function Number({ n, cell, wait }) {
  const [a] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  useEffect(() => {
    if (!reducedMotion()) Animated.timing(a, { toValue: 1, duration: 190, delay: wait, useNativeDriver: true }).start();
  }, [a, wait]);
  return (
    <Animated.View style={{ opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }] }}>
      <Text style={{ fontFamily: f.pen, fontSize: cell * 0.53, lineHeight: cell * 0.86, marginTop: cell * 0.1, color: INK }}>{n}</Text>
    </Animated.View>
  );
});

const Box = memo(function Box({ i, n, size, cell, live, onTap, wait }) {
  const label = n ? String(n) : tr('bingo.fill.box', { row: Math.floor(i / size) + 1, col: (i % size) + 1 });
  return (
    <Pressable onPress={() => onTap(i)} disabled={!live || n !== null} accessible accessibilityRole={live && !n ? 'button' : 'text'} accessibilityLabel={label} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
      {({ pressed }) => (n ? <Number n={n} cell={cell} wait={wait} /> : live && <View style={[s.free, pressed && { backgroundColor: NOTE }]} />)}
    </Pressable>
  );
});

/**
 * The way to fill it in, the sheet, and what can be done with it.
 * sheet   from useRoomSheet or useOwnSheet
 * locked  the player is ready: nothing changes until they take that back with `onChange`
 */
export default function Fill({ sheet, locked, onChange }) {
  const [width, setWidth] = useState(0);
  const { mode, way, grid, count, full, tapBox } = sheet;
  const { size } = mode;
  const all = size * size;
  const live = way === 'own' && !locked && count < all;
  const paper = Math.min(width, locked ? 216 : 372);
  const cell = Math.floor((paper - 16) / size);
  const side = (paper - 4 - cell * size) / 2;
  return (
    <View style={{ gap: 12 }} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {!locked && (
        <>
          {!way && <T v="bold">{tr('bingo.fill.pick')}</T>}
          <View style={{ flexDirection: 'row', gap: 9 }} accessibilityRole="radiogroup">
            <Way icon={Dices} name={tr('bingo.fill.random')} text={tr('bingo.fill.random.text')} on={way === 'random'} brief={way} onPress={sheet.random} />
            <Way icon={PencilLine} name={tr('bingo.fill.own')} text={tr('bingo.fill.own.text')} on={way === 'own'} brief={way} onPress={sheet.own} />
          </View>
        </>
      )}
      {way && width > 0 && (
        <>
          <View style={s.status}>
            {locked ? <Lock size={18} color={c.good} strokeWidth={2.6} /> : live && <StickyNote size={42} turn={-5}>{count + 1}</StickyNote>}
            <Text style={[s.say, (locked || full) && { color: c.good }]} accessibilityLiveRegion="polite">{locked ? tr('bingo.fill.locked') : live ? tr('bingo.fill.next', { n: count + 1 }) : tr('bingo.fill.full')}</Text>
            {live && <Text style={s.count} numberOfLines={1}>{tr('common.of', { n: count, max: all })}</Text>}
          </View>
          <View style={[s.paper, { width: paper, height: cell * size + side * 2 + 4 }]}>
            <Squares w={paper - 4} h={cell * size + side * 2} />
            <Tape w={56} turn={-3} style={{ top: -11, left: paper / 2 - 30 }} />
            <View style={{ position: 'absolute', left: side, top: side, width: cell * size, height: cell * size }}>
              <Boxes size={size} cell={cell} />
              <View key={way === 'random' ? String(grid) : 'own'} style={{ position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', width: cell * size + 1 }}>
                {(grid ?? Array(all).fill(null)).map((n, i) => <Box key={i} i={i} n={n} size={size} cell={cell} live={live} onTap={tapBox} wait={way === 'random' && !locked ? (((i * 7 + 3) % all) / all) * 480 : 0} />)}
              </View>
            </View>
          </View>
          {locked ? onChange && <Link title={tr('bingo.fill.change')} icon={RotateCcw} onPress={onChange} style={{ alignSelf: 'center' }} />
            : way === 'random' ? <Btn title={tr('bingo.fill.mix')} icon={Shuffle} variant="second" onPress={sheet.random} />
              : (
                <Row>
                  <Btn title={tr('bingo.fill.undo')} icon={Undo2} variant="second" flex disabled={!count} onPress={sheet.undo} />
                  <Btn title={tr('bingo.fill.clear')} icon={RotateCcw} variant="second" flex disabled={!count} onPress={sheet.clear} />
                </Row>
              )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  way: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 11, borderRadius: 12, borderTopRightRadius: 5, borderWidth: 1.8, borderColor: 'rgba(43,42,90,0.45)', backgroundColor: '#ffffff' },
  wayOn: { backgroundColor: NOTE, borderColor: INK, boxShadow: '2px 3px 0px rgba(43,42,90,0.9)' },
  wayName: { marginTop: 3, fontFamily: f.uiBold, fontSize: 16, lineHeight: 21, color: INK, textAlign: 'center' },
  wayText: { fontFamily: f.ui, fontSize: 13, lineHeight: 17, color: c.muted, textAlign: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 44 },
  say: { flexShrink: 1, fontFamily: f.uiBold, fontSize: 16, lineHeight: 21, color: INK },
  count: { flexShrink: 0, fontFamily: f.num, fontSize: 15, lineHeight: 20, color: c.muted },
  paper: { alignSelf: 'center', marginTop: 4, borderRadius: 7, borderBottomRightRadius: 19, borderWidth: 2, borderColor: INK, backgroundColor: '#fffdf6', boxShadow: '3px 6px 10px rgba(43,42,90,0.24)' },
  free: { ...StyleSheet.absoluteFillObject, margin: 2.5, borderRadius: 5, backgroundColor: 'rgba(255,224,102,0.34)' },
});
