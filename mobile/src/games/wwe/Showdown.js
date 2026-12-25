/** A stat has been called: every card in play comes to the middle, is compared, and goes to the winner. */
import { memo, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Fit from '../../lib/Fit';
import { reducedMotion } from '../../lib/motion';
import { CardBack, Flip, MiniCard } from './Card';
import { useMoments } from './clock';
import { centre, spread, WIN } from './layout';
import { FLY, HOLD, leadTimes, track, turnAt, TURN_MS } from './motion';
import { themed } from './skin';
import { shortName } from '../../platform/computer/AIPlayerFactory';

/** The caller's card lies in the centre. The others come to the side they sit on, as evenly as can be. Two cards share the centre. */
function useSlots(order, me, geo, seatOf) {
  return useMemo(() => {
    const [caller, ...rest] = order;
    const side = { left: [], right: [] };
    const free = [];
    for (const id of rest) (side[id === me ? '' : seatOf(id).side] ?? free).push(id);
    const high = (a, b) => seatOf(a).pile.y - seatOf(b).pile.y;
    side.left.sort(high);
    side.right.sort(high);
    for (const id of free) (side.left.length <= side.right.length ? side.left : side.right).push(id);
    while (side.left.length - side.right.length > 1) side.right.push(side.left.pop());
    while (side.right.length - side.left.length > 1) side.left.push(side.right.pop());
    const at = spread(geo.area, side.left.length, side.right.length);
    if (rest.length === 1) {
      const move = (at.centre.w / 2 + Math.min(34, geo.area.w * 0.04)) * (side.left.length ? 1 : -1);
      const other = { ...at.centre, x: at.centre.x - move };
      return { [caller]: { ...at.centre, x: at.centre.x + move }, [rest[0]]: other, centre: at.centre };
    }
    return { [caller]: at.centre, ...Object.fromEntries(side.left.map((id, i) => [id, at.left[i]])), ...Object.fromEntries(side.right.map((id, i) => [id, at.right[i]])), centre: at.centre };
  }, [order.join(), geo]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Showdown({ clock, times, geo, table, order, name, seatOf, pileOf, now }) {
  const { match, me } = table;
  const sd = match.showdown;
  const attr = match.attributes.find((a) => a.key === sd.stat);
  const slots = useSlots(order, me, geo, seatOf);
  const plays = useMemo(() => order.map((id) => sd.plays.find((p) => p.userId === id)), [order, sd.plays]);
  const leads = useMemo(() => leadTimes(plays, attr, times.gather), [plays, attr, times.gather]);
  const target = sd.winnerId === null ? { x: geo.pot.x + 12, y: geo.pot.y, w: 18, h: 26 } : pileOf(sd.winnerId);
  return order.map((id, i) => (
    <PlayCard
      key={id} clock={clock} times={times} now={now} order={i} last={order.length}
      start={id === sd.callerId ? (id === me ? geo.big : table.config.openCards ? geo.open : geo.caller) : id === me ? geo.hand : pileOf(id)}
      slot={slots[id]} middle={slots.centre} target={target}
      card={match.cards[id]} attr={attr} open={id === me || table.config.openCards} fresh={geo.wide && (id === me || (id === sd.callerId && table.config.openCards))}
      piled={id !== me && id !== sd.callerId} wins={sd.winnerId === id} tied={sd.tied.includes(id) && sd.winnerId === null} leads={leads[id]} label={shortName(name(id))}
    />
  ));
}

const PlayCard = memo(function PlayCard({ clock, times, now, order, last, start, slot, middle, target, card, attr, open, fresh, piled, wins, tied, leads, label }) {
  const { c, s } = useLook();
  const turned = useMoments(clock, [turnAt(order)], now) > 0;
  const m = useMemo(() => {
    const at = centre(slot);
    const from = centre(start);
    const hub = centre(middle);
    const to = centre(target);
    const { verdict, gather, leave, land } = times;
    const calm = reducedMotion();
    const set = HOLD + order * 40; // they set off one after another
    const come = gather + order * 25;
    const met = leave - 110;
    const turn = turnAt(order);
    const pile = (middle.w * 0.86) / slot.w;
    const best = wins ? WIN : tied ? 1.04 : 0.93;
    const off = { x: (((order * 37) % 11) - 5) * 1.5, y: (((order * 53) % 9) - 4) * 1.4, turn: (((order * 29) % 15) - 7) * 1.7 };
    const go = (a, b, c0) => (calm ? 0 : track(clock, [[set, a], [set + FLY, 0, 'out'], [come, 0], [met, b, 'both'], [leave, b], [land, c0, 'both']]));
    return {
      x: go(from.x - at.x, hub.x - at.x + off.x, to.x - at.x),
      y: go(from.y - at.y, hub.y - at.y + off.y, to.y - at.y),
      turn: calm ? '0deg' : track(clock, [[set, 0], [set + FLY / 2, order % 2 ? 7 : -7, 'out'], [set + FLY, 0, 'both'], [come, 0], [met, off.turn, 'both'], [leave, off.turn], [land, off.turn * 2.2, 'in']], 'deg'),
      scale: calm ? 1 : track(clock, [[set, start.h / slot.h], [set + FLY, 1, 'out'], [turn, 1], [turn + 130, 1.08, 'out'], [turn + TURN_MS, 1, 'both'], [verdict, 1], [verdict + 220, best, 'out'], [come, best], [met, pile, 'both'], [leave, pile], [land, target.w / slot.w, 'both']]),
      // A card on a pile looks like the rest of the pile until it leaves; yours takes over from the large one.
      opacity: track(clock, [...(piled && !calm ? [[set - 1, 0], [set, 1]] : fresh || calm ? [[HOLD - 40, 0], [HOLD + 120, 1]] : []), [land - 50, 1], [land, 0]]),
      dim: wins || tied ? null : track(clock, [[verdict, 0], [verdict + 200, 0.62], [come, 0.62], [met, 0.2]]),
      name: track(clock, [[set + FLY * 0.7, 0], [set + FLY, 1], [come, 1], [come + 160, 0]]),
      crown: wins ? track(clock, [[verdict - 40, 0], [verdict + 140, 1], [come, 1], [come + 160, 0]]) : null,
      lead: leads.length ? track(clock, leads.flatMap(([a, b]) => [[a, 0], [a + 90, 1], [b, 1], [b + 90, 0]])) : null,
    };
  }, [clock, times, order, start, slot, middle, target, wins, tied, leads, fresh, piled]);
  const edge = Math.max(3, slot.w * 0.035);
  const size = { width: slot.w, height: slot.h };
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: slot.x, top: slot.y, ...size, zIndex: wins ? 28 : 10 + (last - order), opacity: m.opacity, transform: [{ translateX: m.x }, { translateY: m.y }, { rotate: m.turn }, { scale: m.scale }] }}>
      <Flip up={turned || open} start={open} back={<CardBack {...size} />} front={<MiniCard card={card} attr={attr} hide={!turned} {...size} />} duration={TURN_MS} />
      {m.dim && <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: slot.w * 0.07, backgroundColor: '#07070a', opacity: m.dim }]} />}
      {m.lead && <Animated.View style={[s.lead, { margin: -edge, borderWidth: edge, borderRadius: slot.w * 0.07 + edge, opacity: m.lead }]} />}
      <Animated.View style={[s.tag, { opacity: m.name }]}>
        <View style={s.tagBox}><Fit style={s.tagText} min={0.48}>{label}</Fit></View>
        {m.crown && <Animated.View style={[s.tagBox, s.tagWin, { opacity: m.crown }]}><Fit style={[s.tagText, { color: c.goldInk }]} min={0.48}>{label}</Fit></Animated.View>}
      </Animated.View>
    </Animated.View>
  );
});

const useLook = themed((c, f) => ({
  lead: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderColor: c.gold, shadowColor: c.gold, shadowOpacity: 0.9, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  tag: { position: 'absolute', left: -12, right: -12, top: -21, height: 18, alignItems: 'center' },
  tagBox: { height: 18, maxWidth: '100%', paddingHorizontal: 6, borderRadius: 5, justifyContent: 'center' },
  tagWin: { position: 'absolute', backgroundColor: c.gold },
  tagText: { fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 16, color: c.text, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
}));
