/** The middle of the table: what is happening, whose turn it is, the clock, the penalty card and the cards that are out. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { bump, tap, warn } from '../../lib/haptics';
import { PlayingCard } from './PlayingCard';
import Suit from './Suit';
import { fitLabel, fitTitle } from './fit';
import { waitingFor } from '../../platform/missing/Missing';
import { tr } from '../../platform/language';
import { manyOf, oneOf, upper } from './labels';
import { BRIGHT, CLUB } from './theme';

const { c, f } = CLUB;

/** The time left: a brass line that gets shorter, and the seconds. The last five are red, and tick in the hand of whoever has to play. */
function Countdown({ match, mine, left, now, w }) {
  const [bar] = useState(() => new Animated.Value(1));
  const [beat] = useState(() => new Animated.Value(1));
  const { opened, deadline } = match;
  useEffect(() => {
    if (!deadline || !opened) return undefined;
    const rest = Math.max(0, deadline - now());
    bar.setValue(Math.min(1, rest / (deadline - opened)));
    const run = Animated.timing(bar, { toValue: 0, duration: rest, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [bar, opened, deadline, now]);
  const last = left !== null && left <= 5;
  const seen = useRef(left);
  useEffect(() => {
    if (left === seen.current) return;
    seen.current = left;
    if (!last || !left) return;
    beat.setValue(1.3);
    Animated.spring(beat, { toValue: 1, speed: 18, bounciness: 6, useNativeDriver: true }).start();
    if (mine) (left <= 3 ? bump : tap)();
  }, [left, last, mine, beat]);
  const line = Math.max(40, w - 34);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <View style={{ width: line, height: 4, borderRadius: 2, backgroundColor: 'rgba(249,242,223,0.18)', overflow: 'hidden' }}>
        <Animated.View style={{ width: line, height: 4, borderRadius: 2, backgroundColor: last ? '#ff6b74' : BRIGHT, transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-line, 0] }) }] }} />
      </View>
      <Animated.View style={{ width: 27, transform: [{ scale: beat }] }}><Text accessibilityLabel={left === null ? tr('common.waiting') : tr('common.secondsLeft', { n: left })} style={{ fontFamily: f.display, fontSize: 17, lineHeight: 21, color: last ? '#ff9ca2' : c.text }} allowFontScaling={false}>{left ?? '–'}</Text></Animated.View>
    </View>
  );
}

/** Someone left: said for a moment. */
function useEvent(match, name) {
  const [text, setText] = useState(null);
  const seen = useRef(match.event?.id ?? 0);
  useEffect(() => {
    const e = match.event;
    if (!e || e.id <= seen.current) return undefined;
    seen.current = e.id;
    setText(tr(e.why === 'away' ? 'common.missing.out' : 'common.event.left', { name: name(e.userId) }));
    const t = setTimeout(() => setText(null), 3000);
    return () => clearTimeout(t);
  }, [match.event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return text;
}

/** What is happening, in a few words: { key, big, small, suit }. Results are only told once they can be seen. */
function news({ table, name, step, lead, late }) {
  const { match, me, local } = table;
  const { phase, round, turnId } = match;
  const say = (key, params) => tr(`ace.say.${key}`, params);
  const who = (id, more) => ({ name: name(id), you: id === me && !local, ...more });
  const many = lead && upper(manyOf(lead));
  const one = lead && oneOf(lead);
  if (phase === 'deal') {
    if (step < 1) return { key: 'round', big: tr('common.round', { n: round }), small: say('dealing') };
    if (step < 4) return { key: 'dealing', big: say('dealing'), small: say('dealing.text') };
    return { key: 'ask', big: say('who'), small: say('who.text'), suit: 'S' };
  }
  if (phase === 'sweep') {
    const { kind, cutId, highId, cards } = match.last;
    const key = `sweep${match.turn}`;
    if (step < 1) return { key: `turn${match.turn}`, big: say('played', who(turnId)), small: say('led', { suit: many }), suit: lead };
    if (kind === 'cut') {
      if (step < 2) return { key, big: say('cuts', who(cutId)), small: say('noneLeft', { suit: manyOf(lead) }), suit: lead, hot: true };
      const you = highId === me && !local;
      return { key: `${key}b`, big: say('takes', who(highId, { cards: tr('ace.cards', { n: cards }) })), small: say('highest', { you, suit: one }), suit: lead, hot: you };
    }
    if (kind === 'first') return { key, big: say('first'), small: say('leadsNext', who(highId)), suit: lead };
    return { key, big: say('all', { suit: manyOf(lead) }), small: say('had', who(highId)), suit: lead };
  }
  if (phase === 'result') {
    const { loserId, left } = match.log.at(-1);
    return { key: `lost${round}`, big: say('loses', who(loserId, { round })), small: left.length ? say('leftWith', { cards: tr('ace.cards', { n: left.length }) }) : say('end'), hot: true };
  }
  // The Ace of Spades has just been put on the table for whoever had it.
  const led = match.lap === 1 && match.table.length === 1 && match.table[0].card === 'AS' ? say('hadAce', who(match.leaderId)) : lead && say('led', { suit: many });
  // On one phone nothing is said about the next player's cards before they have it in their hands.
  const mine = turnId === me && !table.waiting;
  const key = `turn${match.turn}`;
  const wait = waitingFor(table.players, turnId, name(turnId));
  if (wait) return { key: `${key}wait`, big: wait.big, short: name(turnId), small: wait.small, suit: lead };
  if (late) return { key: 'late', big: tr('common.late'), small: say('late') };
  if (!mine) {
    const them = name(turnId);
    const turn = tr('common.turnOf', { name: them });
    const small = table.thinking === turnId ? tr('computer.thinking') : led ?? say('leads.text');
    return { key: `${key}${local ? 'w' : ''}`, big: lead ? turn : say('leads', { name: them }), short: them, small, suit: lead };
  }
  /** On one phone it says whose turn it is: "Asha: play a spade". */
  const order = (what, params) => say(local ? `${what}.local` : what, { name: name(me), ...params });
  const has = lead && match.hand?.some((card) => card.endsWith(lead));
  if (!lead) {
    // After a cut the cards just taken wait one turn (see playable() in local/deck.js).
    const { pile = [], hand } = match;
    const any = !pile.length ? 'any' : hand?.some((card) => !pile.includes(card)) ? 'rest' : 'rest.only';
    return { key, big: local ? say('leads', { name: name(me) }) : say('youLead'), short: local ? name(me) : undefined, small: say(any), good: true };
  }
  if (has) return { key, big: order('play', { suit: one }), short: say('play', { suit: one }), small: led, suit: lead, good: true };
  const none = say('no', { suit: manyOf(lead) });
  if (match.lap === 1) return { key, big: order('any'), short: say('any'), small: none, suit: lead, good: true };
  return { key, big: order('cut'), short: say('cut.short'), small: none, suit: lead, good: true };
}

/** Slides in when the words change. */
function Slide({ children }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [a]);
  return <Animated.View style={{ alignItems: 'center', opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] }}>{children}</Animated.View>;
}

