/** The end of a round: who won it, who lost it, the penalty card, and what everybody has collected so far. */
import { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { ArrowRight, Trophy } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn } from '../../kit';
import Fit from '../../lib/Fit';
import { success, warn } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import { useToast } from '../../state/toast';
import { Inlay } from './Deco';
import { placeIn, nameWidth } from './Penalties';
import { MiniCards, PlayingCard } from './PlayingCard';
import { fitLabel, fitTitle } from './fit';
import { tr } from '../../platform/language';
import { cardName } from './labels';
import { TITLE } from './layout';
import { penaltyCards, penaltyFor } from './local/penalty';
import { seatHelpers, useAce } from './state';
import { CLUB } from './theme';

const { c, f } = CLUB;

export default function RoundResult({ table, W, H, left }) {
  const { send } = useAce();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { match, me, local } = table;
  const helpers = seatHelpers(table);
  const { name, realName, isHost } = helpers;
  const entry = match.log.at(-1);
  const card = penaltyFor(entry.round);
  const [a] = useState(() => new Animated.Value(reducedMotion() ? 1 : 0));
  useEffect(() => {
    if (!local && entry.loserId === me) warn();
    else if (local || entry.winnerId === me) success();
    Animated.spring(a, { toValue: 1, speed: 11, bounciness: 7, useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const next = async () => {
    setBusy(true);
    try {
      await send('ace:next', { turn: match.turn });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const wide = W > H * 1.15;
  const width = Math.min(W - 16, wide ? 860 : 560);
  const people = match.seats
    .map((id) => ({ id, ...placeIn(entry, id), cards: penaltyCards(match.penalties[id]) }))
    .filter((p) => p.at !== 98 || p.cards.length || helpers.outBy(p.id) === null)
    .sort((x, y) => x.at - y.at);
  // Below the title bar, whose buttons still work, and no higher than it has to be.
  const height = Math.min(H - TITLE - 10, wide ? Math.max(282, 152 + people.length * 42) : 860);
  const side = wide ? Math.min(168, height * 0.42) : 0;
  const inner = width - 31 - (side ? side + 18 : 0);
  const room = height - (wide ? 112 : 250);
  const two = wide && people.length * 42 > room && inner > 460; // two columns when many are at the table
  const each = two ? (inner - 14) / 2 : inner;
  const column = nameWidth(each, Math.max(...people.map((p) => p.cards.length)), { rest: 100, w: 20, least: each * 0.36, none: 4 });
  const last = Boolean(entry.ends);
  const who = (id, extra) => ({ name: name(id), you: id === me && !local, ...extra });
  const title = tr('ace.say.loses', who(entry.loserId, { round: entry.round }));
  const more = entry.out ? tr('ace.result.out', who(entry.loserId)) : entry.ends === 'rounds' ? tr('ace.result.last') : entry.ends === 'limit' ? tr('ace.result.limit') : entry.winnerId !== null ? tr('ace.result.first', who(entry.winnerId)) : null;
  const cardW = wide ? Math.min(side - 34, (height - 96) / 1.5) : 74;

  const penalty = (
    <View style={{ alignItems: 'center', gap: 7 }}>
      <Animated.View style={{ transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '-5deg'] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}><PlayingCard card={card} w={cardW} /></Animated.View>
      {wide && <Text style={s.cardName} numberOfLines={2}>{cardName(card)}</Text>}
    </View>
  );
  return (
    <View style={[s.cover, { paddingTop: TITLE }]} accessibilityViewIsModal>
      <View style={s.shade} pointerEvents="none" />
      <Animated.View style={[s.board, { width, height: wide ? height : undefined, maxHeight: height, opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
        <Inlay inset={5} back="#08261c" />
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 18 : 10, flexShrink: 1, flexGrow: 1 }}>
          {wide && <View style={{ width: side, alignItems: 'center', justifyContent: 'center' }}>{penalty}</View>}
          <View style={{ flex: wide ? 1 : undefined, flexShrink: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              {!wide && penalty}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: f.display, fontSize: fitTitle(title, inner - (wide ? 0 : 100), wide ? 27 : 25, 15), lineHeight: 34, color: '#fffaf0' }} numberOfLines={1} accessibilityRole="header">{title}</Text>
                {!!more && <Text style={{ fontFamily: f.uiBold, fontSize: fitLabel(more, inner - (wide ? 0 : 100), 14.5, 11), lineHeight: 19, color: c.gold }} numberOfLines={1}>{more}</Text>}
                {!wide && <Text style={{ fontFamily: f.uiSemi, fontSize: 13.5, lineHeight: 18, color: c.muted }}>{tr('ace.result.card', { card: cardName(card) })}</Text>}
              </View>
            </View>
            <ScrollView style={{ flexShrink: 1, flexGrow: wide ? 1 : 0 }} contentContainerStyle={two ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 } : undefined} showsVerticalScrollIndicator={false}>
              {people.map((p) => (
                <View key={p.id} style={[s.row, { width: each }, p.lost && s.loser, p.first && s.winner]} accessible accessibilityLabel={`${name(p.id)}: ${p.note}. ${tr('ace.penalties', { n: p.cards.length })}`}>
                  <Avatar name={realName(p.id)} size={27} />
                  <View style={{ width: column, minWidth: 0 }}>
                    <Fit style={{ fontFamily: f.uiBold, fontSize: 15, lineHeight: 18, color: c.text }}>{name(p.id)}</Fit>
                    <Text style={[s.note, p.lost && { color: '#ffb0b5' }, p.first && { color: c.good }]} numberOfLines={1}>{p.note}</Text>
                  </View>
                  <View style={{ flex: 1 }}><MiniCards cards={p.cards} w={20} room={each - column - 100} fresh={p.lost ? card : undefined} /></View>
                  {p.first && <Trophy size={16} color={c.good} strokeWidth={2.4} />}
                  <Text style={[s.total, !p.cards.length && { color: c.faint }]}>{p.cards.length}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={s.foot}>
              <Text style={s.wait} numberOfLines={1}>{tr(last ? 'ace.result.winnerIn' : 'ace.result.nextIn', { n: left ?? 0 })}</Text>
              {isHost && <Btn title={tr(last ? 'ace.result.see' : 'common.nextRound')} icon={ArrowRight} loading={busy} onPress={next} size="sm" style={{ minWidth: 176, marginBottom: 4 }} />}
            </View>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFillObject, zIndex: 60, alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', left: -90, right: -90, top: -60, bottom: -60, backgroundColor: 'rgba(1,10,7,0.62)' }, // also over the strips beside the camera and the navigation bar
  board: { padding: 14, borderRadius: 12, borderWidth: 1.4, borderColor: c.line2, backgroundColor: '#08261c', boxShadow: '0px 14px 34px rgba(0,0,0,0.6)' },
  cardName: { fontFamily: f.display, fontSize: 16, lineHeight: 20, color: '#fffaf0', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 40, paddingHorizontal: 8, borderRadius: 7, borderWidth: 1, borderColor: 'transparent' },
  loser: { backgroundColor: 'rgba(120,18,33,0.5)', borderColor: 'rgba(255,107,116,0.55)' },
  winner: { backgroundColor: 'rgba(40,110,78,0.35)' },
  note: { fontFamily: f.uiSemi, fontSize: 11.5, lineHeight: 14, color: c.muted },
  total: { minWidth: 20, textAlign: 'right', fontFamily: f.display, fontSize: 19, lineHeight: 25, color: c.text },
  foot: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 3 },
  wait: { flexShrink: 1, fontFamily: f.uiBold, fontSize: 14, lineHeight: 18, color: c.muted },
});
