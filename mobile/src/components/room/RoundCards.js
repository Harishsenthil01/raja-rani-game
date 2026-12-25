import { useEffect, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Crown } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../../lib/Text';
import RoleCard from '../RoleCard';
import { Avatar, Page } from '../ui';
import { placed } from '../Scoreboard';
import Fit from '../../lib/Fit';
import { money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { tr } from '../../platform/language';

const MEDAL = ['#f6d488', '#d7dbe6', '#e0a476'];
const BARS = 150; // the title and the bar at the bottom of a sideways results page
const ROW = 940; // as wide as a sideways page gets (see Page)

/** One player's card: turns face-up in order, with their name and what they earned underneath. */
function ResultCard({ i, res, role, name, best, w, size }) {
  const [up, setUp] = useState(false);
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(a, { toValue: 1, friction: 8, tension: 60, delay: i * 110, useNativeDriver: true }).start();
    const t = setTimeout(() => setUp(true), 260 + i * 170);
    return () => clearTimeout(t);
  }, [a, i]);
  const note = res.forfeit ? tr(res.missedOut ? 'raja.res.misses' : 'raja.res.late') : res.penalty > 0 ? tr('raja.res.penalty', { money: money(res.penalty) }) : res.wrong > 0 ? tr('raja.res.wrong', { n: res.wrong }) : null;
  return (
    <Animated.View style={[st.tile, best && st.best, w < 106 && { width: w, paddingHorizontal: 2 }, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }]}>
      {best && <View style={st.crown}><Crown size={14} color={C.goldInk} strokeWidth={2.6} /></View>}
      <RoleCard role={role} rank={res.roleIndex + 1} size={size} faceDown={!up} showAmount={false} />
      <Fit style={st.name}>{name}</Fit>
      <Text style={[st.earned, { color: res.earned > 0 ? C.good : res.earned < 0 ? C.bad : C.muted }]}>{res.earned < 0 ? '−' : '+'}{money(Math.abs(res.earned))}</Text>
      <Text style={[st.note, (res.forfeit || res.penalty > 0) && { color: C.bad }]} numberOfLines={w < 100 ? 2 : 1}>{note ?? ' '}</Text>
    </Animated.View>
  );
}

/** Round results: everyone's card side by side. Sideways they all fit in one row, however many play. */
function RoundCards({ results, deck, nameOf }) {
  const top = Math.max(...results.map((r) => r.earned));
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const room = Math.min(width - insets.left - insets.right, ROW) - 32;
  const gap = results.length > 5 ? 6 : 10;
  const land = width > height;
  const w = land ? Math.min(106, Math.floor((room - gap * (results.length - 1)) / results.length)) : 106;
  // The name and the money under the card have to show without scrolling, also on a small phone.
  const tall = height - insets.top - insets.bottom - BARS;
  const size = !land || (tall > 180 && w >= 82) ? 'tile' : tall > 162 && w >= 70 ? 'sm' : 'xs';
  return (
    <View style={[st.cards, { gap }]}>
      {results.map((res, i) => (
        <ResultCard
          key={res.userId}
          i={i}
          res={res}
          role={deck[res.roleIndex] ?? { name: res.roleName, color: 'violet', icon: 'star', amount: res.roleAmount }}
          name={nameOf(res)}
          w={w}
          size={size}
          best={top > 0 && res.earned === top}
        />
      ))}
    </View>
  );
}

/**
 * The whole round-result page. Sideways: cards in the middle, overall score and the next button
 * together in the bottom bar, so nothing scrolls. Upright: cards, then the score list, then the button.
 */
export function RoundResultPage({ header, results, deck, nameOf, rows, me, right, action }) {
  const { width, height } = useWindowDimensions();
  const land = width > height;
  const overall = <OverallScore rows={rows} me={me} right={right} />;
  return (
    <Page
      header={header}
      wide={land}
      wideFooter={land}
      contentStyle={land ? { flexGrow: 1, justifyContent: 'center', paddingBottom: 10 } : null}
      footer={land ? <View style={st.bar}><View style={{ flex: 1, minWidth: 0 }}>{overall}</View><View style={st.action}>{action}</View></View> : action}
    >
      <RoundCards results={results} deck={deck} nameOf={nameOf} />
      {!land && overall}
    </Page>
  );
}

