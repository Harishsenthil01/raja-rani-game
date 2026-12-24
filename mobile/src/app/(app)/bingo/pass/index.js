import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Check, ChevronRight, CircleHelp, Play, Plus, RotateCcw, Smartphone, Trash2 } from 'lucide-react-native';
import { Avatar, Btn, Empty, Field, Header, IconBtn, Page, Panel, Row, Sheet, Spinner, T } from '../../../../kit';
import Resume from '../../../../games/bingo/Resume';
import { MoreRules, Timer } from '../../../../games/bingo/Rules';
import { HowSheet } from '../../../../games/bingo/Sheets';
import { listNames } from '../../../../games/bingo/labels';
import { GAME, localGame, settled, startMatch } from '../../../../games/bingo/local/match';
import { readRules, saveRules } from '../../../../games/bingo/local/rules';
import { INK, NOTE, PAPER } from '../../../../games/bingo/theme';
import * as repo from '../../../../db/repo';
import Fit from '../../../../lib/Fit';
import { dateTime, plural } from '../../../../lib/format';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { c, f } = PAPER;
const { minPlayers, maxPlayers, rules: RULES } = localGame;
const LAST = 'bingo.pass.players';

/** Paper Bingo on one phone: who plays, the rules, a match to finish, and what was played here before. */
export default function PassHome() {
  const toast = useToast();
  const [data, setData] = useState(null); // { people, past, active, rules }
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null); // player ids in the order they sit; null until loaded
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [how, setHow] = useState(false);

  const load = useCallback(async () => {
    try {
      await settled(); // a match that was just played may still be saving
      const [people, past, active, last, rules] = await Promise.all([repo.listMatchPlayers(GAME), repo.listMatches(GAME), repo.activeMatch(GAME), repo.getSetting(LAST, []), readRules()]);
      const here = (ids) => ids.filter((id) => people.some((p) => p.id === id));
      setPicked((now) => here(now ?? last).slice(0, maxPlayers));
      setData({ people, past, active, rules });
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setRules = (patch) => {
    const rules = { ...data.rules, ...patch };
    setData({ ...data, rules });
    saveRules(rules);
  };
  const seat = (id, on = !picked.includes(id)) => {
    if (on && picked.length >= maxPlayers) return toast(`${maxPlayers} players is the most for one match.`);
    setPicked(on ? [...picked.filter((x) => x !== id), id] : picked.filter((x) => x !== id));
  };
  const add = async () => {
    if (!name.trim()) return;
    try {
      const p = await repo.addPlayer(name);
      setName('');
      await load();
      if (!picked.includes(p.id)) seat(p.id, true);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const start = async () => {
    setBusy(true);
    try {
      const players = picked.map((id) => data.people.find((p) => p.id === id)).map((p) => ({ id: p.id, name: p.name }));
      await startMatch({ players, rules: data.rules });
      await repo.setSetting(LAST, picked);
      success();
      router.push('/bingo/pass/play');
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!data || !picked) {
    return (
      <Page header={<Header title="Pass & Play" />}>
        {error ? <Empty icon={Smartphone} title="Can’t open the saved matches" text={error}><Btn title="Try again" icon={RotateCcw} variant="second" onPress={load} /></Empty> : <Spinner />}
      </Page>
    );
  }
  const { people, past, active, rules } = data;
  const short = minPlayers - picked.length;
  const played = people.filter((p) => p.played > 0).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
  return (
    <Page
      header={<Header title="Pass & Play" sub="One phone, no internet needed" right={<IconBtn icon={CircleHelp} label="How to play" onPress={() => setHow(true)} />} />}
      footer={<Btn title={short > 0 ? `Pick ${plural(short, 'more player')}` : `Start with ${picked.length} players`} icon={short > 0 ? undefined : Play} size="lg" disabled={short > 0} loading={busy} onPress={start} style={{ marginBottom: 5 }} />}
    >
      {active && <Resume title="Carry on" text={`Round ${active.state.match.round}: ${active.state.players.map((p) => p.name).join(', ')}. A new match replaces it.`} onPress={() => router.push('/bingo/pass/play')} />}

      <Panel tone="strong">
        <View><T v="h2">Who’s playing?</T><T v="small" style={{ color: INK }}>Tap {minPlayers} to {maxPlayers} players in the order you sit. The phone goes round in that order.</T></View>
        {people.length > 0 && <View style={s.people}>{people.map((p) => <Person key={p.id} name={p.name} no={picked.indexOf(p.id) + 1} onPress={() => seat(p.id)} onLongPress={() => { tap(); setEditing(p); }} />)}</View>}
        <Row style={{ alignItems: 'flex-start', marginBottom: 4 }}>
          <View style={{ flex: 1 }}><Field placeholder="Add a player’s name" value={name} onChangeText={setName} maxLength={20} autoCapitalize="words" returnKeyType="done" onSubmitEditing={add} submitBehavior="submit" /></View>
          <Btn title="Add" icon={Plus} variant="second" disabled={!name.trim()} onPress={add} />
        </Row>
        {people.length > 0 && <T v="small" style={{ color: INK }}>Hold a name to rename or remove it.</T>}
      </Panel>

      <Panel>
        <Timer value={rules} set={setRules} local />
        <T v="small">The clock starts when a player has taken the phone.</T>
      </Panel>

      {played.length > 0 && (
        <Panel style={{ gap: 4 }}>
          <T v="h2">Players on this phone</T>
          {played.map((p, i) => (
            <Row key={p.id} gap={11} style={[s.line, i > 0 && s.under]}>
              <Avatar name={p.name} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}><T v="bold" fit>{p.name}</T><T v="small">{plural(p.played, 'match', 'matches')}, {p.winRate}% won</T></View>
              <View style={{ alignItems: 'flex-end' }}><Text style={s.wins}>{p.wins}</Text><T v="small">won</T></View>
            </Row>
          ))}
        </Panel>
      )}

      <Panel style={{ gap: 4 }}>
        <T v="h2">Past matches</T>
        {!past.length && <T v="muted">Finished matches are saved on this phone, with every call.</T>}
        {past.map((m, i) => (
          <Pressable key={m.id} onPress={() => { tap(); router.push(`/bingo/pass/match/${m.id}`); }} accessibilityRole="button" style={({ pressed }) => [s.line, i > 0 && s.under, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bold" fit>{m.winner_name ? `${m.winner_name} won` : m.result?.winnerIds?.length ? `${listNames(m.result.winnerIds.map((id) => people.find((p) => p.id === id)?.name ?? 'Someone'))} won` : 'Nobody won'}</T>
              <T v="small" numberOfLines={2}>{dateTime(m.ended_at)}, {plural(m.player_count, 'player')}, {plural(m.result?.calls ?? 0, 'number')}</T>
            </View>
            <ChevronRight size={19} color={c.faint} />
          </Pressable>
        ))}
      </Panel>

      <MoreRules value={rules} set={setRules} rules={RULES} />

      <HowSheet open={how} onClose={() => setHow(false)} local />
      <EditPlayer player={editing} onClose={() => setEditing(null)} onDone={load} />
    </Page>
  );
}

/** One name to tap. The number is the place in the turn order. */
function Person({ name, no, onPress, onLongPress }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      onLongPress={onLongPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: no > 0 }}
      accessibilityLabel={no ? `${name}, number ${no}` : name}
      accessibilityHint="Hold to rename or remove"
      style={({ pressed }) => [s.person, no > 0 && s.on, pressed && { opacity: 0.75 }]}
    >
      {no > 0 ? <View style={s.seat}><Text style={s.seatNo}>{no}</Text></View> : <Avatar name={name} size={25} />}
      <Fit style={[s.personName, no > 0 && { color: '#ffffff' }]}>{name}</Fit>
    </Pressable>
  );
}

function EditPlayer({ player, onClose, onDone }) {
  const toast = useToast();
  const [shown, setShown] = useState(player); // keeps the name on screen while the pop-up closes
  const [value, setValue] = useState('');
  if (player && player !== shown) {
    setShown(player);
    setValue(player.name);
  }
  const run = (task) => async () => {
    try {
      await task();
      onClose();
      onDone();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Sheet open={!!player} onClose={onClose} title={shown?.name ?? ''}>
      <Field label="Name" value={value} onChangeText={setValue} maxLength={20} autoCapitalize="words" hint="Pass & Play in every game uses the same names." />
      <Row>
        <Btn title="Remove" icon={Trash2} variant="danger" flex onPress={run(() => repo.deletePlayer(shown.id))} />
        <Btn title="Save" icon={Check} flex disabled={!value.trim()} onPress={run(() => repo.renamePlayer(shown.id, value))} />
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, maxWidth: '100%', paddingLeft: 8, paddingRight: 13, borderRadius: 11, borderTopRightRadius: 5, borderWidth: 1.6, borderColor: INK, backgroundColor: '#ffffff' },
  on: { backgroundColor: c.accent },
  personName: { flexShrink: 1, fontFamily: f.uiBold, fontSize: 15.5, lineHeight: 20, color: INK },
  seat: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: NOTE, borderWidth: 1.4, borderColor: INK },
  seatNo: { fontFamily: f.uiX, fontSize: 15, lineHeight: 19, color: INK },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  under: { borderTopWidth: 1.5, borderTopColor: '#cfe0ee' },
  wins: { fontFamily: f.display, fontSize: 24, lineHeight: 30, color: INK },
});
