/** The announcer, in the middle of the table: whose turn it is, the clock, what was called and who won. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Fit from '../../lib/Fit';
import Text from '../../lib/Text';
import { bump, tap, warn } from '../../lib/haptics';
import { waitingFor } from '../../platform/missing/Missing';
import { statText } from './format';
import { statName } from './labels';
import { Slab } from './Arena';
import { CardBack, fit } from './Card';
import { themed } from './skin';

/** Lands like a stamp each time its key changes, starting `from` times its size. */
function Slam({ from = 1.5, children, style }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.spring(a, { toValue: 1, speed: 20, bounciness: 9, useNativeDriver: true }).start(); }, [a]);
  return <Animated.View style={[{ opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }, style]}>{children}</Animated.View>;
}

/** The time left as a number and a bar. The last ten seconds turn red, and tick in the hand of whoever has to choose. */
function Countdown({ match, mine, left, now, slim }) {
  const { c, f, s, tr } = useLook();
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
    beat.setValue(1.28);
    Animated.spring(beat, { toValue: 1, speed: 18, bounciness: 6, useNativeDriver: true }).start();
    if (mine) (left <= 5 ? bump : tap)();
  }, [left, last, mine, beat]);
  return (
    <>
      <Animated.View style={{ minWidth: slim ? 30 : 46, alignItems: 'flex-end', transform: [{ scale: beat }] }} accessibilityLabel={left === null ? tr('common.waiting') : tr('common.secondsLeft', { n: left })}>
        <Text style={{ fontFamily: f.display, fontSize: slim ? 23 : 36, lineHeight: slim ? 27 : 40, color: !last ? c.text : mine ? '#ffe27a' : c.bad, paddingRight: 3 }}>{left ?? '–'}</Text>
      </Animated.View>
      <View style={s.track}><Animated.View style={[s.bar, { backgroundColor: mine ? '#ffffff' : last ? c.bad : c.gold, transform: [{ scaleX: bar }] }]} /></View>
    </>
  );
}

