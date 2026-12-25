import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Check, CircleHelp, Play, Plus, RotateCcw, SlidersHorizontal, Smartphone, Trash2 } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Text from '../../../../lib/Text';
import { Avatar, Btn, Empty, Field, Header, IconBtn, Link, Page, Panel, Row, Sheet, Spinner, T } from '../../../../kit';
import Resume from '../../../../games/wwe/Resume';
import { DeckSize, Pace } from '../../../../games/wwe/Rules';
import { HowSheet } from '../../../../games/wwe/Sheets';
import { localGame } from '../../../../games/wwe/local/match';
import { themed } from '../../../../games/wwe/skin';
import * as repo from '../../../../db/repo';
import Fit from '../../../../lib/Fit';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { minPlayers, maxPlayers, limits } = localGame; // the same at every table of this kind

/** WWE Cards on one phone: who plays, the rules, a match to finish, and what was played here before. */
export default function PassHome() {
  const { gameId, phone, parts, base, s, tr } = useLook();
  const { GAME, settled, startMatch, deckOf, readRules, saveRules } = phone;
  const LAST = `${gameId}.pass.players`;
  useLanguage();
  const toast = useToast();
  const [data, setData] = useState(null); // { people, active, rules, deck }
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null); // player ids in the order they sit; null until loaded
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [how, setHow] = useState(false);

  const load = useCallback(async () => {
    try {
      await settled(); // a match that was just played may still be saving
      const [people, active, last, rules] = await Promise.all([repo.listPlayers(), repo.activeMatch(GAME), repo.getSetting(LAST, []), readRules()]);
      let deck = await deckOf(rules.setId).catch(() => null);
      if (!deck?.cards.length) { // deleted since, or never loaded on this phone
        rules.setId = null;
        deck = await deckOf(null);
      }
      const here = (ids) => ids.filter((id) => people.some((p) => p.id === id));
      setPicked((now) => here(now ?? last).slice(0, maxPlayers));
      setData({ people, active, rules, deck });
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setRules = (patch) => {
    const rules = { ...data.rules, ...patch };
    setData({ ...data, rules });
    saveRules(rules);
  };
  const setFormat = async (setId) => {
    try {
      const deck = await deckOf(setId);
      const rules = { ...data.rules, setId, cardLimit: 0 };
      setData({ ...data, rules, deck });
      saveRules(rules);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const seat = (id, on = !picked.includes(id)) => {
    if (on && picked.length >= maxPlayers) return toast(tr('common.pass.most', { n: maxPlayers }));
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
      router.push(`${base}/pass/play`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!data || !picked) {
    return (
      <Page header={<Header title={tr('common.pass')} />}>
        {error ? <Empty icon={Smartphone} title={tr('common.saved.closed')} text={error}><Btn title={tr('common.again')} icon={RotateCcw} variant="second" onPress={load} /></Empty> : <Spinner />}
      </Page>
    );
  }
  const { people, active, rules, deck } = data;
  const short = minPlayers - picked.length;
  return (
    <Page
      header={<Header title={tr('common.pass')} sub={tr('common.pass.sub')} right={<IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setHow(true)} />} />}
      footer={<Btn title={short > 0 ? tr('common.pass.short', { n: short }) : tr('common.pass.start', { n: picked.length })} icon={short > 0 ? undefined : Play} size="lg" disabled={short > 0} loading={busy} onPress={start} />}
    >
      {active && <Resume title={tr('computer.resume')} text={tr('common.pass.resume', { round: active.state.match.round, names: active.state.players.map((p) => p.name).join(', ') })} onPress={() => router.push(`${base}/pass/play`)} />}

      <Panel tone="strong">
        <View><T v="h2">{tr('common.pass.who')}</T><T v="small">{tr('common.pass.who.open', { min: minPlayers, max: maxPlayers })}</T></View>
        {people.length > 0 && (
          <View style={s.people}>
            {people.map((p) => <Person key={p.id} name={p.name} no={picked.indexOf(p.id) + 1} onPress={() => seat(p.id)} onLongPress={() => { tap(); setEditing(p); }} />)}
          </View>
        )}
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Field placeholder={tr('common.pass.add')} value={name} onChangeText={setName} maxLength={20} autoCapitalize="words" returnKeyType="done" onSubmitEditing={add} submitBehavior="submit" /></View>
          <Btn title={tr('common.add')} icon={Plus} variant="second" disabled={!name.trim()} onPress={add} />
        </Row>
        {people.length > 0 && <T v="small">{tr('common.pass.hold')}</T>}
      </Panel>

      <Panel>
        <T v="h2">{tr('common.match')}</T>
        {parts.Formats && <parts.Formats value={deck.id ?? phone.firstSets[0].id} sets={phone.firstSets} onChange={setFormat} />}
        <DeckSize value={rules} set={setRules} cards={deck.cards.length} limits={limits} players={Math.max(minPlayers, picked.length)} />
        <Pace value={rules} set={setRules} local />
        <Link title={tr('wwe.set.more')} icon={SlidersHorizontal} onPress={() => router.push(`${base}/pass/rules`)} />
      </Panel>

      <HowSheet open={how} onClose={() => setHow(false)} local />
      <EditPlayer player={editing} onClose={() => setEditing(null)} onDone={load} />
    </Page>
  );
}

/** One name to tap. The number is the place at the table. */
function Person({ name, no, onPress, onLongPress }) {
  const { s, tr } = useLook();
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      onLongPress={onLongPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: no > 0 }}
      accessibilityLabel={no ? tr('common.pass.number', { name, n: no }) : name}
      accessibilityHint={tr('common.pass.hold.short')}
      style={({ pressed }) => [s.person, no > 0 && s.on, pressed && { opacity: 0.75 }]}
    >
      {no > 0 ? <View style={s.seat}><Text style={s.seatNo}>{no}</Text></View> : <Avatar name={name} size={25} />}
      <Fit style={s.personName}>{name}</Fit>
    </Pressable>
  );
}

function EditPlayer({ player, onClose, onDone }) {
  const { tr } = useLook();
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
      <Field label={tr('common.name')} value={value} onChangeText={setValue} maxLength={20} autoCapitalize="words" hint={tr('common.pass.names')} />
      <Row>
        <Btn title={tr('common.remove')} icon={Trash2} variant="danger" flex onPress={run(() => repo.deletePlayer(shown.id))} />
        <Btn title={tr('common.save')} icon={Check} flex disabled={!value.trim()} onPress={run(() => repo.renamePlayer(shown.id, value))} />
      </Row>
    </Sheet>
  );
}

const useLook = themed((c, f) => ({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, maxWidth: '100%', paddingLeft: 8, paddingRight: 13, borderRadius: 9, borderWidth: 1, borderColor: c.line2, backgroundColor: c.well },
  on: { backgroundColor: c.accent, borderColor: c.rim },
  personName: { flexShrink: 1, fontFamily: f.uiBold, fontSize: 15, color: c.text },
  seat: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
  seatNo: { fontFamily: f.num, fontSize: 17, lineHeight: 20, color: c.deep },
}));