/** Overall money so far, best first: a strip when the phone is sideways, a list when upright. */
function OverallScore({ rows, me, right }) {
  const { width, height } = useWindowDimensions();
  const land = width > height;
  const sorted = placed(rows);
  // With little room the name gets the whole width, and the rank goes in front of the money.
  const narrow = land && ((Math.min(width, 900) - 244) / rows.length < 104 || rows.some((p) => p.id !== me && p.name.length > 11));
  return (
    <View style={!land && st.overall}>
      <View style={[st.head, land && { marginBottom: 4 }]}>
        <Text style={st.label}>{tr('raja.res.overall')}</Text>
        {right}
      </View>
      <View style={land ? st.strip : null}>
        {sorted.map((p, i) => {
          const { rank } = p;
          const medal = rank && rank <= 3;
          if (narrow) {
            return (
              <View key={p.id} style={[st.cell, st.narrow, i > 0 && st.cellLine]}>
                <Fit style={[st.who, { fontSize: 12 }, p.id === me && { color: C.gold2 }]}>{p.id === me ? tr('common.you') : p.name}</Fit>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={[st.rank, st.rankSmall, medal && { backgroundColor: MEDAL[rank - 1] }]}><Text style={[st.rankText, { fontSize: 10 }, medal && { color: '#2a1600' }]}>{rank ?? '–'}</Text></View>
                  <Text style={[st.total, { fontSize: 15 }, rank === 1 && p.total > 0 && { color: C.gold2 }]} numberOfLines={1}>{money(p.total)}</Text>
                </View>
              </View>
            );
          }
          return (
            <View key={p.id} style={land ? [st.cell, i > 0 && st.cellLine] : [st.row, i > 0 && st.rowLine]}>
              <View style={[st.rank, medal && { backgroundColor: MEDAL[rank - 1] }]}><Text style={[st.rankText, medal && { color: '#2a1600' }]}>{rank ?? '–'}</Text></View>
              {!land && <Avatar name={p.name} size={28} />}
              <View style={land ? { flex: 1, minWidth: 0 } : st.rowText}>
                <Fit style={[st.who, !land && { flex: 1 }, p.id === me && { color: C.gold2 }]}>{p.id === me ? tr('common.you') : p.name}</Fit>
                <Text style={[st.total, rank === 1 && p.total > 0 && { color: C.gold2 }]} numberOfLines={1}>{money(p.total)}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  cards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 8 },
  tile: { width: 106, alignItems: 'center', paddingTop: 9, paddingBottom: 5, paddingHorizontal: 5, borderRadius: 16, backgroundColor: 'rgba(20,8,44,0.72)', borderWidth: 1, borderColor: C.line2 },
  best: { borderColor: C.gold2, backgroundColor: 'rgba(92,58,18,0.6)' },
  crown: { position: 'absolute', top: -10, right: -6, zIndex: 5, elevation: 9, width: 26, height: 26, borderRadius: 13, backgroundColor: C.gold2, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 6, maxWidth: '100%', fontFamily: F.uiX, fontSize: 14, color: C.text },
  earned: { fontFamily: F.num, fontSize: 19, lineHeight: 23 },
  note: { fontFamily: F.uiSemi, fontSize: 10.5, lineHeight: 14, color: C.muted, textAlign: 'center' },
  overall: { padding: 14, borderRadius: 18, backgroundColor: 'rgba(20,8,44,0.72)', borderWidth: 1, borderColor: C.line2 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  action: { width: 196 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontFamily: F.numSemi, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', color: C.muted },
  strip: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  narrow: { flexDirection: 'column', alignItems: 'flex-start', gap: 1, paddingHorizontal: 5 },
  rankSmall: { width: 15, height: 15 },
  cellLine: { borderLeftWidth: 1, borderLeftColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.line },
  rank: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  rankText: { fontFamily: F.num, fontSize: 12, color: C.muted },
  rowText: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  who: { fontFamily: F.uiBold, fontSize: 13.5, color: C.text },
  total: { fontFamily: F.num, fontSize: 17, lineHeight: 20, color: C.text },
});
