import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Check, ChevronRight, CircleHelp, Play, Plus, RotateCcw, SlidersHorizontal, Smartphone, Trash2 } from 'lucide-react-native';
import { Avatar, Btn, Empty, Field, Header, IconBtn, Link, Page, Panel, Row, Sheet, Spinner, T } from '../../../../kit';
import Resume from '../../../../games/wwe/Resume';
import { DeckSize, Pace } from '../../../../games/wwe/Rules';
import { HowSheet } from '../../../../games/wwe/Sheets';
import { plural } from '../../../../games/wwe/format';
import { phoneDeck } from '../../../../games/wwe/local/cards';
import { GAME, localGame, settled, startMatch } from '../../../../games/wwe/local/match';
import { readRules, saveRules } from '../../../../games/wwe/local/rules';
import { ARENA } from '../../../../games/wwe/theme';
import * as repo from '../../../../db/repo';
import Fit from '../../../../lib/Fit';
import { dateTime } from '../../../../lib/format';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { c, f } = ARENA;
const { minPlayers, maxPlayers, limits } = localGame;
const LAST = 'wwe.pass.players';

/** WWE Cards on one phone: who plays, the rules, a match to finish, and what was played here before. */
export default function PassHome() {
  const toast = useToast();
  const [data, setData] = useState(null); // { people, past, active, rules, deck }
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
      let deck = await phoneDeck(rules.setId).catch(() => null);
      if (!deck?.cards.length) { // deleted since, or never loaded on this phone
        rules.setId = null;
        deck = await phoneDeck(null);
      }
      const here = (ids) => ids.filter((id) => people.some((p) => p.id === id));
      setPicked((now) => here(now ?? last).slice(0, maxPlayers));
      setData({ people, past, active, rules, deck });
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
      await startMatch({ players, rules: data.rules, deck: data.deck });
      await repo.setSetting(LAST, picked);
      success();
      router.push('/wwe/pass/play');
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
  const { people, past, active, rules, deck } = data;
  const short = minPlayers - picked.length;
  const played = people.filter((p) => p.played > 0).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
  return (
    <Page
      header={<Header title="Pass & Play" sub="One phone, no internet needed" right={<IconBtn icon={CircleHelp} label="How to play" onPress={() => setHow(true)} />} />}
      footer={<Btn title={short > 0 ? `Pick ${plural(short, 'more player')}` : `Start with ${picked.length} players`} icon={short > 0 ? undefined : Play} size="lg" disabled={short > 0} loading={busy} onPress={start} />}
    >
      {active && <Resume title="Carry on" text={`Round ${active.state.match.round}: ${active.state.players.map((p) => p.name).join(', ')}. A new match replaces it.`} onPress={() => router.push('/wwe/pass/play')} />}

      <Panel tone="strong">
        <View><T v="h2">Who’s playing?</T><T v="small">Tap {minPlayers} to {maxPlayers} players in the order you sit. Everyone shares this phone.</T></View>
        {people.length > 0 && (
          <View style={s.people}>
            {people.map((p) => <Person key={p.id} name={p.name} no={picked.indexOf(p.id) + 1} onPress={() => seat(p.id)} onLongPress={() => { tap(); setEditing(p); }} />)}
          </View>
        )}
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Field placeholder="Add a player’s name" value={name} onChangeText={setName} maxLength={20} autoCapitalize="words" returnKeyType="done" onSubmitEditing={add} submitBehavior="submit" /></View>
          <Btn title="Add" icon={Plus} variant="second" disabled={!name.trim()} onPress={add} />
        </Row>
        {people.length > 0 && <T v="small">Hold a name to rename or remove it.</T>}
      </Panel>

      <Panel>
        <T v="h2">Match</T>
        <DeckSize value={rules} set={setRules} cards={deck.cards.length} limits={limits} players={Math.max(minPlayers, picked.length)} />
        <Pace value={rules} set={setRules} local />
        <Link title="Card set, ties and turn order" icon={SlidersHorizontal} onPress={() => router.push('/wwe/pass/rules')} />
      </Panel>

      {played.length > 0 && (
        <Panel style={{ gap: 4 }}>
          <T v="h2">Players on this phone</T>
          {played.map((p, i) => (
            <Row key={p.id} gap={11} style={[s.line, i > 0 && s.under]}>
              <Avatar name={p.name} size={36} ring={p.wins ? c.gold : undefined} />
              <View style={{ flex: 1, minWidth: 0 }}><T v="bold" fit>{p.name}</T><T v="small">{plural(p.played, 'match', 'matches')}, {p.winRate}% won</T></View>
              <View style={{ alignItems: 'flex-end' }}><Text style={[s.wins, p.wins > 0 && { color: c.gold }]}>{p.wins}</Text><T v="small">{p.wins === 1 ? 'title' : 'titles'}</T></View>
            </Row>
          ))}
        </Panel>
      )}

      <Panel style={{ gap: 4 }}>
        <T v="h2">Past matches</T>
        {!past.length && <T v="muted">Finished matches are saved on this phone, with every round.</T>}
        {past.map((m, i) => (
          <Pressable key={m.id} onPress={() => { tap(); router.push(`/wwe/pass/match/${m.id}`); }} accessibilityRole="button" style={({ pressed }) => [s.line, i > 0 && s.under, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bold" fit>{m.winner_name ? `${m.winner_name} won` : 'It was a draw'}</T>
              <T v="small" numberOfLines={2}>{dateTime(m.ended_at)}, {plural(m.player_count, 'player')}, {plural(m.rounds, 'round')}</T>
            </View>
            <Text style={s.wins}>{m.top_score}</Text>
            <ChevronRight size={19} color={c.faint} />
          </Pressable>
        ))}
      </Panel>

      <HowSheet open={how} onClose={() => setHow(false)} local />
      <EditPlayer player={editing} onClose={() => setEditing(null)} onDone={load} />
    </Page>
  );
}

/** One name to tap. The number is the place at the table. */
function Person({ name, no, onPress, onLongPress }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      onLongPress={onLongPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: no > 0 }}
      accessibilityLabel={no ? `${name}, seat ${no}` : name}
      accessibilityHint="Hold to rename or remove"
      style={({ pressed }) => [s.person, no > 0 && s.on, pressed && { opacity: 0.75 }]}
    >
      {no > 0 ? <View style={s.seat}><Text style={s.seatNo}>{no}</Text></View> : <Avatar name={name} size={25} />}
      <Fit style={s.personName}>{name}</Fit>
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
      <Field label="Name" value={value} onChangeText={setValue} maxLength={20} autoCapitalize="words" hint="Raja Rani’s Pass & Play uses the same names." />
      <Row>
        <Btn title="Remove" icon={Trash2} variant="danger" flex onPress={run(() => repo.deletePlayer(shown.id))} />
        <Btn title="Save" icon={Check} flex disabled={!value.trim()} onPress={run(() => repo.renamePlayer(shown.id, value))} />
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, maxWidth: '100%', paddingLeft: 8, paddingRight: 13, borderRadius: 9, borderWidth: 1, borderColor: c.line2, backgroundColor: c.well },
  on: { backgroundColor: c.accent, borderColor: '#ff7d85' },
  personName: { flexShrink: 1, fontFamily: f.uiBold, fontSize: 15, color: c.text },
  seat: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
  seatNo: { fontFamily: f.num, fontSize: 17, lineHeight: 20, color: '#b30f1c' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  under: { borderTopWidth: 1, borderTopColor: c.line },
  wins: { fontFamily: f.num, fontSize: 24, lineHeight: 26, color: c.text },
});
