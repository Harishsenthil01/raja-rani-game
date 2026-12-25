/** Pass & Play: between two turns, and between two players who fill in their sheets, the desk is covered, until the next player says the phone is in their hands. */
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, Smartphone } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn } from '../../kit';
import { bump, warn } from '../../lib/haptics';
import { reducedMotion, useArrive } from '../../lib/motion';
import { tr } from '../../platform/language';
import Letters from './Letters';
import { Notebook, StickyNote, Tape } from './Paper';
import { fitTitle } from './fit';
import { inWords } from './labels';
import { seatHelpers, useBingo } from './state';
import { INK, PAPER } from './theme';

const { f, c } = PAPER;

export default function Handover({ table }) {
  const { take } = useBingo();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { waiting, match } = table;
  const { name } = seatHelpers(table);
  const enter = useArrive(40);
  const who = name(table.me);
  const [first] = who.split(' ');
  const wide = width > height * 1.1;
  const room = Math.min(wide ? width - 330 : width - 40, 420);
  const last = match.calls.at(-1);
  const size = fitTitle(who, room - 44, 50, 20);
  useEffect(() => { warn(); }, []);
  const why = waiting.kind === 'held' ? tr('common.hand.held')
    : waiting.kind === 'fill' ? tr('bingo.hand.fill')
    : waiting.kind === 'start' ? tr('bingo.hand.start')
      : last.cause === 'timeout' ? tr('bingo.hand.timeout', { name: name(last.callerId), n: last.number })
        : tr('bingo.hand.called', { name: name(last.callerId), n: inWords(last.number).toLowerCase() });
  return (
    <View style={[s.cover, { left: -insets.left, right: -insets.right }]} accessibilityViewIsModal>
      <Notebook />
      <Animated.View style={[s.body, wide && { flexDirection: 'row', gap: 36 }, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
        <Passing from={waiting.from === null ? null : name(waiting.from)} to={who} number={waiting.kind === 'next' ? last?.number : null} />
        <View style={[s.card, { width: room }]}>
          <Tape w={70} turn={-3} style={{ top: -11, left: room / 2 - 36 }} />
          <Text style={s.line}>{tr(waiting.kind === 'held' ? 'common.hand.back' : waiting.same ? 'common.hand.same' : 'common.hand.pass')}</Text>
          <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.24, color: INK, textAlign: 'center' }} numberOfLines={1}>{who}</Text>
          <Letters word={match.mode.letters} count={match.progress[table.me]} size={22} small />
          <Text style={[s.line, { color: INK, marginTop: 2 }]}>{why}</Text>
          <Btn title={tr(first.length > 9 ? 'common.hand.me' : 'bingo.hand.show', { name: first.slice(0, 18) })} icon={Eye} size={room < 340 ? 'md' : 'lg'} style={{ alignSelf: 'stretch', marginTop: 9, marginBottom: 5 }} onPress={() => { bump(); take(); }} />
          <Text style={s.small}>{tr('common.hand.away')}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

/** The phone travels from the last player to the next. The number that was called lies next to it. */
function Passing({ from, to, number }) {
  const [go] = useState(() => new Animated.Value(reducedMotion() ? 0.5 : 0));
  useEffect(() => {
    if (reducedMotion() || !from) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(go, { toValue: 1, duration: 1050, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }), Animated.delay(450),
      Animated.timing(go, { toValue: 0, duration: 0, useNativeDriver: true }), Animated.delay(150),
    ]));
    loop.start();
    return () => loop.stop();
  }, [go, from]);
  return (
    <View style={{ alignItems: 'center', gap: 14 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {from && (
          <>
            <View style={{ width: 58, alignItems: 'center', opacity: 0.75 }}><Avatar name={from} size={48} /><Text style={s.from} numberOfLines={1}>{from}</Text></View>
            <View style={{ width: 84, height: 50, justifyContent: 'center' }}>
              <View style={s.way}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={s.dot} />)}</View>
              <Animated.View style={{ position: 'absolute', left: 6, opacity: go.interpolate({ inputRange: [0, 0.12, 0.88, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: go.interpolate({ inputRange: [0, 1], outputRange: [-6, 62] }) }, { rotate: go.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-14deg', '6deg', '14deg'] }) }] }}><Smartphone size={36} color={c.accent} strokeWidth={2.2} /></Animated.View>
            </View>
          </>
        )}
        <Avatar name={to} size={96} ring={INK} />
        {number != null && <StickyNote size={54} turn={9} style={{ position: 'absolute', right: -22, bottom: -14 }}>{number}</StickyNote>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cover: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 70 },
  body: { alignItems: 'center', gap: 34, paddingTop: 30 },
  card: { alignItems: 'center', gap: 3, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14, backgroundColor: '#fffdf6', ...PAPER.panel },
  line: { fontFamily: f.uiBold, fontSize: 15, lineHeight: 20, color: c.muted, textAlign: 'center' },
  small: { marginTop: 4, fontFamily: f.ui, fontSize: 13, lineHeight: 17, color: c.muted },
  from: { marginTop: 3, fontFamily: f.uiBold, fontSize: 12, lineHeight: 15, color: INK },
  way: { position: 'absolute', left: 10, right: 6, flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(47,111,222,0.4)' },
});
