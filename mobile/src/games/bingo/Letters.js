import { memo, useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import Text from '../../lib/Text';
import { Stroke, useDraw } from './Paper';
import { INK, PAPER, crayon } from './theme';
import { tr } from '../../platform/language';

const HINT = 'rgba(43,42,90,0.36)';
/** How far apart the letters of a word stand without a `step`, in font sizes. A long word is set a little closer. */
const apart = (word) => 1.24 - Math.max(0, word.length - 5) * 0.06;
/** How wide a word is then: 6.2 for BINGO, 8.5 for BINGOOOO. */
export const lettersWidth = (word) => word.length * apart(word);

/** One letter. When its line is complete it is coloured in and crossed out. */
const Letter = memo(function Letter({ ch, color, w, size, on, small }) {
  const draw = useDraw(on, { ms: 230, delay: 60 });
  const [hop] = useState(() => new Animated.Value(1));
  const was = useRef(on);
  useEffect(() => {
    if (on === was.current) return;
    was.current = on;
    if (!on) return;
    hop.setValue(1.7);
    Animated.spring(hop, { toValue: 1, speed: 9, bounciness: 14, useNativeDriver: true }).start();
  }, [on, hop]);
  const across = Math.min(size * (small ? 1.5 : 1.62), w * 1.4);
  return (
    <Animated.View style={{ width: w, height: size * 1.3, alignItems: 'center', justifyContent: 'center', transform: [{ scale: hop }] }}>
      {on && <Stroke marker w={across} h={size * 1.12} color={color} draw={draw} opacity={0.42} style={{ left: (w - across) / 2, top: size * 0.1 }} />}
      <Text style={{ fontFamily: PAPER.f.display, fontSize: size, lineHeight: size * 1.3, color: on || !small ? color : HINT }}>{ch}</Text>
      {on && <Stroke w={across} h={size * 0.25} color={INK} turn={-21} draw={draw} style={{ left: (w - across) / 2, top: size * 0.53 }} />}
    </Animated.View>
  );
});

/**
 * B I N G O: how far a player is. One letter is crossed out for every line, so the last one wins. A bigger
 * sheet needs more lines, and has an O more for each of them.
 * step   how far apart the letters stand, for example the width of a column
 * small  for the other players: letters that are still to come are only hinted at
 */
export default function Letters({ word = 'BINGO', count, size, step, small, style }) {
  return (
    <View style={[{ flexDirection: 'row' }, style]} accessible accessibilityLabel={tr('bingo.letters.label', { n: Math.min(count, word.length), all: word.length })}>
      {[...word].map((ch, i) => <Letter key={i} ch={ch} color={crayon(i)} w={step ?? apart(word) * size} size={size} on={i < count} small={small} />)}
    </View>
  );
}