export default function Say({ rect, table, now, name, step, left, lead }) {
  const { match, me } = table;
  const event = useEvent(match, name);
  const mine = match.phase === 'play' && match.turnId === me && !table.waiting;
  useEffect(() => { if (mine) warn(); }, [mine, match.turn]);
  const { key, big: full, short = full, small, suit, good, hot } = news({ table, name, step, lead, late: match.phase === 'play' && left === 0 });
  const timed = match.phase === 'play' && match.deadline !== null;
  const room = rect.w - (suit ? 66 : 24);
  const tall = Math.min(31, rect.h * (timed ? 0.46 : 0.52));
  const big = fitTitle(full, room, tall, 1) < 15 ? short : full;
  const size = fitTitle(big, room, tall, 12);
  const foot = Math.min(14, Math.max(11, rect.h * 0.24));
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, alignItems: 'center', justifyContent: 'center', zIndex: 20 }} pointerEvents="none">
      <Slide key={key}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessibilityLiveRegion="polite">
          {suit && <Suit suit={suit} size={size * 0.92} edge="#fdfaf1" />}
          <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.22, color: hot ? '#ffb0b5' : good ? BRIGHT : '#fffaf0', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 3 }} numberOfLines={1}>{big}</Text>
          {suit && <Suit suit={suit} size={size * 0.92} edge="#fdfaf1" />}
        </View>
        {!timed && <Text style={[s.small, { fontSize: fitLabel(small, rect.w, foot, 10.5), lineHeight: foot * 1.3 }]} numberOfLines={1}>{small}</Text>}
      </Slide>
      {timed && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[s.small, { fontSize: fitLabel(small, rect.w * 0.45, foot, 10.5), lineHeight: foot * 1.3 }]} numberOfLines={1}>{small}</Text>
          <Countdown match={match} mine={mine} left={left} now={now} w={Math.min(rect.w * 0.42, 170)} />
        </View>
      )}
      {!!event && <View style={s.event}><Text style={s.eventText} accessibilityLiveRegion="polite">{event}</Text></View>}
    </View>
  );
}

/** The cards that are out of this round: a small pile, face down. */
export function Waste({ rect, count }) {
  return (
    <View style={{ position: 'absolute', left: rect.x - 12, top: rect.y - 17, width: rect.w + 24, alignItems: 'center' }} pointerEvents="none" accessible accessibilityLabel={tr('ace.waste.label', { n: count })}>
      <Text style={s.tag} numberOfLines={1} allowFontScaling={false}>{tr('ace.waste')}</Text>
      <View style={{ width: rect.w, height: rect.h }}>
        {count ? [0, 1, 2].slice(0, Math.min(3, Math.ceil(count / 4))).map((i) => <View key={i} style={{ position: 'absolute', transform: [{ translateX: (i - 1) * 1.8 }, { translateY: -i * 1.6 }, { rotate: `${[-5, 3, -1][i]}deg` }] }}><PlayingCard w={rect.w} /></View>) : <View style={[s.empty, { width: rect.w, height: rect.h }]} />}
      </View>
      {count > 0 && <Text style={s.number} allowFontScaling={false}>{count}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  small: { fontFamily: f.uiBold, color: '#d8e2d4', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  event: { position: 'absolute', left: -30, right: -30, bottom: -20, alignItems: 'center' },
  eventText: { overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 3, borderRadius: 6, backgroundColor: '#04170f', borderWidth: 1, borderColor: c.line2, fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 17, color: c.text },
  tag: { height: 17, fontFamily: f.uiBold, fontSize: 11.5, lineHeight: 15, color: BRIGHT },
  number: { position: 'absolute', bottom: -9, minWidth: 24, height: 20, paddingHorizontal: 5, overflow: 'hidden', borderRadius: 6, backgroundColor: '#04170f', borderWidth: 1, borderColor: c.line2, fontFamily: f.uiX, fontSize: 12.5, lineHeight: 17, color: c.text, textAlign: 'center' },
  empty: { borderRadius: 6, borderWidth: 1.2, borderStyle: 'dashed', borderColor: 'rgba(233,196,117,0.32)' },
});
