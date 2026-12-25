import { StyleSheet, View } from 'react-native';
import { Crown } from 'lucide-react-native';
import Text from '../lib/Text';
import { Avatar } from './ui';
import Fit from '../lib/Fit';
import { roleCalled } from '../lib/roles';
import { money } from '../lib/format';
import { C, F } from '../lib/theme';
import { tr } from '../platform/language';

const MEDAL = ['#f6d488', '#d7dbe6', '#e0a476'];

/** Everyone with a score in this game. Whoever left is no longer in the room, but still in the rounds they played. */
export function scoredPlayers({ players, game }) {
  const known = [...players, ...game.history.flatMap((h) => h.results)];
  const ids = new Set([...players.filter((p) => p.seated).map((p) => p.userId), ...Object.keys(game.totals).map(Number)]);
  return [...ids].map((userId) => ({ userId, username: known.find((p) => p.userId === userId)?.username ?? game.names?.[userId] ?? tr('raja.player'), left: !players.some((p) => p.userId === userId && !p.left) }));
}

/** Best first, each with their place. Whoever left keeps their money, but comes after everybody who stayed, without a place. */
export function placed(rows) {
  const here = rows.filter((r) => !r.left).sort((a, b) => b.total - a.total);
  const gone = rows.filter((r) => r.left).sort((a, b) => b.total - a.total);
  return [...here.map((r) => ({ ...r, rank: here.findIndex((x) => x.total === r.total) + 1 })), ...gone.map((r) => ({ ...r, rank: null }))];
}

/**
 * Standings as one card per player — rank, name and total on one line, every round's money as chips
 * underneath — so nothing scrolls sideways and names never leave the screen.
 */
export default function Scoreboard({ history, players, totals, me, totalRounds }) {
  const rows = placed(players.map((p) => ({ ...p, total: totals?.[p.userId] ?? 0, byRound: history.map((h) => h.results.find((r) => r.userId === p.userId)) })));
  const rounds = Math.max(totalRounds ?? 0, history.length);
  const best = history.map((h) => Math.max(...h.results.map((r) => r.earned)));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((p) => {
        const { rank } = p;
        const mine = p.userId === me;
        const lead = rank === 1 && p.total > 0;
        return (
          <View key={p.userId} style={[st.card, lead && st.lead, mine && !lead && st.mine]}>
            <View style={st.top}>
              <View style={[st.rank, rank && rank <= 3 && { backgroundColor: MEDAL[rank - 1] }]}>
                <Text style={[st.rankText, rank && rank <= 3 && { color: '#2a1600' }]}>{rank ?? '–'}</Text>
              </View>
              <Avatar name={p.username} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Fit style={[st.name, mine && { color: C.gold2 }]}>{mine ? tr('common.youIn', { name: p.username }) : p.username}</Fit>
                {lead && (
                  <View style={st.leadTag}><Crown size={11} color={C.gold2} /><Text style={st.leadText}>{tr('raja.leading')}</Text></View>
                )}
                {p.left && <Fit style={st.gone} min={0.8}>{tr('raja.over.left')}</Fit>}
              </View>
              <Text style={[st.total, lead && { color: C.gold2 }]}>{money(p.total)}</Text>
            </View>
            {rounds > 0 && (
              <View style={st.chips}>
                {Array.from({ length: rounds }, (_, n) => {
                  const r = p.byRound[n];
                  const top = r && r.earned > 0 && r.earned === best[n];
                  return (
                    <View key={n} style={[st.chip, top && st.chipTop, !r && st.chipEmpty]}>
                      <Text style={st.chipRound}>R{n + 1}</Text>
                      <Fit min={0.6} style={[st.chipVal, top && { color: C.gold2 }, r && r.earned === 0 && { color: C.faint }, !r && { color: C.faint }]}>{r ? money(r.earned) : '–'}</Fit>
                      {r?.roleName || r?.role ? <Fit style={st.chipRole} min={0.7}>{roleCalled(r.roleName ?? r.role)}</Fit> : null}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 16, padding: 10, backgroundColor: 'rgba(20,8,44,0.55)', borderWidth: 1, borderColor: C.line },
  lead: { borderColor: 'rgba(233,185,73,0.65)', backgroundColor: 'rgba(233,185,73,0.08)' },
  mine: { borderColor: 'rgba(206,178,255,0.45)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  rankText: { fontFamily: F.num, fontSize: 15, color: C.muted },
  name: { fontFamily: F.uiX, fontSize: 15, color: C.text },
  leadTag: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  leadText: { fontFamily: F.numSemi, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: C.gold2 },
  gone: { fontFamily: F.ui, fontSize: 12, color: C.muted },
  total: { fontFamily: F.num, fontSize: 22, color: C.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 9 },
  chip: { width: '18.4%', minWidth: 48, paddingVertical: 4, paddingHorizontal: 6, // five in a row: a standard game
    borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(206,178,255,0.14)' },
  chipTop: { borderColor: 'rgba(233,185,73,0.55)', backgroundColor: 'rgba(233,185,73,0.1)' },
  chipEmpty: { opacity: 0.6 },
  chipRound: { fontFamily: F.numSemi, fontSize: 10, letterSpacing: 1, color: C.muted },
  chipVal: { fontFamily: F.num, fontSize: 14.5, color: C.text },
  chipRole: { fontFamily: F.ui, fontSize: 10, color: C.muted, maxWidth: 70 },
});
