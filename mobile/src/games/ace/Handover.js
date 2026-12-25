/** Pass & Play: before a turn the hand is covered, until the next player says the phone is theirs. The table stays in view. */
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Eye, Smartphone } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn } from '../../kit';
import { bump, warn } from '../../lib/haptics';
import { reducedMotion, useArrive } from '../../lib/motion';
import { tr } from '../../platform/language';
import { Inlay } from './Deco';
import { fitTitle } from './fit';
import { seatHelpers, useAce } from './state';
import { BRIGHT, CLUB } from './theme';

const { f, c } = CLUB;

export default function Handover({ table, geo }) {
  const { take } = useAce();
  const { waiting } = table;
  const { name } = seatHelpers(table);
  const enter = useArrive(30);
  const who = name(table.me);
  const [first] = who.split(' ');
  useEffect(() => { warn(); }, []);
  const { hand, me, wide } = geo;
  const top = wide ? hand.y : me.y;
  const height = hand.y + hand.h - top;
  const w = Math.min(hand.w, 560);
  const row = w > 430;
  const size = fitTitle(who, row ? w - 330 : w - 120, 30, 16);
  return (
    <View style={[s.cover, { top: top - 6, height: height + 14, left: wide ? hand.x - 4 : 0, right: 0 }]} accessibilityViewIsModal>
      <Animated.View style={[s.card, row && { flexDirection: 'row' }, { width: w, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
        <Inlay inset={5} back="#0c3a2a" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, flex: row ? 1 : undefined }}>
          <Passing from={waiting.from === null ? null : name(waiting.from)} to={who} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.line} numberOfLines={1}>{tr(waiting.kind === 'held' ? 'common.hand.back' : 'common.hand.pass')}</Text>
            <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.25, color: '#fffaf0' }} numberOfLines={1}>{who}</Text>
          </View>
        </View>
        <Btn title={tr('common.hand.me', { name: first.slice(0, 12) })} icon={Eye} onPress={() => { bump(); take(); }} label={tr('ace.hand.show', { name: who })} style={{ minWidth: 178, marginBottom: 4 }} />
      </Animated.View>
    </View>
  );
}

/** The phone travels from the last player to the next. */
function Passing({ from, to }) {
  const [go] = useState(() => new Animated.Value(reducedMotion() ? 0.5 : 0));
  useEffect(() => {
    if (reducedMotion() || !from) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(go, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }), Animated.delay(400),
      Animated.timing(go, { toValue: 0, duration: 0, useNativeDriver: true }), Animated.delay(150),
    ]));
    loop.start();
    return () => loop.stop();
  }, [go, from]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {from && (
        <>
          <View style={{ opacity: 0.75 }}><Avatar name={from} size={32} /></View>
          <View style={{ width: 46, height: 36, justifyContent: 'center' }}>
            <Animated.View style={{ position: 'absolute', left: 4, opacity: go.interpolate({ inputRange: [0, 0.12, 0.88, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: go.interpolate({ inputRange: [0, 1], outputRange: [-10, 28] }) }, { rotate: go.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-14deg', '6deg', '14deg'] }) }] }}><Smartphone size={25} color={BRIGHT} strokeWidth={2.2} /></Animated.View>
          </View>
        </>
      )}
      <Avatar name={to} size={50} ring={BRIGHT} />
    </View>
  );
}

const s = StyleSheet.create({
  cover: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  card: { gap: 14, alignItems: 'stretch', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 14, backgroundColor: '#0c3a2a', borderWidth: 1.4, borderColor: BRIGHT, borderRadius: 12, boxShadow: '0px 10px 26px rgba(0,0,0,0.55)' },
  line: { fontFamily: f.uiBold, fontSize: 14, lineHeight: 18, color: c.muted },
});
