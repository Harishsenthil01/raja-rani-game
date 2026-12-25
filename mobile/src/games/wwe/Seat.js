/** The people at the table: everyone round the edges, and your own line at the bottom. */
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { Avatar } from '../../kit';
import { MicButton, TalkBadge } from '../../kit/Voice';
import { useVoice } from '../../state/voice';
import { CardBack, MiniCard } from './Card';
import { themed } from './skin';
import Fit from '../../lib/Fit';

/** Cards face down in a pile. Up to three show; the rest is in the number on it. */
const Pile = memo(function Pile({ rect, cards }) {
  const { s } = useLook();
  const show = Math.min(3, cards);
  if (!show) return <View pointerEvents="none" style={[s.empty, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: rect.w * 0.09 }]} />;
  return Array.from({ length: show }, (_, i) => (
    <CardBack flat key={i} width={rect.w} height={rect.h} style={{ position: 'absolute', left: rect.x + (show - 1 - i) * 2, top: rect.y - (show - 1 - i) * 2 }} />
  ));
});

/** The number of cards someone holds. It jumps when it changes, and won cards float away from it as "+5": up, or sideways (`aside`: from how far away, + to the right, - to the left). */
function Count({ at, count, size = 16, aside }) {
  const { s } = useLook();
  const [hop] = useState(() => new Animated.Value(1));
  const [rise] = useState(() => new Animated.Value(1));
  const [gain, setGain] = useState(0);
  const was = useRef(count);
  useEffect(() => {
    const more = count - was.current;
    if (!more) return;
    was.current = count;
    hop.setValue(more > 0 ? 1.7 : 1.25);
    Animated.spring(hop, { toValue: 1, speed: 12, bounciness: 13, useNativeDriver: true }).start();
    if (more < 1) return;
    setGain(more);
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [count, hop, rise]);
  const go = rise.interpolate({ inputRange: [0, 1], outputRange: aside ? [aside, aside + Math.sign(aside) * 34] : [-8, -46] });
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: at.x - 30, top: at.y - 13, width: 60, height: 26, alignItems: 'center', justifyContent: 'center', zIndex: 8 }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[s.count, { transform: [{ scale: hop }] }]}><Text style={[s.countText, { fontSize: size, lineHeight: size * 1.2 }]}>{count}</Text></Animated.View>
      {gain > 0 && (
        <Animated.View style={{ position: 'absolute', opacity: rise.interpolate({ inputRange: [0, 0.1, 0.65, 1], outputRange: [0, 1, 1, 0] }), transform: [aside ? { translateX: go } : { translateY: go }] }}>
          <Text style={s.gain}>+{gain}</Text>
        </Animated.View>
      )}
    </View>
  );
}

/** A soft outline that breathes round whoever has the turn: round a picture, or (`w`, `h`) round a card. */
export function Halo({ x = 0, y = 0, w, h = w, round = w, color }) {
  const { c } = useLook();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const to = (toValue) => Animated.timing(a, { toValue, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x - 7, top: y - 7, width: w + 14, height: h + 14, borderRadius: round + 7, borderWidth: 3, borderColor: color ?? c.gold, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.05] }) }] }} />;
}

/**
 * An opponent: picture, name, and the pile their cards come from.
 * cards   how many lie in the pile right now (a card in the middle isn't in it)
 * count   how many they hold in all
 * card    their top card, when it lies face up on the pile ("Open cards"); a tap opens it large
 */
