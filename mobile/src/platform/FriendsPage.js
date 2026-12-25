/** "Play with friends" in any game: a room on the internet, everyone on their own phone, or Pass & Play around this one. */
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, CloudOff, Plus, SlidersHorizontal, Smartphone, WifiOff } from 'lucide-react-native';
import { Btn, CodeInput, Header, Link, Notice, Page, Panel, Row, Sheet, T, useKit } from '../kit';
import { activeMatch } from '../db/repo';
import { gameById } from '../games/registry';
import { api } from '../lib/api';
import { fail, success, tap } from '../lib/haptics';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';
import { tr } from './language';
import { useLanguage } from './language/TranslationProvider';

const lastRound = async (id) => (await activeMatch(id))?.state.match.round ?? null;

/** What a room you are in says about itself, on a game's first screen and on this page. */
export function RoomResume({ base, table, Resume }) {
  if (!table) return null;
  const { status, code, match, players, config } = table;
  const title = { playing: tr('common.room.playing'), finished: tr('common.room.over') }[status] ?? tr('common.room.open', { code });
  const text = status === 'playing' ? tr(match?.rounds ? 'common.room.roundOf' : 'common.room.round', { code, round: match?.round, rounds: match?.rounds })
    : status === 'finished' ? tr('common.room.result') : tr('common.room.players', { n: players.length, max: config.maxPlayers });
  return <Resume title={title} text={text} onPress={() => router.push(`${base}/room/${code}`)} />;
}

/**
 * The same page for every game: a new room with one tap, joining one with its code, and Pass & Play.
 *
 * id       the game;  base  where its screens live;  event  what its messages to the server begin with, if not with its id
 * live     { table, connected, send, game }: its connection to the server (the game's state.js)
 * limits   { minPlayers, maxPlayers } for one phone
 * rules    () → the rules for a room that is made with one tap: those used last time
 * choice   what has to be chosen for a new room, such as the format of the cards
 * Resume   how the game shows something that waits;  resume  the same for the room, if the game says it in its own way
 * pass     where its Pass & Play is;  unfinished  async () → the round a match on this phone stopped at, or null
 * Deco     decoration on its panels;  ornament  something on the first one
 * leaving  what happens to a match you leave for something new
 */
export default function FriendsPage({ id, base, event = id, live, limits, rules, choice, Resume, resume, pass = `${base}/pass`, unfinished: stopped = lastRound, Deco, ornament, leaving = tr('common.leave.playing') }) {
  const k = useKit();
  const toast = useToast();
  const { offline, meta, reconnect } = useAuth();
  const { table, connected, send, game } = live;
  const [unfinished, setUnfinished] = useState(null); // the round a match on this phone stopped at
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [moving, setMoving] = useState(null); // what to do after leaving the current room
  useLanguage();
  useFocusEffect(useCallback(() => { stopped(id).then(setUnfinished).catch(() => {}); }, [id, stopped]));

  const go = async (what, payload) => {
    setBusy(what);
    try {
      const res = await send(`${event}:${what}`, payload);
      success();
      setCode('');
      router.push(`${base}/room/${res.code}`);
    } catch (e) {
      fail();
      // A code from another game is an easy mistake, so say which game it belongs to.
      const other = what === 'join' ? await api(`/lobby/${code}`).then((r) => gameById(r.game)).catch(() => null) : null;
      toast(other && other.id !== id ? tr('common.room.otherGame', { code, game: tr(`common.game.${other.id}`) }) : e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const join = () => go('join', { code });
  const create = async () => go('create', { config: await rules() });
  const ready = connected && !!game;
  // Starting something new means leaving the room you're in, so that is asked first.
  const guarded = (run) => () => (table && table.code !== code ? setMoving(() => run) : run());
  const pad = Deco && { paddingTop: 17, paddingBottom: 21 };

  return (
    <Page header={<Header title={tr('computer.mode.friends')} sub={tr('computer.friends.sub')} />}>
      {offline && <Notice icon={WifiOff} tone="bad" title={tr('common.offline')} text={tr('common.offline.rooms')} onPress={reconnect} />}
      {!offline && !!meta && !game && <Notice icon={CloudOff} title={tr('common.rooms.soon')} text={tr('common.rooms.soon.text')} />}
      {resume ?? <RoomResume base={base} table={table} Resume={Resume} />}

      <Panel tone="strong" style={pad}>
        {Deco && <Deco tone="strong" />}
        {ornament}
        <T v="h2">{tr('common.create.title')}</T>
        <T v="muted">{tr('common.create.text')}</T>
        {choice}
        <Btn title={tr('common.create')} icon={Plus} size="lg" loading={busy === 'create'} disabled={!ready} onPress={guarded(create)} style={{ marginBottom: 4 }} />
        <Link title={tr('common.create.rules')} icon={SlidersHorizontal} disabled={!ready} onPress={guarded(() => router.push(`${base}/create`))} />
      </Panel>

      <Panel style={pad}>
        {Deco && <Deco />}
        <T v="h2">{tr('common.join.title')}</T>
        <CodeInput value={code} onChange={setCode} onSubmit={() => code.length === 6 && guarded(join)()} />
        <Btn title={tr('common.join')} variant="second" loading={busy === 'join'} disabled={code.length !== 6 || !connected} onPress={guarded(join)} style={{ marginBottom: 4 }} />
      </Panel>

      <Pressable onPress={() => { tap(); router.push(pass); }} accessibilityRole="button" accessibilityLabel={tr('common.pass')} style={({ pressed }) => pressed && { opacity: 0.8 }}>
        <Panel style={s.pass}>
          <View style={[s.icon, { backgroundColor: k.c.accent, borderRadius: k.slant ? 9 : 13 }]}><Smartphone size={23} color={k.c.accentInk} strokeWidth={2.3} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="h2">{tr('common.pass')}</T>
            <T v="small">{unfinished ? tr('common.pass.waiting', { round: unfinished }) : tr('common.pass.text', { min: limits.minPlayers, max: limits.maxPlayers })}</T>
          </View>
          <ChevronRight size={22} color={k.c.muted} />
        </Panel>
      </Pressable>

      <Sheet open={!!moving} onClose={() => setMoving(null)} title={tr('common.leave.title', { code: table?.code ?? '' })}>
        <T v="muted">{table?.status === 'playing' ? leaving : tr('common.leave.other')}</T>
        <Row>
          <Btn title={tr('common.leave.back')} variant="second" flex onPress={() => { setMoving(null); router.push(`${base}/room/${table.code}`); }} />
          <Btn title={tr('common.leave.go')} flex onPress={async () => { const run = moving; setMoving(null); await send(`${event}:leave`).catch(() => {}); run(); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const s = StyleSheet.create({
  pass: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13 },
  icon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
});
