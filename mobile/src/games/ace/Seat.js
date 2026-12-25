/** The people at the table: everyone else round the edge, and you at the bottom with your mic. */
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import Text, { AnimatedText } from '../../lib/Text';
import { Avatar } from '../../kit';
import { MicButton, TalkBadge } from '../../kit/Voice';
import { tr } from '../../platform/language';
import { ordinal } from '../../lib/format';
import { Backs, MiniCards } from './PlayingCard';
import { fitLabel } from './fit';
import { BRIGHT, CLUB } from './theme';
import { shortName } from '../../platform/computer/AIPlayerFactory';

const { c, f } = CLUB;

/** Gives a little when the number changes, so the eye finds what has changed. */
function Count({ n, size = 18, danger }) {
  const [hop] = useState(() => new Animated.Value(1));
  const was = useRef(n);
  useEffect(() => {
    if (was.current === n) return;
    const more = n > was.current;
    was.current = n;
    hop.setValue(more ? 1.6 : 1.25);
    Animated.spring(hop, { toValue: 1, speed: 12, bounciness: 10, useNativeDriver: true }).start();
  }, [n, hop]);
  return <AnimatedText style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.25, color: danger ? '#ffb3b8' : c.text, transform: [{ scale: hop }] }} allowFontScaling={false}>{n}</AnimatedText>;
}

/** What to say instead of the cards: safe, out, or left. `room`: how wide it may get. */
export function Status({ place, out, size = 12.5, room = 200 }) {
  if (out) return <Text style={[s.state, { fontSize: size, color: c.faint }]}>{tr(out === 'left' ? 'ace.seat.left' : 'ace.seat.out')}</Text>;
  return (
    <View style={s.safe}>
      {(room > 96 || room < 76) && <ShieldCheck size={size + 2} color="#06251a" strokeWidth={2.6} />}
      <Text style={[s.state, { fontSize: size, lineHeight: size * 1.25, color: '#06251a' }]} numberOfLines={1}>{room < 76 ? ordinal(place) : place === 1 ? tr('ace.seat.safeFirst') : tr('ace.safeAs', { rank: ordinal(place) })}</Text>
    </View>
  );
}

/**
 * count  how many cards they hold;  cards  their penalty cards;  place  1 for the first who was safe
 * lost   they have just lost the round
 */
export const Seat = memo(function Seat({ id, seat, name, count, cards, fresh, online, missing, active, place, out, lost }) {
  const { x, y, w, h } = seat;
  const three = h >= 78; // room for a third line, with the penalty cards on their own
  const narrow = three && w < 120; // at the sides of a small phone the name gets a line of its own, over the picture
  const face = Math.min(w < 120 ? 28 : three ? 38 : 34, h * 0.56);
  const room = w - face - 26;
  const space = narrow ? w - 18 : room;
  const shown = fitLabel(name, space, 16, 1) < 12 ? shortName(name) : name; // a computer's face says the rest
  const font = fitLabel(shown, space, w > 150 ? 16 : 15, 9);
  const mini = three ? 20 : 18;
  const holding = !out && !place;
  const minis = <MiniCards cards={cards} w={mini} room={three ? w - 18 : room - (holding ? 50 : 0)} fresh={fresh} />;
  const title = <Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 20, color: c.text }} numberOfLines={1}>{shown}</Text>;
  return (
    <View
      style={[s.seat, { left: x, top: y, width: w, height: h, opacity: out ? 0.62 : 1 }, active && s.active, lost && s.lost]}
      accessible
      accessibilityLabel={[name, out ? tr(out === 'left' ? 'common.leftMatch' : 'ace.watch.out') : place ? tr('ace.seat.safe') : tr('ace.cards', { n: count }), tr('ace.penalties', { n: cards.length }), active && tr('common.hasTurn'), !online && !out && tr('common.offline.tag')].filter(Boolean).join(', ')}
    >
      {narrow && title}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar name={name} size={face} online={online || out ? undefined : false} missing={out ? null : missing} ring={active ? BRIGHT : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {!narrow && title}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 }}>
            {holding ? <><Backs count={count} w={12} /><Count n={count} danger={count === 1} /></> : <Status place={place} out={out} room={room - (three || !cards.length ? 0 : 30)} />}
            {!three && cards.length > 0 && <View style={{ marginLeft: 'auto' }}>{minis}</View>}
          </View>
        </View>
      </View>
      {three && cards.length > 0 && <View style={{ marginTop: 1 }}>{minis}</View>}
      <TalkBadge userId={id} size={22} style={{ position: 'absolute', left: face - 6, top: narrow ? 14 : -5 }} />
    </View>
  );
});