export const Seat = memo(function Seat({ id, seat, name, cards, count, card, onView, online, missing, active, out, dealing }) {
  const { c, f, s, tr } = useLook();
  const { face, pile, side } = seat;
  const left = out?.reason === 'left';
  const bar = side === 'bar';
  const align = side === 'right' ? 'flex-end' : side === 'top' ? 'center' : 'flex-start';
  const picture = (
    <View accessible accessibilityLabel={[name, out ? tr(left ? 'wwe.seat.left' : 'wwe.seat.out') : tr('common.cards', { n: count }), active && tr('common.hasTurn'), !online && tr('common.offline.tag')].filter(Boolean).join(', ')}>
      {active && <Halo w={face.size} />}
      <View style={{ opacity: out ? 0.45 : 1 }}><Avatar name={name} size={face.size} online={online ? undefined : false} missing={out ? null : missing} ring={active ? c.gold : 'rgba(255,255,255,0.35)'} /></View>
      <TalkBadge userId={id} size={21} style={{ position: 'absolute', left: face.size - 13, top: bar ? -2 : -6, zIndex: 9 }} />
    </View>
  );
  const label = <Name active={active}>{name}</Name>;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {bar ? <Beside at={seat.text}>{picture}{label}</Beside> : <View pointerEvents="none" style={{ position: 'absolute', left: face.x, top: face.y }}>{picture}</View>}
      {out ? (
        <View pointerEvents="none" style={[s.out, { left: pile.x, top: pile.y, width: pile.w, height: pile.h, borderRadius: pile.w * 0.09 }]}>
          <Text style={{ fontFamily: f.display, fontSize: Math.min(20, pile.w * 0.4), color: c.muted }}>{tr(left ? 'wwe.seat.left' : 'wwe.seat.out').toUpperCase()}</Text>
        </View>
      ) : !dealing && (
        <>
          <Pile rect={pile} cards={cards} />
          {card && <Pressable onPress={() => onView(card)} hitSlop={4} accessibilityRole="button" accessibilityLabel={tr('wwe.seat.card', { name, card: card.name })} style={{ position: 'absolute', left: pile.x, top: pile.y }}><MiniCard card={card} width={pile.w} height={pile.h} /></Pressable>}
          <Count at={seat.count} count={count} size={bar ? 18 : 16} aside={bar ? 30 : 0} />
        </>
      )}
      {!bar && (
        <View pointerEvents="none" style={{ position: 'absolute', left: seat.name.x - 3, top: seat.name.y, width: seat.name.w + 6, alignItems: align }}>{label}</View>
      )}
    </View>
  );
});

/** Someone's name, on gold when it's their turn. */
const Name = ({ active, large, children }) => {
  const { c, s } = useLook();
  return (
  <View style={[s.name, large && { height: 24, borderRadius: 7 }, active && { backgroundColor: c.gold }]}>
    <Fit style={[s.nameText, large && { fontSize: 14, lineHeight: 18 }, active && { color: c.goldInk }]} min={0.7}>{children}</Fit>
  </View>
);
};

/** Picture and name in one line, right up against the cards that follow them. */
const Beside = ({ at, children }) => {
  const { s } = useLook();
  return <View pointerEvents="none" style={[s.beside, { left: at.x, top: at.y, width: at.w, height: at.h }]}>{children}</View>;
};

/** You: picture, name, cards and their number, and your mic next to them. */
export const MyLine = memo(function MyLine({ geo, table, name, cards, count, active, dealing }) {
  const { c } = useLook();
  const { text, face, pile, mic, compact, spot } = geo.me;
  const talk = useVoice()?.available;
  // Won cards float away on the side without the mic, and never over the card you're about to play.
  const away = talk ? spot.x - geo.me.count.x - 14 : 32;
  return (
    <>
      <Beside at={text}>
        <Avatar name={name} size={face.size} ring={active ? c.gold : 'rgba(255,255,255,0.35)'} />
        <Name active={active} large>{name}</Name>
      </Beside>
      {!dealing && <Pile rect={pile} cards={cards} />}
      {!dealing && <Count at={geo.me.count} count={count} size={20} aside={away} />}
      <View style={{ position: 'absolute', left: mic.x, top: mic.y, height: mic.h, justifyContent: 'center' }} pointerEvents="box-none"><MicButton room={table} size={36} compact={compact} /></View>
    </>
  );
});

const useLook = themed((c, f) => ({
  empty: { position: 'absolute', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.28)' },
  out: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(8,8,11,0.45)' },
  count: { minWidth: 27, paddingHorizontal: 6, borderRadius: 7, backgroundColor: '#0b0b10', borderWidth: 1.5, borderColor: c.gold, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: f.num, color: c.gold },
  gain: { fontFamily: f.display, fontSize: 30, lineHeight: 36, paddingHorizontal: 4, color: c.gold, textShadowColor: '#000', textShadowRadius: 6 },
  name: { height: 20, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 6, maxWidth: '100%', flexShrink: 1 },
  nameText: { fontFamily: f.uiBold, fontSize: 13, lineHeight: 17, color: c.text, textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3 },
  beside: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
}));
