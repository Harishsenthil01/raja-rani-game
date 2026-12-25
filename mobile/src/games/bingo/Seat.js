/** The people at the desk: a name tag for everyone else, and the line with your name on your own sheet. */
import { memo, useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import Text from '../../lib/Text';
import { Avatar } from '../../kit';
import { MicButton, TalkBadge } from '../../kit/Voice';
import { useVoice } from '../../state/voice';
import { tr } from '../../platform/language';
import { Cross } from './Paper';
import Letters, { lettersWidth } from './Letters';
import { fitLabel } from './fit';
import { INK, NOTE, PAPER, RED } from './theme';

const { f, c } = PAPER;
const paper = { borderWidth: 1.8, borderColor: INK, borderRadius: 11, borderTopRightRadius: 5, borderBottomLeftRadius: 6 };

/** Shows for a moment that this player's sheet was marked too. */
function Marked() {
  const [a] = useState(() => new Animated.Value(0));
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(true);
    const run = Animated.sequence([Animated.spring(a, { toValue: 1, speed: 20, bounciness: 12, useNativeDriver: true }), Animated.delay(420), Animated.timing(a, { toValue: 0, duration: 220, useNativeDriver: true })]);
    run.start();
    return () => run.stop();
  }, [a]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', right: -11, bottom: -13, width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', borderWidth: 1.5, borderColor: INK, opacity: a, transform: [{ scale: a }] }}><View style={{ position: 'absolute', left: 3, top: 3 }}><Cross size={21} color={RED} on={on} seed={3} /></View></Animated.View>;
}

/**
 * word    BINGO, or longer for a bigger sheet
 * count   their complete lines, which is how many letters are crossed out
 * marked  the number that has just been crossed out on their sheet, for a moment
 */
export const Seat = memo(function Seat({ id, seat, name, word, count, online, missing, active, left, marked, index = 0 }) {
  const { x, y, w, h, bar } = seat;
  // The picture sticks on a corner of the tag, so the name and the letters both get its full width.
  const face = bar ? 28 : Math.min(33, h * 0.42);
  const long = lettersWidth(word) + 0.1;
  const size = bar ? Math.min(16, 101 / long) : Math.min(22, (w - 14) / long, h * 0.3);
  const room = bar ? w - face - size * long - 36 : w - face - 8;
  const font = fitLabel(name, room, w > 125 || bar ? 15 : 14, 8.6);
  const title = <Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 19, color: INK, textAlign: bar ? 'left' : 'center' }} numberOfLines={1}>{name}</Text>;
  const letters = left ? <Text style={{ fontFamily: f.uiBold, fontSize: 13, color: c.faint }}>{tr('bingo.seat.left')}</Text> : <Letters small word={word} count={count} size={size} />;
  return (
    <View
      style={[paper, { position: 'absolute', left: x, top: y, width: w, height: h, backgroundColor: active ? NOTE : '#fffdf6', opacity: left ? 0.6 : 1, transform: [{ rotate: `${bar ? 0 : (index % 2 ? 1 : -1) * 0.9}deg` }], boxShadow: active ? '0px 0px 0px 4px rgba(255,224,102,0.55), 2px 5px 8px rgba(60,35,10,0.4)' : '2px 4px 6px rgba(60,35,10,0.32)' }, bar ? { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8 } : { alignItems: 'center', justifyContent: 'center', gap: h > 70 ? 6 : 2, paddingHorizontal: 5 }]}
      accessible
      accessibilityLabel={[name, left ? tr('common.leftMatch') : tr('bingo.seat.letters', { n: Math.min(count, word.length) }), active && tr('common.hasTurn'), !online && !left && tr('common.offline.tag')].filter(Boolean).join(', ')}
    >
      {bar ? (
        <>
          <Avatar name={name} size={face} online={online ? undefined : false} missing={left ? null : missing} />
          <View style={{ flex: 1, minWidth: 0 }}>{title}</View>
          {letters}
        </>
      ) : (
        <>
          <View style={{ position: 'absolute', left: -6, top: -7 }}><Avatar name={name} size={face} ring={INK} online={online ? undefined : false} missing={left ? null : missing} /></View>
          <View style={{ alignSelf: 'stretch', paddingLeft: face - 10 }}>{title}</View>
          {letters}
        </>
      )}
      <TalkBadge userId={id} size={22} style={{ position: 'absolute', left: bar ? 22 : face - 15, top: -11 }} />
      {marked != null && !left && <Marked key={marked} />}
    </View>
  );
});

/** You, at the bottom of your sheet: picture, name, and your mic next to it. */
export function MyLine({ rect, table, name, active }) {
  const tight = rect.w < 300;
  const tiny = rect.w < 230; // the smallest phones: the name needs the room more than the picture
  const compact = tight || name.length > 11;
  const mic = useVoice()?.available ? 35 + (compact ? 50 : 104) : 0;
  const font = fitLabel(name, rect.w - (tiny ? 0 : 33) - mic - 34, 16, 8.6);
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
      {!tiny && <Avatar name={name} size={27} />}
      <View style={[{ flexShrink: 1, minWidth: 0, paddingHorizontal: 6, borderRadius: 6 }, active && { backgroundColor: NOTE }]}><Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 22, color: INK }} numberOfLines={1}>{name}</Text></View>
      <View style={{ flex: 1 }} />
      <MicButton room={table} size={35} compact={compact} />
    </View>
  );
}
