/** The rules: three turns to try out, and then everything in words. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ArrowRight, RotateCcw } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Btn, T } from '../../kit';
import { bump, fail, success, tap } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { Felt } from './Deco';
import { PlayingCard } from './PlayingCard';
import Suit from './Suit';
import { fitTitle } from './fit';
import { howSteps } from '../../platform/howTo';
import { tr } from '../../platform/language';
import { cardName, manyOf } from './labels';
import { highest, playable, suitOf } from './local/deck';
import { BRIGHT, CLUB } from './theme';

const { c, f } = CLUB;

/** Three turns to try. `who`: the players of the example; 1 is Ravi, 2 is Priya. */
const LESSONS = [
  { id: 1, lead: 'H', played: [[1, '9H'], [2, 'KH']], hand: ['QH', '4H', 'AS', '7C'] },
  { id: 2, lead: 'C', played: [[1, '9C'], [2, 'JC']], hand: ['QH', '5D', 'AS'] },
  { id: 3, lead: 'D', played: [[1, '3D']], hand: ['2D'], prize: 'AS' },
];

/** One turn to try. Tap a card and see what happens. */
function Lesson({ lesson, onNext, last }) {
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [mine, setMine] = useState(null);
  const [note, setNote] = useState(null); // why a card can't be played
  const [go] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const [end] = useState(() => new Animated.Value(0));
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const { played, hand, lead } = lesson;
  const can = playable(hand, lead);
  const w = Math.min(72, (Math.min(room || width - 60, 480) - 60) / 4.4);
  const cut = mine && suitOf(mine) !== lead;
  const high = mine && highest([...played.map(([userId, card]) => ({ userId, card })), { userId: 0, card: mine }]);

  const pick = (card) => {
    if (mine) return;
    if (!can.includes(card)) {
      fail();
      setNote(tr('ace.try.must', { suit: manyOf(lead) }));
      shake.setValue(0);
      Animated.timing(shake, { toValue: 1, duration: 380, easing: Easing.linear, useNativeDriver: true }).start();
      return;
    }
    tap();
    setNote(null);
    setMine(card);
    Animated.timing(go, { toValue: 1, duration: reducedMotion() ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      (suitOf(card) === lead ? success : bump)();
      timer.current = setTimeout(() => Animated.timing(end, { toValue: 1, duration: 420, useNativeDriver: true }).start(), 250);
    });
  };
  const spot = (i) => i * (w + 13);
  const rowW = played.length * (w + 13) + w;
  const say = (what, params) => tr(`ace.try.${lesson.id}${what}`, params);
  const title = say('');
  const text = note ?? (mine ? say('.done', { card: cardName(mine) }) : say('.ask'));
  return (
    <View style={s.table} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <Felt inset={6} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Suit suit={lead} size={19} edge="#fdfaf1" />
        <Text style={{ fontFamily: f.display, fontSize: fitTitle(title, 220, 24, 18), lineHeight: 30, color: '#fffaf0' }} accessibilityRole="header">{title}</Text>
      </View>
      <View style={{ width: rowW, height: w * 1.5 + 18 }}>
        {played.map(([who, card], i) => (
          <View key={card} style={{ position: 'absolute', left: spot(i), alignItems: 'center', width: w }}>
            <PlayingCard card={card} w={w} glow={mine && high.card === card ? (cut ? '#ff6b74' : BRIGHT) : undefined} />
            <Text style={s.who} numberOfLines={1}>{tr(`common.example.${who}`)}</Text>
          </View>
        ))}
        <View style={{ position: 'absolute', left: spot(played.length), alignItems: 'center', width: w }}>
          {mine
            ? <Animated.View style={{ transform: [{ translateY: go.interpolate({ inputRange: [0, 1], outputRange: [w * 1.7, 0] }) }, { rotate: go.interpolate({ inputRange: [0, 1], outputRange: ['0deg', cut ? '-7deg' : '2deg'] }) }] }}><PlayingCard card={mine} w={w} glow={high.card === mine ? BRIGHT : undefined} /></Animated.View>
            : <View style={[s.slot, { width: w, height: w * 1.5 }]} />}
          <Text style={[s.who, { color: BRIGHT }]}>{tr('common.you')}</Text>
        </View>
      </View>
      <Text style={[s.text, note && { color: '#ffb0b5' }]} accessibilityLiveRegion="polite">{text}</Text>
      <Animated.View style={{ flexDirection: 'row', gap: 9, height: w * 1.5 + 8, alignItems: 'flex-end', transform: [{ translateX: shake.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1], outputRange: [0, -8, 8, -6, 6, 0] }) }] }}>
        {lesson.prize && mine ? (
          <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, opacity: end, transform: [{ scale: end.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
            <PlayingCard card={lesson.prize} w={w} />
            <Text style={[s.text, { textAlign: 'left', maxWidth: 170 }]}>{tr('ace.try.costs', { card: cardName(lesson.prize) })}</Text>
          </Animated.View>
        ) : hand.filter((card) => card !== mine).map((card) => (
          <Pressable key={card} onPress={() => pick(card)} disabled={!!mine} accessibilityRole="button" accessibilityLabel={tr('ace.card.play', { card: cardName(card) })} style={({ pressed }) => [{ transform: [{ translateY: !mine && can.includes(card) ? -7 : 0 }] }, pressed && { opacity: 0.8 }]}>
            <PlayingCard card={card} w={w} dim={!mine && !can.includes(card)} glow={!mine && can.includes(card) ? BRIGHT : undefined} />
          </Pressable>
        ))}
      </Animated.View>
      <View style={{ height: 48, justifyContent: 'center' }}>
        {mine && <Btn title={tr(last ? 'common.again' : 'common.next')} icon={last ? RotateCcw : ArrowRight} variant="second" size="sm" onPress={onNext} style={{ minWidth: 150 }} />}
      </View>
    </View>
  );
}

