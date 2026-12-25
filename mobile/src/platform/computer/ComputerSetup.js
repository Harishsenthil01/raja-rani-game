/** Before a match against the computer: how many, how good, and the rules. The same page for every game, in its own look. */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Bot, CircleHelp, Play, RotateCcw } from 'lucide-react-native';
import { Avatar, Btn, Chip, Empty, Header, IconBtn, Option, Page, Panel, Spinner, T, useKit } from '../../kit';
import * as repo from '../../db/repo';
import { Lines } from '../../lib/Line';
import { fail, success } from '../../lib/haptics';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { tr } from '../language';
import { useLanguage } from '../language/TranslationProvider';
import { usePrefs } from '../settings/preferences';
import { LEVELS } from './AIDifficultyManager';
import { cleanSetup, seatsFor } from './AIPlayerConfiguration';
import { createComputers } from './AIPlayerFactory';
import { Company, Robot, facesOf } from './Robot';

/**
 * solo       the match host of the game (soloMatch.js)
 * base       this page's address: the table is at /play under it
 * standard   the game's usual rules
 * Rules      { value, set, players, tell }: the game's own choices, as panels. `tell` is for what isn't a rule,
 *            such as a sheet that is filled in: tell({ ready, … }). Until it is ready nobody can start, and the
 *            rest goes to solo.start().
 * First      { value, set }: a choice that comes before all others, such as the format of the cards
 * HowSheet   { open, onClose }
 * Resume     { title, text, onPress }: how the game shows something that waits
 * prepare    async (rules) → more for solo.start(), such as a deck
 */
export default function ComputerSetup({ solo, base, standard, First, Rules, HowSheet, Resume, prepare }) {
  const k = useKit();
  const toast = useToast();
  const { user } = useAuth();
  const { level: usual, speed } = usePrefs();
  useLanguage();
  const { game } = solo;
  const { min, max } = seatsFor(game);
  const KEY = `solo.${game.id}`;
  const [company] = useState(() => createComputers(max)); // whoever is shown here also sits at the table
  const [data, setData] = useState(null); // { setup, rules, active, record }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [how, setHow] = useState(false);
  const [{ ready, ...own }, tell] = useState({ ready: true });

  const load = useCallback(async () => {
    try {
      await solo.settled(); // a match that was just played may still be saving
      const [saved, active, record] = await Promise.all([repo.getSetting(KEY), repo.activeSolo(user.id, game.id), repo.soloRecord(user.id, game.id)]);
      setData({ setup: cleanSetup(saved, game, usual), rules: { ...standard, ...saved?.rules }, active, record });
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [solo, game, KEY, user.id, usual, standard]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!data) {
    return (
      <Page header={<Header title={tr('computer.mode.solo')} />}>
        {error ? <Empty icon={Bot} title={tr('common.saved.closed')} text={error}><Btn title={tr('common.again')} icon={RotateCcw} variant="second" onPress={load} /></Empty> : <Spinner />}
      </Page>
    );
  }
  const { setup, rules, active, record } = data;
  const { count, level } = setup;
  const keep = (next) => {
    setData({ ...data, ...next });
    const { count: n, level: l } = next.setup ?? setup;
    repo.setSetting(KEY, { count: n, level: l, rules: next.rules ?? rules }).catch(() => {});
  };
  const set = (patch) => keep({ rules: { ...rules, ...patch } });
  const start = async () => {
    setBusy(true);
    try {
      await solo.start({ owner: { id: user.id, name: user.username }, company: company.slice(0, count), level, rules, speed, ...(await prepare?.(rules)), ...own });
      success();
      router.push(`${base}/play`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const many = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const rows = many.length > 7 ? [many.slice(0, Math.ceil(many.length / 2)), many.slice(Math.ceil(many.length / 2))] : [many];
  const small = count > 5;
  return (
    <Page
      header={<Header title={tr('computer.mode.solo')} sub={tr('computer.setup.sub')} right={<IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setHow(true)} />} />}
      footer={<Btn title={tr('computer.setup.start')} icon={Play} size="lg" disabled={!ready} loading={busy} onPress={start} style={{ marginBottom: 5 }} />}
    >
      {active && <Resume title={tr('computer.resume')} text={tr('computer.resume.text', { level: tr(`computer.level.${active.state.level}`), n: active.state.players.length - 1 })} onPress={() => router.push(`${base}/play`)} />}

      {First && <First value={rules} set={set} />}

      <Panel tone="strong">
        <T v="h2">{tr('computer.setup.many')}</T>
        <View style={{ gap: 7 }}>{rows.map((row) => <View key={row[0]} style={s.chips}>{row.map((n) => <Chip even key={n} label={String(n)} on={count === n} onPress={() => keep({ setup: { ...setup, count: n } })} />)}</View>)}</View>
        <View style={s.company}>
          <Face name={user.username} size={small ? 40 : 48} label={tr('common.you')}><Avatar name={user.username} size={small ? 40 : 48} ring={k.c.accent} /></Face>
          {company.slice(0, count).map((p) => <Face key={p.id} size={small ? 40 : 48} label={p.name}><Robot hue={p.hue} size={small ? 40 : 48} /></Face>)}
        </View>
        <T v="small">{tr('computer.setup.total', { n: count, total: count + 1 })}</T>
      </Panel>

      <Panel>
        <T v="h2">{tr('computer.setup.level')}</T>
        <View style={{ gap: 8 }}>
          {LEVELS.map(({ id }) => <Option key={id} name={tr(`computer.level.${id}`)} desc={tr(`computer.level.${id}.text`)} on={level === id} onPress={() => keep({ setup: { ...setup, level: id } })} right={record[id] && <T v="small" style={{ textAlign: 'right', maxWidth: 74 }}>{tr('computer.record.won', { won: record[id].won, n: record[id].played })}</T>} />)}
        </View>
        <T v="small">{tr('computer.setup.fair')}</T>
      </Panel>

      <Rules value={rules} set={set} players={count + 1} tell={tell} />

      <HowSheet open={how} onClose={() => setHow(false)} solo />
    </Page>
  );
}

/** Who won a past match, from the player's side. */
function Face({ size, label, children }) {
  const k = useKit();
  return (
    <View style={{ width: size + 18, alignItems: 'center', gap: 3 }}>
      {children}
      <Lines style={{ width: '100%', textAlign: 'center', fontFamily: k.f.uiBold, fontSize: 11.5, lineHeight: 15, color: k.c.text }} min={0.7}>{label}</Lines>
    </View>
  );
}

/** For a page outside the table, such as the scoreboard: there the computers have their own faces too. */
export function WithCompany({ players, children }) {
  const [value] = useState(() => ({ faces: facesOf(players), thinking: null }));
  return <Company value={value}>{children}</Company>;
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 7 },
  company: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 3, rowGap: 9, paddingTop: 4 },
});