/** You, next to your cards: picture, name, your mic, and your penalty cards. */
export function Me({ rect, wide, table, name, cards, fresh, active, place, out, lost, count }) {
  const tight = rect.w < 160;
  const face = wide ? (rect.h > 110 ? 36 : 30) : 34;
  const beside = fitLabel(name, wide ? rect.w - face - 30 : rect.w - face - (table.local ? 150 : 260), 17, wide ? 1 : 9);
  const over = wide && beside < 10.5; // a long name gets the whole width, above the picture
  const font = over ? fitLabel(name, rect.w - 20, 14, 8.4) : beside;
  const state = out || place ? <Status place={place} out={out} room={rect.w - face - 30} /> : null;
  const label = [name, tr('ace.penalties', { n: cards.length }), active && tr('common.yourTurn')].filter(Boolean).join(', ');
  if (!wide) {
    return (
      <View style={[s.seat, s.bar, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }, active && s.active, lost && s.lost]} accessibilityLabel={label}>
        <Avatar name={name} size={face} ring={active ? BRIGHT : undefined} />
        <View style={{ flexShrink: 1, minWidth: 0 }}><Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 22, color: c.text }} numberOfLines={1}>{name}</Text></View>
        {state}
        <View style={{ flex: 1, alignItems: 'flex-end' }}><MiniCards cards={cards} w={20} room={96} fresh={fresh} /></View>
        <MicButton room={table} size={35} compact />
      </View>
    );
  }
  const line = rect.h > 108;
  return (
    <View style={[s.seat, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, justifyContent: 'space-between', paddingVertical: 7 }, active && s.active, lost && s.lost]} accessibilityLabel={label}>
      {over && <Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 16, marginTop: -2, color: c.text }} numberOfLines={1}>{name}</Text>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar name={name} size={over ? 22 : face} ring={active ? BRIGHT : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {!over && <Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 20, color: c.text }} numberOfLines={1}>{name}</Text>}
          {state ?? <Text style={s.mine} numberOfLines={1}>{tr('ace.cards', { n: count })}</Text>}
        </View>
      </View>
      {line && <View style={{ height: 29, justifyContent: 'center' }}>{cards.length ? <MiniCards cards={cards} w={20} room={rect.w - 18} fresh={fresh} /> : <Text style={s.none}>{tr('ace.noPenalties')}</Text>}</View>}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MicButton room={table} size={line ? 35 : 31} compact={tight} />
        {!line && <View style={{ marginLeft: 'auto' }}><MiniCards cards={cards} w={17} room={rect.w - 110} fresh={fresh} /></View>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  seat: { position: 'absolute', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 9, borderWidth: 1.2, borderColor: 'rgba(233,196,117,0.36)', backgroundColor: 'rgba(3,20,14,0.74)' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 9 },
  active: { borderColor: BRIGHT, backgroundColor: 'rgba(30,66,44,0.95)', boxShadow: `0px 0px 0px 2px rgba(243,214,146,0.45), 0px 0px 16px rgba(243,214,146,0.35)` },
  lost: { borderColor: '#ff6b74', backgroundColor: 'rgba(86,14,25,0.92)', boxShadow: '0px 0px 0px 2px rgba(255,107,116,0.4), 0px 0px 18px rgba(255,107,116,0.35)' },
  state: { fontFamily: f.uiX, letterSpacing: 0.2 },
  safe: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, height: 22, borderRadius: 6, backgroundColor: c.good },
  mine: { fontFamily: f.uiSemi, fontSize: 12.5, lineHeight: 16, color: c.muted },
  none: { fontFamily: f.uiSemi, fontSize: 12, lineHeight: 16, color: c.faint },
});