export default function HowTo({ local, solo }) {
  const [n, setN] = useState(0);
  return (
    <View style={{ gap: 15 }}>
      <Lesson key={n} lesson={LESSONS[n % LESSONS.length]} last={n % LESSONS.length === LESSONS.length - 1} onNext={() => setN(n + 1)} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: -5 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {LESSONS.map((x, i) => <View key={x.title} style={{ width: 7, height: 7, transform: [{ rotate: '45deg' }], backgroundColor: i === n % LESSONS.length ? BRIGHT : 'rgba(243,214,146,0.28)' }} />)}
      </View>
      {howSteps('ace', 7, solo ? 'solo' : local ? 'local' : 'online').map(([title, text], i) => (
        <View key={title} style={{ flexDirection: 'row', gap: 13 }}>
          <View style={s.no}><Suit suit={'SHCD'[i % 4]} size={17} /></View>
          <View style={{ flex: 1, gap: 1 }}><T v="bold">{title}</T><T v="muted">{text}</T></View>
        </View>
      ))}
      <T v="small" style={{ color: c.faint, marginTop: 4 }}>{tr('ace.courts')}</T>
    </View>
  );
}

const s = StyleSheet.create({
  table: { overflow: 'hidden', alignItems: 'center', gap: 9, paddingTop: 17, paddingBottom: 12, paddingHorizontal: 18, borderRadius: 11, borderWidth: 1, borderColor: c.line2 },
  who: { marginTop: 2, fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 16, color: c.text },
  slot: { borderRadius: 6, borderWidth: 1.4, borderStyle: 'dashed', borderColor: BRIGHT, backgroundColor: 'rgba(243,214,146,0.09)' },
  text: { minHeight: 57, maxWidth: 400, fontFamily: f.uiBold, fontSize: 14.5, lineHeight: 19, color: '#eef2e6', textAlign: 'center' },
  no: { width: 32, height: 40, borderRadius: 5, backgroundColor: '#fdfaf1', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 4px rgba(0,0,0,0.4)' },
});
