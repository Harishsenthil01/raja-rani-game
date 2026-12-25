import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Check, CircleHelp, Play, Plus, RotateCcw, Smartphone, Trash2 } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Text from '../../../../lib/Text';
import { Avatar, Btn, Empty, Field, Header, IconBtn, Option, Page, Panel, Row, Sheet, Spinner, T } from '../../../../kit';
import Resume from '../../../../games/bingo/Resume';
import { MoreRules, Size, Timer } from '../../../../games/bingo/Rules';
import { HowSheet } from '../../../../games/bingo/Sheets';
import { GAME, localGame, settled, startMatch } from '../../../../games/bingo/local/match';
import { readRules, saveRules } from '../../../../games/bingo/local/rules';
import { INK, NOTE, PAPER } from '../../../../games/bingo/theme';
import * as repo from '../../../../db/repo';
import Fit from '../../../../lib/Fit';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';
import { tr } from '../../../../platform/language';

const { c, f } = PAPER;
const { minPlayers, maxPlayers, rules: RULES, modes: MODES } = localGame;
const LAST = 'bingo.pass.players';

/** Paper Bingo on one phone: who plays, the rules, a match to finish, and what was played here before. */
export default function PassHome() {
  useLanguage();
  const toast = useToast();
  const [data, setData] = useState(null); // { people, active, rules }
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
      const here = (ids) => ids.filter((id) => people.some((p) => p.id === id));
      setPicked((now) => here(now ?? last).slice(0, maxPlayers));
      setData({ people, active, rules });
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
      <Page header={<Header title={tr('common.pass')} />}>
        {error ? <Empty icon={Smartphone} title={tr('common.saved.closed')} text={error}><Btn title={tr('common.again')} icon={RotateCcw} variant="second" onPress={load} /></Empty> : <Spinner />}
      </Page>
    );
  }
  const { people, active, rules } = data;
  const short = minPlayers - picked.length;
  return (
    <Page
      header={<Header title={tr('common.pass')} sub={tr('common.pass.sub')} right={<IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setHow(true)} />} />}
      footer={<Btn title={short > 0 ? tr('common.pass.short', { n: short }) : rules.fill === 'each' ? tr('bingo.fill.go') : tr('common.pass.start', { n: picked.length })} icon={short > 0 ? undefined : Play} size="lg" disabled={short > 0} loading={busy} onPress={start} style={{ marginBottom: 5 }} />}
    >
      {active && <Resume title={tr('computer.resume')} text={tr('common.pass.resume', { round: active.state.match.round, names: active.state.players.map((p) => p.name).join(', ') })} onPress={() => router.push('/bingo/pass/play')} />}

      <Panel tone="strong">
        <View><T v="h2">{tr('common.pass.who')}</T><T v="small" style={{ color: INK }}>{tr('common.pass.who.text', { min: minPlayers, max: maxPlayers })}</T></View>
        {people.length > 0 && <View style={s.people}>{people.map((p) => <Person key={p.id} name={p.name} no={picked.indexOf(p.id) + 1} onPress={() => seat(p.id)} onLongPress={() => { tap(); setEditing(p); }} />)}</View>}
        <Row style={{ alignItems: 'flex-start', marginBottom: 4 }}>
          <View style={{ flex: 1 }}><Field placeholder={tr('common.pass.add')} value={name} onChangeText={setName} maxLength={20} autoCapitalize="words" returnKeyType="done" onSubmitEditing={add} submitBehavior="submit" /></View>
          <Btn title={tr('common.add')} icon={Plus} variant="second" disabled={!name.trim()} onPress={add} />
        </Row>
        {people.length > 0 && <T v="small" style={{ color: INK }}>{tr('common.pass.hold')}</T>}
      </Panel>

      <Panel>
        <Size value={rules} set={setRules} modes={MODES} />
        <View style={{ gap: 8, marginTop: 4 }}>
          <T v="bold">{tr('bingo.fill.who')}</T>
          {['all', 'each'].map((id) => <Option key={id} name={tr(`bingo.fill.${id}`)} desc={tr(`bingo.fill.${id}.text`)} on={(rules.fill ?? 'all') === id} onPress={() => setRules({ fill: id })} />)}
        </View>
      </Panel>

      <Panel>
        <Timer value={rules} set={setRules} local />
        <T v="small">{tr('common.pass.clock')}</T>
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
      accessibilityLabel={no ? tr('common.pass.number', { name, n: no }) : name}
      accessibilityHint={tr('common.pass.hold.short')}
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
      <Field label={tr('common.name')} value={value} onChangeText={setValue} maxLength={20} autoCapitalize="words" hint={tr('common.pass.names')} />
      <Row>
        <Btn title={tr('common.remove')} icon={Trash2} variant="danger" flex onPress={run(() => repo.deletePlayer(shown.id))} />
        <Btn title={tr('common.save')} icon={Check} flex disabled={!value.trim()} onPress={run(() => repo.renamePlayer(shown.id, value))} />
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
});
