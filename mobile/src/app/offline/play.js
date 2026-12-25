import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown, Eye, EyeOff, Flag, Home, ListOrdered, Play, RotateCcw } from 'lucide-react-native';
import { useLanguage } from '../../platform/language/TranslationProvider';
import Text from '../../lib/Text';
import Board, { MOVE_KINDS, keyOf } from '../../components/room/Board';
import { Chain } from '../../components/room/Game';
import { RoundResultPage } from '../../components/room/RoundCards';
import SidewaysBar from '../../components/room/SidewaysBar';
import RoleCard from '../../components/RoleCard';
import Scoreboard from '../../components/Scoreboard';
import { Avatar, Btn, IconBtn, Page, Panel, Row, Sheet, Spinner, T } from '../../components/ui';
import { candidates, viewRound } from '../../game/engine';
import Fit from '../../lib/Fit';
import { describeEvent } from '../../lib/events';
import { paletteOf, roleName } from '../../lib/roles';
import { rich, said, tr } from '../../platform/language';
import { allDone, money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { bump, tap, win } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import * as game from '../../state/localGame';
import { useSideways } from '../../lib/orientation';

const TABLE = '__table'; // the shared phone is nobody in particular

export default function OfflinePlay() {
  useLanguage();
  const s = game.useLocalGame();
  const [loading, setLoading] = useState(!s);
  useEffect(() => {
    if (s) return;
    game.resumeGame().finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useSideways(!!s && s.stage !== 'final');
  if (!s) {
    if (loading) return <Spinner />;
    return <Redirect href="/offline" />;
  }
  if (s.stage === 'final') return <Final s={s} />;
  return <><SidewaysBar />{s.stage === 'deal' ? <PassAround s={s} /> : <Table s={s} />}</>;
}

/* ---------------- the deal: everyone sees their own card in private */

function PassAround({ s }) {
  const next = s.players.find((p) => !s.dealSeen.includes(p.userId));
  if (!next) return <Spinner />;
  const idx = s.round.hands[next.userId];
  return (
    <Private
      key={`${s.round.number}-${next.userId}`}
      title={tr('raja.pp.card', { round: s.round.number, rounds: s.totalRounds, n: s.dealSeen.length + 1, all: s.players.length })}
      player={next}
      role={s.round.deck[idx]}
      rank={idx + 1}
      note={idx === 0 ? tr('raja.pp.lead') : tr('raja.pp.secret', { money: money(s.round.deck[idx].amount) })}
      doneLabel={s.dealSeen.length + 1 < s.players.length ? tr('raja.pp.hidePass') : tr('raja.pp.hideStart')}
      onDone={() => game.markSeen(next.userId)}
    />
  );
}

/** "Pass the phone to X" → X taps → X sees their card → hides it. */
function Private({ title, player, role, rank, note, doneLabel, onDone }) {
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(false);
  return (
    <View style={[st.private, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      {!shown ? (
        <View style={st.privateRow}>
          <Avatar name={player.username} size={92} ring />
          <View style={{ gap: 10, maxWidth: 380 }}>
            {!!title && <T v="label">{title}</T>}
            <Text style={st.passTitle}>{rich('raja.pp.passTo', { name: <Text key="name" style={{ color: C.gold2 }}>{player.username}</Text> })}</Text>
            <T v="muted">{tr('raja.pp.only', { name: player.username })}</T>
            <Btn title={tr('raja.pp.show', { name: player.username })} icon={Eye} size="lg" onPress={() => { bump(); setShown(true); }} />
          </View>
        </View>
      ) : (
        <View style={st.privateRow}>
          <RoleCard role={role} rank={rank} size="lg" />
          <View style={{ gap: 10, maxWidth: 380 }}>
            <T v="label">{tr('raja.pp.your', { name: player.username })}</T>
            <Text style={st.passTitle}>{rich('raja.deal.you', { role: <Text key="role" style={{ color: paletteOf(role).main }}>{roleName(role)}</Text> })}</Text>
            {!!note && <T v="muted">{note}</T>}
            <Btn title={doneLabel} icon={EyeOff} size="lg" onPress={() => { tap(); onDone(); }} />
          </View>
        </View>
      )}
    </View>
  );
}

/* ---------------- the table */

function toRoom(s) {
  const view = viewRound(s.round, TABLE);
  view.candidates = view.secret ? [] : candidates(s.round); // who can be picked would give away who can't
  return {
    code: 'LOCAL',
    me: TABLE,
    hostId: null,
    players: s.players.map((p) => ({ ...p, online: true, left: false, seated: true })),
    game: { config: s.config, totalRounds: s.totalRounds },
    round: view,
  };
}

function Table({ s }) {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const room = useMemo(() => toRoom(s), [s]);
  const r = room.round;
  const deck = r.deck;
  const done = r.phase === 'done';
  const byId = useMemo(() => new Map(s.players.map((p) => [p.userId, p.username])), [s.players]);
  const name = useCallback((id) => byId.get(id) ?? tr('common.someone'), [byId]);
  const [peek, setPeek] = useState(false);
  const [peeking, setPeeking] = useState(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const sent = useRef(null);

  // turn timer: when it runs out, the seeker scores 0 and the hunted card stays secret
  useEffect(() => {
    if (s.stage !== 'play' || !s.round.turnDeadline) return undefined;
    const t = setTimeout(() => game.timeOut(), Math.max(0, s.round.turnDeadline - Date.now()));
    return () => clearTimeout(t);
  }, [s.stage, s.round.turnDeadline]);

  // a call comes in, or the screen goes dark: nobody loses their turn over that
  useEffect(() => {
    const sub = AppState.addEventListener('change', (to) => (to === 'active' ? game.resumeClock() : game.pauseClock()));
    return () => sub.remove();
  }, []);

  // hold the table a moment when a round ends, so everyone sees the last catch and every card flip up
  const [now, setNow] = useState(() => Date.now());
  const holdUntil = (s.roundEndedAt ?? 0) + 3600;
  const hold = s.stage === 'roundEnd' && now < holdUntil;
  useEffect(() => {
    if (s.stage !== 'roundEnd') return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, holdUntil - Date.now()));
    return () => clearTimeout(t);
  }, [s.stage, holdUntil]);

  // the message strip tells a move only once its arrow has landed
  const [played, setPlayed] = useState(() => new Set());
  const onPlayed = useCallback((keys) => {
    setPlayed((cur) => {
      if (keys.every((k) => cur.has(k))) return cur;
      const next = new Set(cur);
      keys.forEach((k) => next.add(k));
      return next;
    });
  }, []);
  const latest = useMemo(() => {
    for (let i = r.log.length - 1; i >= 0; i--) {
      const e = r.log[i];
      if ((MOVE_KINDS.has(e.kind) || e.kind === 'late') && !played.has(keyOf(e))) continue;
      const d = describeEvent(e, { deck, name, me: TABLE, gone: r.gone });
      if (d) return d;
    }
    return null;
  }, [r.log, r.gone, deck, name, played]);

  if (s.stage === 'roundEnd' && !hold) return <RoundEnd s={s} />;

  const pick = (p) => {
    const turn = `${r.number}.${r.turn}`;
    if (sent.current === turn) return; // two fingers at once make one guess
    sent.current = turn;
    tap();
    try {
      game.guess(p.userId, r.turn);
    } catch (e) {
      sent.current = null;
      toast(e.message, 'error');
    }
  };
  const hidden = s.players.filter((p) => !(p.userId in s.round.revealed));
  const feed = (
    <View style={[st.feed, latest && st[`feed_${latest.tone}`]]}>
      {latest ? (
        <>
          <Text style={st.feedTitle} numberOfLines={2}>{latest.title}</Text>
          <T v="small" numberOfLines={3}>{latest.text}</T>
        </>
      ) : <T v="small">{tr('raja.pp.tap')}</T>}
    </View>
  );

  return (
    <View style={{ flex: 1, paddingHorizontal: 8 }}>
      <View style={[st.bar, { paddingTop: insets.top + 4 }]}>
        <Row gap={6}>
          <IconBtn icon={Home} size={36} label={tr('raja.pp.pause')} onPress={() => router.dismissTo('/offline')} />
          <View style={{ marginLeft: 4 }}>
            <Text style={st.barTitle}>{tr('common.roundOf', { n: r.number, all: s.totalRounds })}</Text>
            <Text style={st.barSub}>{tr('common.pass')}</Text>
          </View>
        </Row>
        <Chain round={r} />
        <Row gap={6}>
          {!done && hidden.length > 0 && <IconBtn icon={Eye} size={36} label={tr('raja.pp.peek')} onPress={() => setPeek(true)} />}
          <IconBtn icon={Flag} size={36} label={tr('raja.pp.end')} onPress={() => setConfirmEnd(true)} />
        </Row>
      </View>
      <View style={{ flex: 1, paddingBottom: Math.max(insets.bottom, 4) }}>
        <Board room={room} local onPick={pick} serverNow={Date.now} onPlayed={onPlayed} onItsMe={() => { bump(); game.itsMe(); }} corner={feed} />
      </View>

      <Sheet open={peek} onClose={() => setPeek(false)} title={tr('raja.pp.peek.title')}>
        <T v="muted">{tr('raja.pp.peek.text')}</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {hidden.map((p) => (
            <Pressable key={p.userId} onPress={() => { setPeek(false); setPeeking(p); }} style={st.peekBtn} accessibilityRole="button">
              <Avatar name={p.username} size={30} />
              <Text style={st.peekName}>{p.username}</Text>
            </Pressable>
          ))}
        </Row>
      </Sheet>
      <Modal visible={!!peeking} animationType="fade" onRequestClose={() => setPeeking(null)} supportedOrientations={['landscape', 'portrait']} statusBarTranslucent>
        {peeking && (
          <View style={{ flex: 1, backgroundColor: '#0b0421' }}>
            <Private
              player={peeking}
              role={deck[s.round.hands[peeking.userId]]}
              rank={s.round.hands[peeking.userId] + 1}
              doneLabel={tr('raja.pp.hideBack')}
              onDone={() => setPeeking(null)}
            />
          </View>
        )}
      </Modal>
      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title={tr('raja.pp.end.ask')}>
        <T v="muted">{s.history.length ? tr('raja.pp.end.text', { n: s.history.length }) : tr('raja.pp.end.none')}</T>
        <Row>
          <Btn title={tr('computer.stop.keep')} variant="ghost" flex onPress={() => setConfirmEnd(false)} />
          <Btn title={tr('raja.pp.end.go')} icon={Flag} flex onPress={() => { setConfirmEnd(false); game.finish('Ended early.'); }} />
        </Row>
      </Sheet>
    </View>
  );
}

/* ---------------- between rounds */

function RoundEnd({ s }) {
  const insets = useSafeAreaInsets();
  const last = s.history[s.history.length - 1];
  const final = game.isLastRound();
  return (
    <RoundResultPage
      header={<View style={{ alignItems: 'center', paddingTop: insets.top + 8, paddingBottom: 4 }}><Text style={st.barTitle}>{tr('raja.res.done', { n: last.number })}</Text><T v="small">{final ? tr('raja.res.last') : tr('raja.res.left', { n: s.totalRounds - s.history.length })}</T></View>}
      results={last.results}
      deck={s.round.deck}
      nameOf={(r) => r.username}
      rows={last.results.map((r) => ({ id: r.userId, name: r.username, total: s.totals[r.userId] ?? 0 }))}
      action={<Btn title={final ? tr('raja.res.finals') : tr('raja.res.deal', { n: last.number + 1 })} icon={final ? Crown : Play} onPress={() => { tap(); game.nextRound(); }} />}
    />
  );
}

/* ---------------- the end */

const MEDAL = { 1: '#e9b949', 2: '#c3c9d6', 3: '#d08a55' };

function Final({ s }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  useEffect(() => { win(); }, []);
  const standings = s.standings ?? [];
  const winners = standings.filter((x) => x.rank === 1);
  const lowest = standings[standings.length - 1];
  const again = async () => {
    setBusy(true);
    try {
      const players = s.players.map((p) => ({ id: Number(p.userId), name: p.username }));
      await game.startGame(players, s.config);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page
      header={<View style={{ alignItems: 'center', paddingTop: insets.top + 8, paddingBottom: 4 }}><Text style={st.barTitle}>{tr('raja.status.finished')}</Text><T v="small">{tr('raja.pp.saved')}</T></View>}
      footer={(
        <Row>
          <Btn title={tr('common.done')} icon={Home} variant="ghost" flex onPress={() => { game.closeGame(); router.dismissTo('/offline'); }} />
          <Btn title={tr('common.playAgain')} icon={RotateCcw} flex loading={busy} onPress={again} />
        </Row>
      )}
    >
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Crown size={34} color={C.gold2} />
        <Text style={st.hero}>{winners.length ? tr(winners.length > 1 ? 'common.win.many' : 'common.win.one', { names: winners.map((w) => w.username).join(' & ') }) : tr('raja.over')}</Text>
        <T v="muted" style={{ textAlign: 'center' }}>{said(s.endReason) ?? allDone(s.history.length)}</T>
      </View>
      {standings.length > 1 && (
        <Panel style={{ paddingVertical: 6 }}>
          <View style={st.ex}><Text style={[st.exLabel, { color: C.gold2 }]}>{tr('raja.highest')}</Text><Fit style={st.exName}>{standings[0].username}</Fit><Text style={[st.exMoney, { color: C.gold2 }]}>{money(standings[0].total)}</Text></View>
          <View style={{ height: 1, backgroundColor: C.line }} />
          <View style={st.ex}><Text style={[st.exLabel, { color: C.bad }]}>{tr('raja.lowest')}</Text><Fit style={st.exName}>{lowest.username}</Fit><Text style={st.exMoney}>{money(lowest.total)}</Text></View>
        </Panel>
      )}
      <Panel>
        <T v="h2" style={{ marginBottom: 6 }}>{tr('raja.standings')}</T>
        {standings.map((p, i) => (
          <View key={p.userId} style={[st.resRow, i > 0 && st.resLine]}>
            <View style={[st.rank, MEDAL[p.rank] && { backgroundColor: MEDAL[p.rank] }]}><Text style={[st.rankText, MEDAL[p.rank] && { color: '#2a1600' }]}>{p.rank}</Text></View>
            <Avatar name={p.username} size={34} />
            <Fit style={[st.resName, { flex: 1 }]}>{p.username}</Fit>
            <Text style={[st.resMoney, p.rank === 1 && { color: C.gold2 }]}>{money(p.total)}</Text>
          </View>
        ))}
      </Panel>
      {s.history.length > 0 && (
        <View style={{ gap: 8 }}>
          <Row gap={8}><ListOrdered size={18} color={C.gold2} /><T v="h2">{tr('raja.byRound')}</T></Row>
          <Scoreboard history={s.history} players={s.players} totals={s.totals} totalRounds={s.history.length} />
        </View>
      )}
    </Page>
  );
}

const st = StyleSheet.create({
  private: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  privateRow: { flexDirection: 'row', alignItems: 'center', gap: 32, flexWrap: 'wrap', justifyContent: 'center' },
  passTitle: { fontFamily: F.display, fontSize: 26, color: C.text },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 2 },
  barTitle: { fontFamily: F.display, fontSize: 16, color: C.gold2 },
  barSub: { fontFamily: F.ui, fontSize: 11, color: C.muted },
  feed: { minHeight: 58, justifyContent: 'center', borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: 'rgba(20,8,44,0.88)', borderWidth: 1, borderColor: C.line },
  feed_good: { borderColor: 'rgba(70,211,154,0.5)' },
  feed_bad: { borderColor: 'rgba(255,122,122,0.5)' },
  feedTitle: { fontFamily: F.uiX, fontSize: 14, color: C.text },
  peekBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingLeft: 8, paddingRight: 14, borderRadius: 23, backgroundColor: 'rgba(60,28,120,0.6)', borderWidth: 1, borderColor: C.line2 },
  peekName: { fontFamily: F.uiBold, fontSize: 15, color: C.text },
  resRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  resLine: { borderTopWidth: 1, borderTopColor: C.line },
  resName: { fontFamily: F.uiX, fontSize: 15.5, color: C.text },
  resMoney: { fontFamily: F.num, fontSize: 20, color: C.text },
  hero: { fontFamily: F.displayX, fontSize: 28, color: C.gold2, textAlign: 'center' },
  ex: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  exLabel: { width: 70, fontFamily: F.num, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' },
  exName: { flex: 1, fontFamily: F.uiX, fontSize: 16, color: C.text },
  exMoney: { fontFamily: F.num, fontSize: 22, color: C.text },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  rankText: { fontFamily: F.num, fontSize: 15, color: C.muted },
});