/** What just happened, for a moment: someone ran out of time, left, or lost a card. */
function useEvent(match, name) {
  const { tr } = useLook();
  const [text, setText] = useState(null);
  const seen = useRef(match.event?.id ?? 0);
  useEffect(() => {
    const e = match.event;
    if (!e || e.id <= seen.current) return undefined;
    seen.current = e.id;
    const cards = e.cards ? tr('common.cards', { n: e.cards }) : '';
    setText(e.kind === 'left' && e.why === 'away' && !e.cards ? tr('common.missing.out', { name: name(e.userId) }) : tr(`wwe.event.${e.kind === 'left' && e.cards ? 'leftCards' : e.kind}`, { name: name(e.userId), you: name(e.userId) === tr('common.you'), cards }, null));
    const t = setTimeout(() => setText(null), 3000);
    return () => clearTimeout(t);
  }, [match.event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return text;
}

/** Cards waiting for the next winner. */
export function Pot({ n, rect }) {
  const { s, tr } = useLook();
  return (
    <View style={[s.pot, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }]} accessibilityLabel={tr('wwe.pot.label', { cards: tr('common.cards', { n }) })}>
      <CardBack flat width={16} style={{ transform: [{ rotate: '-9deg' }] }} />
      <View>
        <Text style={s.potN}>{n}</Text>
        <Text style={s.potL}>{tr('wwe.pot')}</Text>
      </View>
    </View>
  );
}

/** One announcement: a small line (two where there is little room) and a large one on a slanted block. */
function Call({ room, lines, small, big, color, ink, size = 27 }) {
  const { s } = useLook();
  return (
    <View style={{ alignItems: 'center', gap: 2 }} accessibilityLiveRegion="polite">
      {!!small && <Text style={[s.small, { maxWidth: room }]} numberOfLines={lines}>{small}</Text>}
      <Slab size={Math.max(14, fit(big, room - 46, size))} color={color} ink={ink} style={{ maxWidth: room }}>{big}</Slab>
    </View>
  );
}

/**
 * deal     0 shuffling, 1 dealing, 2 looking for who starts, 3 found
 * verdict  the comparison on screen has been decided
 * left     seconds left to choose
 */
export default function Banner({ geo, table, now, name, deal, verdict, pot, left }) {
  const { c, s, tr } = useLook();
  const { match, me, local } = table;
  const { banner: rect, slim } = geo;
  const mine = match.callerId === me;
  const you = (id) => id === me && !local; // round one phone it says who, not "you"
  const event = useEvent(match, name);
  const yourTurn = match.phase === 'choose' && mine;
  useEffect(() => { if (yourTurn) warn(); }, [yourTurn, match.turn]);

  const aside = pot > 0 && geo.potInside ? 90 : 0;
  const room = rect.w - (match.phase === 'choose' ? 0 : aside);
  const size = Math.min(33, rect.h * 0.54);
  const lines = slim ? 2 : 1;
  const say = (key, params) => tr(`wwe.say.${key}`, params);
  const them = (id, more) => ({ name: name(id), you: you(id), ...more });
  const cards = (n) => tr('common.cards', { n });
  let body;
  let key;
  if (match.phase === 'deal') {
    key = `deal${deal}`;
    body = deal < 2 ? <Call room={room} lines={lines} small={say('for', { cards: cards(match.total), players: tr('common.players', { n: match.seats.length }) })} big={say(deal ? 'dealing' : 'shuffling')} color={c.panel2} size={size} />
      : deal < 3 ? <Call room={room} lines={lines} small={say('picking')} big={say('who')} color={c.panel2} size={size} />
        : <Call room={room} lines={lines} small={say('picked', { you: you(match.callerId) })} big={say('starts', them(match.callerId))} color={c.gold} ink={c.goldInk} size={size} />;
  } else if (match.phase === 'reveal') {
    const sd = match.showdown;
    const attr = match.attributes.find((a) => a.key === sd.stat);
    const stat = statName(attr);
    if (!verdict) {
      key = `call${sd.n}`;
      const small = say({ timeout: 'timeout', away: 'away', tie: 'tieAgain' }[sd.cause] ?? 'plays', them(sd.callerId));
      body = <Call room={room} lines={lines} small={small} big={say('stat', { stat, best: tr(attr.better === 'low' ? 'wwe.low' : 'wwe.high') })} size={size} />;
    } else if (sd.winnerId === null) {
      key = `tie${sd.n}`;
      body = <Call room={room} lines={lines} small={table.config.tieRule === 'tied' ? say('tie.tied') : say('tie.pot', { cards: cards(match.pot) })} big={say('tie', { stat })} color="#f6f6f9" ink="#16151b" size={size} />;
    } else {
      key = `win${sd.n}`;
      const won = you(sd.winnerId);
      const gold = won || local;
      const play = sd.plays.find((p) => p.userId === sd.winnerId);
      const decider = sd.decider && match.attributes.find((a) => a.key === sd.decider);
      const how = sd.by === 'last' ? say('by.last')
        : sd.by === 'countback' ? (decider ? say('by.stat', { stat: statName(decider) }) : say('by.caller'))
          : play ? say('by.best', { stat, value: statText(attr, play.value), best: tr(attr.better === 'low' ? 'wwe.low' : 'wwe.high') }) : null;
      // How many cards it was also floats off the winner's pile as "+5".
      body = <Call room={room} lines={lines} small={how} big={slim ? say('wins', them(sd.winnerId)) : say('winsCards', them(sd.winnerId, { cards: cards(sd.collected) }))} color={gold ? c.gold : c.accent} ink={gold ? c.goldInk : '#fff'} size={size} />;
    }
  } else {
    key = `turn${match.turn}`;
    const late = left === 0;
    const caller = name(match.callerId);
    const thinks = table.thinking === match.callerId;
    const wait = waitingFor(table.players, match.callerId, caller);
    const who = wait ? (slim ? caller : wait.big) : mine ? (late ? tr('common.late') : local ? say('turnLocal', { name: caller }) : tr('common.yourTurn').replace('!', '')) : slim ? caller : thinks ? tr('computer.thinking.who', { name: caller }) : say('choosing', { name: caller });
    const hint = wait ? wait.small : late ? (slim ? tr('wwe.rule.timeoutRule.random') : say('late'))
      : slim ? (mine ? say('tap') : match.tieBreak ? say('tieBreak') : thinks ? tr('computer.thinking') : say('choosing.short'))
        : match.tieBreak ? say('tieFor', { cards: cards(match.pot), you: mine }) : mine ? say('tapWant') : say('wait');
    const whoSize = Math.max(slim ? 9 : 14, fit(who, room - (slim ? 62 : 96) - aside, Math.min(mine ? 29 : 24, rect.h * 0.47)));
    body = (
      <View style={[s.turn, slim && { gap: 6, paddingLeft: 10, paddingRight: 8 }, { height: rect.h - 2 }, mine ? s.mine : s.theirs]}>
        <View style={{ flex: 1, minWidth: 0, marginRight: aside, paddingBottom: 4 }}>
          <Text style={[s.who, { fontSize: whoSize, lineHeight: whoSize * 1.12 }]} numberOfLines={1}>{who}</Text>
          {event && !slim ? <View style={s.news}><Fit style={s.newsText} min={0.7}>{event}</Fit></View> : <Fit style={s.hint} min={slim ? 0.55 : 0.8}>{hint}</Fit>}
        </View>
        {match.deadline !== null && <Countdown match={match} mine={mine} left={left} now={now} slim={slim} />}
      </View>
    );
  }
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, justifyContent: 'center', zIndex: 30 }} pointerEvents="none">
      <Slam key={key} from={match.phase === 'choose' ? 1.1 : 1.5} style={match.phase !== 'choose' && aside ? { marginRight: aside } : null}>{body}</Slam>
      {!!event && (slim || match.phase !== 'choose') && <View style={s.event}><Text style={s.eventText} numberOfLines={2} accessibilityLiveRegion="polite">{event}</Text></View>}
    </View>
  );
}

const useLook = themed((c, f) => ({
  turn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 13, borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  mine: { backgroundColor: c.accent, borderColor: c.rim },
  theirs: { backgroundColor: 'rgba(17,16,21,0.94)', borderColor: c.line2 },
  who: { fontFamily: f.display, color: '#fff', textTransform: 'uppercase', letterSpacing: 0.4, paddingRight: 3 },
  hint: { fontFamily: f.uiSemi, fontSize: 12.5, lineHeight: 15, color: 'rgba(255,255,255,0.9)' },
  news: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 5, paddingHorizontal: 7, backgroundColor: c.gold },
  newsText: { fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 16, color: c.goldInk },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.35)' },
  bar: { height: 4, width: '100%', transformOrigin: 'left' },
  small: { fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 16, color: c.text, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 5 },
  pot: { position: 'absolute', zIndex: 31, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 8, backgroundColor: 'rgba(8,8,11,0.9)', borderWidth: 1, borderColor: 'rgba(247,201,72,0.6)' },
  potN: { fontFamily: f.num, fontSize: 19, lineHeight: 20, color: c.gold },
  potL: { fontFamily: f.uiSemi, fontSize: 9.5, lineHeight: 11, color: '#fff' },
  event: { position: 'absolute', left: 0, right: 0, bottom: -12, alignItems: 'center' },
  eventText: { fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 17, color: '#16151b', backgroundColor: c.gold, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 3, textAlign: 'center' },
}));
