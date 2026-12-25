/** Who has which penalty cards, the fixed order they come in, and the rounds so far. */
import { StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { Avatar, T } from '../../kit';
import Fit from '../../lib/Fit';
import { ordinal } from '../../lib/format';
import { MiniCard, MiniCards, PlayingCard } from './PlayingCard';
import { tr } from '../../platform/language';
import { cardName } from './labels';
import { SEQUENCE, penaltyCards, penaltyFor } from './local/penalty';
import { BRIGHT, CLUB } from './theme';

const { c, f } = CLUB;

/** How wide a name may be in a row with penalty cards `w` wide, of which nobody has more than `most`. `rest`: all else in the row. */
export const nameWidth = (width, most, { rest, w, least, none = 32 }) => Math.max(least, Math.min(210, width - rest - Math.max(none, Math.min(most, 5) * (w + 3))));

/** Every player with the penalty cards they have collected. rows: [{ id, name, cards, note, out, first }] */
export function Collections({ rows, fresh, width }) {
  const small = width < 480;
  const column = nameWidth(width, Math.max(...rows.map((r) => r.cards.length)), { rest: 100, w: 25, least: Math.min(130, width * 0.36), none: small ? 32 : 100 });
  return (
    <View>
      {rows.map(({ id, name, cards, note, first, lost }, i) => (
        <View key={id} style={[s.row, i > 0 && s.under]}>
          <Avatar name={name.real} size={34} />
          <View style={{ width: column, minWidth: 0 }}>
            <T v="bold" fit style={{ fontSize: 15.5 }}>{name.shown}</T>
            <T v="small" numberOfLines={1} style={lost ? { color: c.bad } : first ? { color: c.good } : undefined}>{note}</T>
          </View>
          <View style={{ flex: 1 }}>{cards.length ? <MiniCards cards={cards} w={25} room={width - column - 100} fresh={fresh} /> : <T v="small" style={{ color: c.faint }}>{small ? tr('common.none') : tr('ace.noPenalties')}</T>}</View>
          <Text style={[s.total, !cards.length && { color: c.faint }]} accessibilityLabel={tr('ace.inAll', { n: cards.length })}>{cards.length}</Text>
        </View>
      ))}
    </View>
  );
}

/** All 52 penalty cards in their order, four to a rank. `loser(round)` is the name of whoever got it. */
export function Sequence({ round, rounds, loser, width, playing }) {
  const across = width > 620 ? 13 : width > 430 ? 8 : 4;
  const w = Math.min(40, (width - (across - 1) * 7) / across);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: Math.max(7, (Math.min(width, across * 74) - across * w) / Math.max(1, across - 1)), rowGap: 9 }}>
      {SEQUENCE.slice(0, rounds).map((card, i) => {
        const who = loser(i + 1);
        const now = playing && i + 1 === round;
        return (
          <View key={card} style={{ width: w, alignItems: 'center', gap: 3, opacity: who || now ? 1 : 0.5 }} accessible accessibilityLabel={`${tr('common.round', { n: i + 1 })}: ${[cardName(card), who ?? (now && tr('common.now'))].filter(Boolean).join(', ')}`}>
            <MiniCard card={card} w={w * 0.92} glow={now ? BRIGHT : undefined} />
            <Fit style={{ fontFamily: f.uiBold, fontSize: 10.5, lineHeight: 13, color: now ? BRIGHT : who ? c.text : c.faint, maxWidth: w + 12 }} min={0.75}>{String(who ?? (now ? tr('common.now') : i + 1))}</Fit>
          </View>
        );
      })}
    </View>
  );
}

/** One finished round after the other. log: [{ round, winnerId, loserId, order, left, out }] */
export function Rounds({ log, name }) {
  const who = (id, more) => ({ name: name(id), you: name(id) === tr('common.you'), ...more });
  return log.map((x, i) => (
    <View key={x.round} style={[s.round, i > 0 && s.under]}>
      <PlayingCard card={penaltyFor(x.round)} w={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="bold" numberOfLines={2}>{tr(x.out ? 'ace.row.lostOut' : 'ace.row.lost', who(x.loserId, { round: x.round }))}</T>
        <T v="small">{[x.winnerId !== null && tr('ace.row.won', who(x.winnerId)), x.order?.length > 1 && tr('ace.row.then', { names: x.order.slice(1).map(name).join(', ') })].filter(Boolean).join(', ') || tr('ace.row.nobody')}</T>
        <T v="small" style={{ color: c.faint }} numberOfLines={1}>{x.left?.length ? tr('ace.say.leftWith', { cards: tr('ace.cards', { n: x.left.length }) }) : tr('ace.lostLast')}</T>
      </View>
    </View>
  ));
}

/** The rows for Collections, from a match on the table. */
export function rowsOf(match, { name, realName, outBy }, hide = null) {
  const entry = match.log.at(-1);
  return match.seats.map((id) => ({
    id,
    name: { shown: name(id), real: realName(id) },
    cards: penaltyCards(match.penalties[id].filter((r) => r !== hide)),
    note: outBy(id) === 'left' ? tr('common.leftMatch') : outBy(id) === 'limit' ? tr('ace.watch.out') : tr('common.roundsWon', { n: match.won[id] }),
    entry,
  }));
}

/** How somebody came out of a round. */
export function placeIn(entry, id) {
  if (id === entry.loserId) return { lost: true, note: entry.left.length ? tr('ace.lostWith', { cards: tr('ace.cards', { n: entry.left.length }) }) : tr('ace.lostLast'), at: 99 };
  const i = entry.order.indexOf(id);
  if (i < 0) return { note: tr('ace.notIn'), at: 98 };
  return { first: i === 0, note: i === 0 ? tr('ace.wonRound') : tr('ace.safeAs', { rank: ordinal(i + 1) }), at: i };
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  under: { borderTopWidth: 1, borderTopColor: c.line },
  total: { minWidth: 22, textAlign: 'right', fontFamily: f.display, fontSize: 21, lineHeight: 27, color: c.text },
  round: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
});
