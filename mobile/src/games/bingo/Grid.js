/** A sheet's numbers. Called ones are crossed out, and a complete line is coloured in with its letter's crayon. */
import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Text from '../../lib/Text';
import { tr } from '../../platform/language';
import { Cross, Stroke, useDraw } from './Paper';
import { track } from './motion';
import { INK, NOTE, PAPER, RED, crayon } from './theme';

const lean = (i) => (((i * 73 + 19) % 17) - 8) / 8; // -1 to 1, always the same for the same line

/** The lines between the boxes, drawn with a pen and without a ruler. */
export const Boxes = memo(function Boxes({ size, cell }) {
  const w = size * cell;
  const over = Math.min(4, cell * 0.08);
  let d = '';
  for (let i = 0; i <= size; i++) {
    const at = i * cell;
    const a = lean(i) * 1.1;
    const b = lean(i + 7) * 1.1;
    const c = lean(i + 13) * 1.8;
    d += `M${-over} ${at + a}Q${w / 2} ${at + c} ${w + over} ${at + b}M${at + b} ${-over}Q${at - c} ${w / 2} ${at + a} ${w + over}`;
  }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -6, top: -6 }}>
      <Svg width={w + 12} height={w + 12} viewBox={`-6 -6 ${w + 12} ${w + 12}`}><Path d={d} stroke={INK} strokeWidth={cell > 44 ? 2.2 : 1.7} fill="none" strokeLinecap="round" /></Svg>
    </View>
  );
});

/** One complete line, coloured in from end to end. */
const Colour = memo(function Colour({ line, size, cell, color, fresh, delay }) {
  const draw = useDraw(true, { fresh, ms: 420, delay });
  const w = size * cell;
  const slant = line >= size * 2;
  const long = (slant ? w * 1.24 : w + cell * 0.12) / 0.9; // a tenth of the drawing is the space around it
  const thick = cell * (slant ? 0.62 : 0.8);
  const mid = (i) => (i + 0.5) * cell;
  const [x, y, turn] = line < size ? [w / 2, mid(line), lean(line) * 0.7] : line < size * 2 ? [mid(line - size), w / 2, 90 + lean(line)] : line === size * 2 ? [w / 2, w / 2, 45] : [w / 2, w / 2, 135];
  return <Stroke marker w={long} h={thick} color={color} turn={turn || 0.01} draw={draw} opacity={0.5} style={{ left: x - long / 2, top: y - thick / 2 }} />;
});

const Box = memo(function Box({ n, i, count, cell, on, live, chosen, onPick, fresh, writing }) {
  const word = <Text style={{ fontFamily: PAPER.f.pen, fontSize: cell * 0.53, lineHeight: cell * 0.86, marginTop: cell * 0.1, color: INK, opacity: on ? 0.88 : 1 }}>{n}</Text>;
  // On a new sheet the numbers are written one after the other, here and there.
  const at = writing && writing.from + (((i * 7 + 3) % count) / count) * (writing.to - writing.from - 180);
  const text = writing ? <Animated.View style={{ opacity: track(writing.clock, [[at, 0], [at + 70, 1]]), transform: [{ scale: track(writing.clock, [[at, 1.7], [at + 180, 1, 'out']]) }] }}>{word}</Animated.View> : word;
  const place = { width: cell, height: cell, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={place}>
      {live && !on ? (
        <Pressable onPress={() => onPick(n)} accessibilityRole="button" accessibilityLabel={tr('bingo.call.label', { n })} style={({ pressed }) => [StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', margin: 2.5, borderRadius: 5, backgroundColor: pressed || chosen ? NOTE : 'rgba(255,224,102,0.34)' }]}>{text}</Pressable>
      ) : <View accessible accessibilityLabel={on ? tr('bingo.cell.crossed', { n }) : String(n)} style={chosen && [StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', margin: 2.5, borderRadius: 5, backgroundColor: NOTE }]}>{text}</View>}
      <View pointerEvents="none" style={{ position: 'absolute', left: cell * 0.09, top: cell * 0.09 }}><Cross size={cell * 0.82} color={RED} on={on} seed={i} fresh={fresh} /></View>
    </View>
  );
});

/**
 * grid    the numbers, row by row
 * called  the numbers that are crossed out
 * lines   complete lines in the order they were completed (see local/grid.js)
 * live    it is this player's turn: a number that is still free can be tapped to call it
 * chosen  the number that was just tapped
 * fresh   lines and marks that are there from the start are drawn too, instead of simply being there
 * writing { clock, from, to }: the numbers are being written on it (ms into the step)
 */
export default function Grid({ grid, size, cell, called, lines, live, chosen, onPick, fresh, writing }) {
  const done = useMemo(() => new Set(called), [called]);
  const seen = useRef(fresh ? 0 : lines.length); // lines after these are new: they are drawn one after the other
  useEffect(() => { seen.current = lines.length; }, [lines.length]);
  return (
    <View style={{ width: size * cell, height: size * cell }}>
      {lines.map((line, k) => <Colour key={line} line={line} size={size} cell={cell} color={crayon(Math.min(k, size - 1))} fresh={k >= seen.current} delay={Math.max(0, k - seen.current) * 260} />)}
      <Boxes size={size} cell={cell} />
      <View style={{ position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', width: size * cell + 1, height: size * cell }}>
        {grid.map((n, i) => <Box key={i} i={i} count={grid.length} n={n} cell={cell} on={done.has(n)} live={live} chosen={chosen === n} onPick={onPick} fresh={fresh} writing={writing} />)}
      </View>
    </View>
  );
}
