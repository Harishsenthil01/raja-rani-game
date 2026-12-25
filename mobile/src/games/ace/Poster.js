import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { reducedMotion, useDrift } from '../../lib/motion';
import { Emblem, Felt, Title } from './Deco';
import { PlayingCard } from './PlayingCard';

const FAN = ['10H', 'QD', 'KS', 'JC', 'AS'];

/** A hand of cards that opens and closes a little, for ever. */
export function OpenFan({ w = 78, cards = FAN, spread = 15, style }) {
  const [open] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  const drift = useDrift(2600, 1100);
  // It opens once, and then breathes. (Two values, because a loop starts again from where its value began.)
  const a = useMemo(() => Animated.multiply(open, drift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] })), [open, drift]);
  useEffect(() => { Animated.timing(open, { toValue: 1, duration: 900, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }).start(); }, [open]);
  const mid = (cards.length - 1) / 2;
  const h = w * 1.5;
  return (
    <View style={[{ width: w, height: h }, style]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {cards.map((card, i) => {
        const turn = (i - mid) * spread;
        const rad = (turn * Math.PI) / 180;
        const r = h * 1.25; // the cards turn about a point below them, as in a hand
        const at = (k) => ({ x: Math.sin(rad * k) * r, y: r - Math.cos(rad * k) * r, d: turn * k });
        const from = at(0.12);
        const to = at(1);
        const go = (p, q) => a.interpolate({ inputRange: [0, 1], outputRange: [p, q] });
        return <Animated.View key={card} style={{ position: 'absolute', transform: [{ translateX: go(from.x, to.x) }, { translateY: go(from.y, to.y) }, { rotate: a.interpolate({ inputRange: [0, 1], outputRange: [`${from.d}deg`, `${to.d}deg`] }) }] }}><PlayingCard card={card} w={w} /></Animated.View>;
      })}
    </View>
  );
}

/** Ace in Cards on the dashboard: the emblem and the name, and a hand of cards on the felt. */
export default function AcePoster() {
  const narrow = useWindowDimensions().width < 380; // then the cards would lie on the name
  return (
    <View style={StyleSheet.absoluteFill}>
      <Felt inset={9} />
      <View style={{ position: 'absolute', left: 25, top: 24, alignItems: 'center' }}>
        <Emblem size={46} style={{ marginBottom: -3 }} />
        <Title size={narrow ? 46 : 51} />
      </View>
      <OpenFan w={narrow ? 62 : 70} spread={narrow ? 13 : 15} style={{ position: 'absolute', right: narrow ? 58 : 74, top: narrow ? 44 : 38 }} />
    </View>
  );
}
