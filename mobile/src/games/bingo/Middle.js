/** The middle of the desk: the number that was called, whose turn it is, and the clock. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { bump, tap, warn } from '../../lib/haptics';
import { waitingFor } from '../../platform/missing/Missing';
import { language, tr } from '../../platform/language';
import { StickyNote, Stroke } from './Paper';
import { fitLabel, fitTitle } from './fit';
import { inWords, listNames } from './labels';
import { CRAYONS, INK, PAPER } from './theme';

const { f, c } = PAPER;

/** Lands like a stamp each time its key changes. */
function Land({ from = 1.35, children, style }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.spring(a, { toValue: 1, speed: 18, bounciness: 10, useNativeDriver: true }).start(); }, [a]);
  return <Animated.View style={[{ opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }, style]}>{children}</Animated.View>;
}

/** The number called last, on a sticky note that gives a little when a new one is stuck on. Nothing has been called yet: a question mark. */
export function CalledNote({ rect, number }) {
  const [hop] = useState(() => new Animated.Value(1));
  const was = useRef(number);
  useEffect(() => {
    if (number === was.current) return;
    was.current = number;
    hop.setValue(1.13);
    Animated.spring(hop, { toValue: 1, speed: 13, bounciness: 13, useNativeDriver: true }).start();
  }, [number, hop]);
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y }} pointerEvents="none" accessible accessibilityLabel={number ? tr('bingo.called.label', { n: number }) : tr('bingo.called.none')}>
      {number ? <Animated.View style={{ transform: [{ scale: hop }] }}><StickyNote size={rect.w}>{number}</StickyNote></Animated.View> : <StickyNote size={rect.w} color="#fff7d1" textStyle={{ color: 'rgba(43,42,90,0.28)' }}>?</StickyNote>}
    </View>
  );
}

/** The time left: a crayon line that gets shorter, and the seconds. The last ten are red, and tick in the hand of whoever has to call. */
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
  const last = left !== null && left <= 10;
  const seen = useRef(left);
  useEffect(() => {
    if (left === seen.current) return;
    seen.current = left;
    if (!last || !left) return;
    beat.setValue(1.3);
    Animated.spring(beat, { toValue: 1, speed: 18, bounciness: 6, useNativeDriver: true }).start();
    if (mine) (left <= 5 ? bump : tap)();
  }, [left, last, mine, beat]);
  const color = last ? c.bad : INK;
  const line = Math.max(30, w - 38);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: line, height: 10, borderRadius: 5, backgroundColor: 'rgba(43,42,90,0.13)' }}><Stroke w={line} h={13} color={last ? CRAYONS[0] : CRAYONS[2]} draw={bar} style={{ top: -1.5 }} /></View>
      <Animated.View style={{ width: 32, transform: [{ scale: beat }] }}><Text accessibilityLabel={left === null ? tr('common.waiting') : tr('common.secondsLeft', { n: left })} style={{ fontFamily: f.display, fontSize: 23, lineHeight: 28, color }}>{left ?? '–'}</Text></Animated.View>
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
    setText(tr(e.why === 'away' ? 'common.missing.out.short' : 'common.event.left', { name: name(e.userId) }));
    const t = setTimeout(() => setText(null), 3000);
    return () => clearTimeout(t);
  }, [match.event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return text;
}

