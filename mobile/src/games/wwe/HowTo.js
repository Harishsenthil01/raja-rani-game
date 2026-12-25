import { useEffect, useState } from 'react';
import { Animated, useWindowDimensions, View } from 'react-native';
import Text from '../../lib/Text';
import { Row, T } from '../../kit';
import { reducedMotion } from '../../lib/motion';
import { CardBack, Flip, MiniCard, SplitCard } from './Card';
import { howSteps } from '../../platform/howTo';
import Information from './Information';
import { statName } from './labels';
import { BUILT_IN } from './local/superstars';
import { themed } from './skin';

const SAMPLE = {
  attributes: BUILT_IN.attributes,
  cards: ['Rey Mysterio', 'The Undertaker', 'John Cena'].map((name) => BUILT_IN.cards.find((card) => card.name === name)),
  show: ['chest', 'biceps', 'rank'], // what it plays by itself until you tap
};
const YOU = 1;

const winnerOf = (cards, { key, better }) => {
  const values = cards.map((card) => card.stats[key] ?? (better === 'low' ? Infinity : -Infinity));
  return values.indexOf(better === 'low' ? Math.min(...values) : Math.max(...values));
};

/** One round to try out: tap a stat and see who takes the cards. It plays by itself until you do. */
function TryIt({ width }) {
  const { sample = SAMPLE, s, tr } = useLook();
  const { attributes: STATS, cards: CARDS, show: SHOW } = sample;
  const owner = (i) => (i === YOU ? tr('common.you') : tr('wwe.try.player', { n: i ? 3 : 2 }));
  const [stat, setStat] = useState(null);
  const [told, setTold] = useState(null); // the stat whose winner is known: a moment after the cards turn
  const [tapped, setTapped] = useState(false);
  useEffect(() => {
    if (tapped || reducedMotion()) return undefined;
    const t = setTimeout(() => setStat(SHOW[(SHOW.indexOf(stat) + 1) % SHOW.length]), stat ? 4400 : 2600);
    return () => clearTimeout(t);
  }, [stat, tapped, SHOW]);
  useEffect(() => {
    if (!stat) return undefined;
    const t = setTimeout(() => setTold(stat), 1050);
    return () => clearTimeout(t);
  }, [stat]);
  const attr = STATS.find((a) => a.key === stat);
  const best = stat && told === stat ? winnerOf(CARDS, attr) : null;
  return (
    <View style={s.example}>
      <T v="bold">{tr('wwe.try.tap')}</T>
      <SplitCard card={CARDS[YOU]} attributes={STATS} width={width} height={width / 2.05} onPick={(key) => { setTapped(true); setStat(key); }} picked={stat} again />
      <T v="muted" style={{ marginTop: 5 }}>{attr ? tr('wwe.try.wins', { stat: statName(attr), best: tr(attr.better === 'low' ? 'wwe.low' : 'wwe.high') }) : tr('wwe.try.then')}</T>
      <Row gap={14} style={{ alignItems: 'flex-end' }}>
        {CARDS.map((card, i) => <Play key={`${card.name}${stat}`} card={card} attr={attr} owner={owner(i)} order={i} won={best === i} lost={best !== null && best !== i} width={Math.min(86, width / 4)} />)}
      </Row>
      <View style={[s.verdict, best === null && { opacity: 0 }]}><Text style={s.verdictText}>{tr('wwe.try.takes', { you: best === YOU, name: owner(best ?? 0) })}</Text></View>
    </View>
  );
}

/** One of the compared cards. It turns over; the best one steps forward. */
function Play({ card, attr, owner, order, won, lost, width }) {
  const { c, s } = useLook();
  const [up] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (won) Animated.spring(up, { toValue: 1, speed: 13, bounciness: 15, useNativeDriver: true }).start();
  }, [won, up]);
  return (
    <Animated.View style={{ alignItems: 'center', gap: 4, opacity: lost ? 0.45 : 1, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }, { scale: up.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }}>
      <Text style={[s.owner, won && { color: c.gold }]}>{owner}</Text>
      <Flip up={Boolean(attr)} delay={order * 130} back={<CardBack width={width} />} front={<MiniCard card={card} attr={attr} width={width} tone={won ? 'win' : undefined} />} />
    </Animated.View>
  );
}

/** How a match works: one round to try out, every rule in order, and what there is to know about the photos. `local`: played on one phone. */
export default function HowTo({ local, solo, onCredits }) {
  const { s, tr } = useLook();
  const { width } = useWindowDimensions();
  const w = Math.min(width - 84, 380);
  return (
    <View style={{ gap: 14 }}>
      <TryIt width={w} />
      <View style={{ gap: 13 }}>
        {howSteps('wwe', 7, solo ? 'solo' : local ? 'local' : 'online', tr).map(([title, text], i) => (
          <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
            <Text style={s.no}>{i + 1}</Text>
            <View style={{ flex: 1 }}><T v="bold">{title}</T><T v="muted">{text}</T></View>
          </View>
        ))}
      </View>
      <T v="small">{tr(local || solo ? 'wwe.how.change.here' : 'wwe.how.change')}</T>
      <Information onCredits={onCredits} />
    </View>
  );
}

const useLook = themed((c, f) => ({
  example: { gap: 9, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 10, borderRadius: 11, backgroundColor: c.well, borderWidth: 1, borderColor: c.line },
  owner: { fontFamily: f.uiBold, fontSize: 12.5, lineHeight: 17, color: c.muted },
  verdict: { marginTop: 4, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 7, backgroundColor: c.gold },
  verdictText: { fontFamily: f.display, fontSize: 17, lineHeight: 21, color: c.goldInk, textTransform: 'uppercase' },
  no: { width: 24, fontFamily: f.display, fontSize: 27, lineHeight: 28, color: c.accent },
}));
