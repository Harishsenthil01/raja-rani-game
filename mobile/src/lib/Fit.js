import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Text from './Text';

/**
 * One line that gets smaller instead of being cut off. For names, which people make as long as they like.
 * `min`: how small it may get, compared with its size. What doesn't fit even then ends in "…".
 */
export default function Fit({ min = 0.62, style, children, ...rest }) {
  const line = useRef(null);
  const whole = useRef(null);
  const { width } = useWindowDimensions();
  const { fontFamily, fontSize = 14, letterSpacing, textTransform } = StyleSheet.flatten(style) ?? {};
  // Android shrinks a line by itself, but it knows no lower limit. So the line is also laid out at its full
  // size, out of sight, to find out when it would become too small to read. That is decided once for a text
  // on a screen of this width and never taken back: the line is a little wider afterwards, and would
  // otherwise change its mind without end.
  const key = `${children}|${fontSize}|${width}`;
  const [least, setLeast] = useState(null);
  const small = least === key;
  const measure = () => {
    if (small) return;
    const room = line.current?.getBoundingClientRect?.().width;
    const need = whole.current?.getBoundingClientRect?.().width;
    if (room && need && room < need * min) setLeast(key);
  };
  useLayoutEffect(measure);
  return (
    <>
      <Text ref={line} numberOfLines={1} adjustsFontSizeToFit={!small} minimumFontScale={min} style={[style, small && { fontSize: fontSize * min }]} onLayout={measure} {...rest}>{children}</Text>
      <View style={s.aside} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text ref={whole} style={{ fontFamily, fontSize, letterSpacing, textTransform }}>{children}</Text>
      </View>
    </>
  );
}

const s = StyleSheet.create({ aside: { position: 'absolute', left: 0, top: 0, width: 2000, flexDirection: 'row', opacity: 0 } });
