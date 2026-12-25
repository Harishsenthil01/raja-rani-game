import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { lettered } from './Text';

/** The same as Fit.js. A browser can't shrink a line by itself, so here it is measured at its full size first. */
export default function Fit({ min = 0.62, style: asked, ...rest }) {
  const line = useRef(null);
  const style = lettered(asked, rest.children);
  const full = StyleSheet.flatten(style)?.fontSize ?? 14;
  const [size, setSize] = useState(full);
  const measure = () => {
    const e = line.current;
    if (!e) return;
    const now = e.style.fontSize;
    const words = document.createRange();
    words.selectNodeContents(e);
    let next = full;
    for (let i = 0; i < 3; i++) { // more than once, because the space between letters doesn't shrink
      e.style.fontSize = `${next}px`;
      // To a fraction of a pixel: scrollWidth is rounded, and half a pixel too much already costs the last letters.
      const need = words.getBoundingClientRect().width;
      const room = e.getBoundingClientRect().width;
      if (!room || need <= room + 0.05 || next <= full * min) break;
      next = Math.max(full * min, (next * (room - 1)) / need);
    }
    e.style.fontSize = now;
    setSize(next);
  };
  useLayoutEffect(measure);
  useEffect(() => { // the letters may turn out wider once their font has arrived
    document.fonts?.addEventListener('loadingdone', measure);
    return () => document.fonts?.removeEventListener('loadingdone', measure);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return <Text ref={line} numberOfLines={1} style={[style, { fontSize: size }]} onLayout={measure} {...rest} />;
}