/** What is happening, in a few words: { key, small, big }. Results are only told once they can be seen. */
function news({ table, name, step, late }) {
  const { match, me, local } = table;
  const say = (key, params) => tr(`bingo.say.${key}`, params);
  const who = (id) => ({ name: name(id), you: id === me && !local });
  const { phase } = match;
  if (phase === 'start') {
    if (step < 3) return { key: 'write', big: say(local ? 'writing' : 'sheet'), small: say('sheet.text') };
    if (step < 4) return { key: 'spin', big: say('who'), small: tr(match.first ? 'bingo.rule.starter.first' : 'bingo.rule.starter.random') };
    return { key: 'found', big: say('starts', who(match.starterId)), small: say('round') };
  }
  if (phase === 'called') {
    const { last } = match;
    if (step < 4 || !Object.keys(last.gained).length) {
      const how = last.cause === 'timeout' ? 'timeout' : last.cause === 'away' ? 'away' : 'called';
      return { key: `call${last.n}`, big: inWords(last.number), small: say(how, who(last.callerId)), brief: say(`${how}.short`, { name: name(last.callerId) }) };
    }
    const mine = local ? 0 : last.mine.length;
    const others = Object.keys(last.gained).map(Number).filter((id) => local || id !== me);
    if (mine) return { key: `line${last.n}`, big: mine > 1 ? say('lines', { n: mine }) : say('line'), small: others.length ? say('soDid', { names: listNames(others.map(name)) }) : inWords(last.number), good: true };
    return { key: `line${last.n}`, big: others.length > 1 ? say('newLines') : say('theirLines', { n: last.gained[others[0]] }), small: listNames(others.map(name)) };
  }
  const mine = match.callerId === me;
  const key = `turn${match.turn}`;
  const wait = waitingFor(table.players, match.callerId, name(match.callerId));
  if (wait) return { key: `${key}wait`, big: wait.big, short: name(match.callerId), small: wait.small };
  if (late) return { key: 'late', big: tr('common.late'), small: say('late') };
  if (mine) return { key, big: local ? tr('common.turnOf', { name: name(me) }) : tr('common.yourTurn'), short: local ? name(me) : undefined, small: say('tap'), brief: say('tap.short'), good: true };
  // Where there is little room a long name stands alone, and the line under it says what they do.
  const them = name(match.callerId);
  const thinks = table.thinking === match.callerId;
  return { key, big: tr('common.turnOf', { name: them }), short: them, small: thinks ? tr('computer.thinking') : say('picking'), brief: thinks ? tr('computer.thinking') : say('picking.short') };
}

export default function Say({ geo, table, now, name, step, left }) {
  const { match, me } = table;
  const { say, stacked } = geo;
  const event = useEvent(match, name);
  const mine = match.phase === 'choose' && match.callerId === me;
  useEffect(() => { if (mine) warn(); }, [mine, match.turn]);
  const { key, big: full, small: line, short = full, brief = line, good } = news({ table, name, step, late: match.phase === 'choose' && left === 0 });
  const timed = match.phase === 'choose' && match.deadline !== null;
  // The words are on a strip of paper of their own, so they can be read on the wood.
  const room = say.w - 25; // less the strip's own border and margins
  const tall = Math.min(stacked ? 23 : 30, (say.h - (timed ? 48 : 24)) * 0.8);
  const big = fitTitle(full, room, tall, 1) < 15 ? short : full;
  const two = big.includes(' ') && fitTitle(big, room, tall, 1) < (language() === 'en' ? 10 : 12.5); // long words: rather two lines than tiny letters
  const small = fitLabel(line, room, 13, 1) < 12 ? brief : line;
  const longest = big.split(' ').reduce((a, w) => (w.length > a.length ? w : a), ''); // a name has to fit in one line
  const size = two ? Math.min(fitTitle(big, room * 1.7, Math.min(tall, 16), 9.5), fitTitle(longest, room, 16, 8)) : fitTitle(big, room, tall, 9.5);
  return (
    <View style={{ position: 'absolute', left: say.x, top: say.y, width: say.w, height: say.h, justifyContent: stacked ? 'flex-start' : 'center', zIndex: 20 }} pointerEvents="none">
      <Land key={key} from={1.08}>
        <View style={[s.strip, good && { backgroundColor: '#fff0a6' }]} accessibilityLiveRegion="polite">
          <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.22, color: INK, textAlign: 'center' }} numberOfLines={two ? 2 : 1}>{big}</Text>
          <Text style={[s.small, { fontSize: Math.min(...small.split('\n').map((part) => fitLabel(part, room, 13, 10.5))) }]} numberOfLines={timed ? 1 : 2}>{small}</Text>
          {timed && <Countdown match={match} mine={mine} left={left} now={now} w={Math.min(room, 210)} />}
        </View>
      </Land>
      {!!event && <View style={s.event}><Text style={s.eventText} accessibilityLiveRegion="polite">{event}</Text></View>}
    </View>
  );
}

const s = StyleSheet.create({
  strip: { alignItems: 'center', gap: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, borderTopRightRadius: 4, borderBottomLeftRadius: 5, borderWidth: 1.8, borderColor: INK, backgroundColor: '#fffdf6', boxShadow: '2px 4px 6px rgba(60,35,10,0.3)' },
  small: { fontFamily: f.uiBold, lineHeight: 16, color: c.muted, textAlign: 'center' },
  event: { position: 'absolute', left: -20, right: -20, top: -14, alignItems: 'center' },
  eventText: { overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 7, backgroundColor: INK, fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 17, color: '#ffffff' },
});
