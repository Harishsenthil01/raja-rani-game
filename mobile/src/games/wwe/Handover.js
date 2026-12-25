/** Pass & Play: between two turns the table is covered, until the next player says the phone is in their hands. */
import { useEffect, useState } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, Play, Smartphone } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, T } from '../../kit';
import { bump, warn } from '../../lib/haptics';
import { reducedMotion, useArrive } from '../../lib/motion';
import { CardBack, fit } from './Card';
import { Halo } from './Seat';
import { seatHelpers, useWwe } from './state';
import { themed } from './skin';

export default function Handover({ table }) {
  const { s, tr } = useLook();
  const { take } = useWwe();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { waiting, match, config } = table;
  const open = config.openCards; // nothing to hide: this only shows after a break
  const { name } = seatHelpers(table);
  // Why it is their turn. It stands under their name and is read with it: "Hari / Won 5 cards and picks…"
  const cards = tr('common.cards', { n: waiting.cards ?? 0 });
  const why = waiting.kind === 'held' ? tr('common.hand.held') : tr(`wwe.hand.${waiting.kind}`, { cards, stat: waiting.stat, name: waiting.userId === undefined ? '' : name(waiting.userId) }, tr('wwe.hand.next'));
  const enter = useArrive(60);
  const who = name(table.me);
  const [first] = who.split(' ');
  const wide = width > height;
  const room = Math.min(wide ? width - 330 : width - 48, 440);
  useEffect(() => { warn(); }, []);
  return (
    <View style={[s.cover, { left: -insets.left, right: -insets.right }]} accessibilityViewIsModal>
      <Animated.View style={[s.body, wide && { flexDirection: 'row', gap: 34 }, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
        {waiting.from === null ? <Held name={who} /> : <Passing from={name(waiting.from)} to={who} />}
        <View style={{ width: room, gap: 5, alignItems: wide ? 'flex-start' : 'center' }}>
          <T v="muted">{tr(waiting.kind === 'held' ? 'common.hand.back' : waiting.same ? 'common.hand.same' : 'common.hand.pass')}</T>
          <Text style={[s.name, { fontSize: fit(who, room - 8, 58), lineHeight: fit(who, room - 8, 58) * 1.12 }]} numberOfLines={1}>{who}</Text>
          <T v="bold" style={{ textAlign: wide ? 'left' : 'center' }}>{why}</T>
          <Btn title={open ? tr('computer.resume') : tr('wwe.hand.show', { name: first.slice(0, 14) })} icon={open ? Play : Eye} size="lg" style={{ alignSelf: 'stretch', marginTop: 11 }} onPress={() => { bump(); take(); }} />
          <T v="small" style={{ marginTop: 3 }}>{tr(open ? 'wwe.hand.countOpen' : 'wwe.hand.count', { cards: tr('common.cards', { n: match.counts[table.me] }) })}</T>
        </View>
      </Animated.View>
    </View>
  );
}

/** The phone travels from the last player to the next. */
function Passing({ from, to }) {
  const { c, s } = useLook();
  const [go] = useState(() => new Animated.Value(reducedMotion() ? 0.5 : 0));
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(go, { toValue: 1, duration: 1050, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.delay(450),
      Animated.timing(go, { toValue: 0, duration: 0, useNativeDriver: true }),
      Animated.delay(150),
    ]));
    loop.start();
    return () => loop.stop();
  }, [go]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={{ width: 56, alignItems: 'center', opacity: 0.7 }}>
        <Avatar name={from} size={50} />
        <Text style={s.from} numberOfLines={1}>{from}</Text>
      </View>
      <View style={{ width: 84, height: 50, justifyContent: 'center' }}>
        <View style={s.way}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={s.dot} />)}</View>
        <Animated.View style={[s.phone, { opacity: go.interpolate({ inputRange: [0, 0.12, 0.88, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: go.interpolate({ inputRange: [0, 1], outputRange: [-6, 62] }) }, { rotate: go.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-14deg', '6deg', '14deg'] }) }] }]}>
          <Smartphone size={34} color={c.gold} strokeWidth={2.1} />
        </Animated.View>
      </View>
      <View style={{ width: 104, height: 104, marginLeft: 7 }}>
        <Halo w={104} />
        <Avatar name={to} size={104} ring={c.gold} />
      </View>
    </View>
  );
}

/** Nobody to take it from: the player, with their cards behind them. */
function Held({ name }) {
  const { c } = useLook();
  return (
    <View style={{ width: 176, height: 156, alignItems: 'center', justifyContent: 'flex-end' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {[[-27, -13], [27, 13], [0, 0]].map(([x, turn]) => <CardBack flat key={turn} width={88} style={{ position: 'absolute', top: 4 + Math.abs(x) * 0.3, left: 44 + x, transform: [{ rotate: `${turn}deg` }] }} />)}
      <Avatar name={name} size={82} ring={c.gold} />
    </View>
  );
}

const useLook = themed((c, f) => ({
  cover: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,9,12,0.95)' },
  body: { alignItems: 'center', gap: 22, paddingTop: 34 },
  name: { fontFamily: f.display, color: c.gold, textTransform: 'uppercase', letterSpacing: 0.5, paddingRight: 6 },
  from: { marginTop: 3, fontFamily: f.uiBold, fontSize: 12, lineHeight: 15, color: c.text },
  way: { position: 'absolute', left: 10, right: 6, flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(247,201,72,0.38)' },
  phone: { position: 'absolute', left: 6 },
}));
