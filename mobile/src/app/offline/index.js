import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Check, ChevronRight, CircleHelp, Play, Plus, RotateCcw, Settings2, Smartphone, Trash2 } from 'lucide-react-native';
import { useLanguage } from '../../platform/language/TranslationProvider';
import Text from '../../lib/Text';
import { Avatar, Btn, Chip, Empty, Field, Header, Page, Panel, Row, Sheet, Spinner, Stepper, T } from '../../components/ui';
import { RoleChip } from '../../components/RoleCard';
import * as repo from '../../db/repo';
import { HowSheet } from '../../games/raja-rani/HowTo';
import { PALACE } from '../../games/raja-rani/theme';
import { IconBtn, Kit } from '../../kit';
import Fit from '../../lib/Fit';
import { localMeta, OFFLINE_CONFIG_KEY } from '../../lib/localMeta';
import { resumeGame, startGame } from '../../state/localGame';
import { useToast } from '../../state/toast';
import { money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { fail, success, tap } from '../../lib/haptics';
import { tr } from '../../platform/language';

const TIMERS = [0, 30, 45, 60];

/** Pass & Play home: pick who's playing, set the rounds and rules, or carry on with the game that is waiting. */
export default function OfflineHome() {
  useLanguage();
  const toast = useToast();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [players, setPlayers] = useState([]);
  const [active, setActive] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [picked, setPicked] = useState([]); // player ids, in seat order
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [how, setHow] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ps, act, saved] = await Promise.all([repo.listPlayers(), repo.activeGame(), repo.getSetting(OFFLINE_CONFIG_KEY)]);
      setPlayers(ps);
      setActive(act);
      setCfg((c) => c ?? saved ?? JSON.parse(JSON.stringify(localMeta.defaultConfig)));
      const lastPicked = await repo.getSetting('offline.lastPlayers', []);
      setPicked((cur) => (cur.length ? cur : lastPicked.filter((id) => ps.some((p) => p.id === id))));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoaded(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const updateCfg = (patch) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    repo.setSetting(OFFLINE_CONFIG_KEY, next).catch(() => {});
  };
  const maxSeats = cfg ? cfg.roles.filter((r) => r.enabled).length : 5;
  const toggle = (id) => {
    tap();
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= maxSeats ? cur : [...cur, id]));
  };
  const add = async () => {
    try {
      const p = await repo.addPlayer(name);
      setName('');
      await load();
      setPicked((cur) => (cur.includes(p.id) || cur.length >= maxSeats ? cur : [...cur, p.id]));
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const start = async () => {
    setBusy(true);
    try {
      const seated = picked.map((id) => players.find((p) => p.id === id)).filter(Boolean);
      if (active) await repo.dropGame(active.id); // starting over replaces the unfinished game
      await startGame(seated, cfg);
      await repo.setSetting('offline.lastPlayers', picked);
      success();
      router.push('/offline/play');
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const resume = async () => {
    const s = await resumeGame().catch(() => null);
    if (s) router.push('/offline/play');
    else toast(tr('raja.pp.lost'), 'error');
  };

  if (!loaded) return <Spinner />;
  if (error) {
    return (
      <Page header={<Header title={tr('common.pass')} />}>
        <Empty icon={Smartphone} title={tr('raja.pp.storage')}><T v="muted" style={{ textAlign: 'center' }}>{error}</T></Empty>
        <Btn title={tr('common.again')} icon={RotateCcw} onPress={load} />
      </Page>
    );
  }

  const enabledRoles = cfg.roles.filter((r) => r.enabled);
  return (
    <Page
      header={<Header title={tr('common.pass')} sub={tr('common.pass.sub')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} right={<Kit theme={PALACE}><IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setHow(true)} /></Kit>} />}
      footer={<Btn title={picked.length < 3 ? tr('common.pass.short', { n: 3 - picked.length }) : tr('raja.pp.start', { players: tr('common.players', { n: picked.length }) })} icon={Play} size="lg" loading={busy} disabled={picked.length < 3} onPress={start} />}
    >
      {active?.state && active.state.stage !== 'final' && (
        <Pressable onPress={resume} style={s.resume} accessibilityRole="button">
          <View style={s.resumeDot} />
          <View style={{ flex: 1 }}>
            <Text style={s.resumeTitle}>{tr('raja.pp.resume')}</Text>
            <T v="small">{tr('raja.pp.resume.text', { n: active.state.round?.number ?? 1, all: active.total_rounds, names: active.state.players.map((p) => p.username).join(', ') })}</T>
          </View>
          <ChevronRight size={20} color={C.text} />
        </Pressable>
      )}

      <Panel tone="royal">
        <T v="h2">{tr('common.pass.who')}</T>
        <T v="small" style={{ marginTop: 4 }}>{tr('common.pass.who.open', { min: 3, max: maxSeats })}</T>
        <View style={s.people}>
          {players.map((p) => {
            const seat = picked.indexOf(p.id);
            return (
              <Pressable key={p.id} onPress={() => toggle(p.id)} onLongPress={() => setEditing(p)} style={[s.person, seat >= 0 && s.personOn]} accessibilityRole="checkbox" accessibilityState={{ checked: seat >= 0 }}>
                {seat >= 0 ? <View style={s.seat}><Text style={s.seatText}>{seat + 1}</Text></View> : <Avatar name={p.name} size={22} />}
                <Fit style={[s.personName, seat >= 0 && { color: C.goldInk }]}>{p.name}</Fit>
              </Pressable>
            );
          })}
        </View>
        <Row style={{ marginTop: 10, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field placeholder={tr('common.pass.add')} value={name} onChangeText={setName} maxLength={20} autoCapitalize="words" returnKeyType="done" onSubmitEditing={add} />
          </View>
          <Btn title={tr('common.add')} icon={Plus} variant="violet" onPress={add} disabled={!name.trim()} />
        </Row>
        {players.length > 0 && <T v="small" style={{ marginTop: 6 }}>{tr('common.pass.hold')}</T>}
      </Panel>

      <Panel>
        <T v="h2" style={{ marginBottom: 10 }}>{tr('common.match')}</T>
        <Row style={s.line}>
          <T v="bold">{tr('raja.rounds')}</T>
          <Stepper value={cfg.rounds} min={1} max={localMeta.limits.maxRounds} label={tr('common.unit.rounds')} onChange={(v) => updateCfg({ rounds: v })} />
        </Row>
        <T v="bold" style={{ marginTop: 12, marginBottom: 8 }}>{tr('raja.pp.wrong')}</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {Object.entries(localMeta.rules).map(([id, r]) => <Chip key={id} label={tr(`raja.wrong.${id}`, undefined, r.label)} on={cfg.wrongGuessRule === id} onPress={() => updateCfg({ wrongGuessRule: id })} />)}
        </Row>
        <T v="small" style={{ marginTop: 6 }}>{tr(`raja.wrong.${cfg.wrongGuessRule}.text`, undefined, localMeta.rules[cfg.wrongGuessRule]?.description)}</T>
        <T v="bold" style={{ marginTop: 12, marginBottom: 8 }}>{tr('raja.cfg.timer')}</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {TIMERS.map((t) => <Chip key={t} label={t ? tr('common.sec', { n: t }) : tr('common.off')} on={cfg.turnSeconds === t} onPress={() => updateCfg({ turnSeconds: t })} />)}
        </Row>
        {cfg.turnSeconds > 0 && <T v="small" style={{ marginTop: 6 }}>{tr('raja.pp.late')}</T>}
        <View style={[s.roles]}>
          {enabledRoles.map((r) => (
            <View key={r.id} style={s.roleChip}><RoleChip role={r} small /><Text style={s.amount}>{money(r.amount)}</Text></View>
          ))}
        </View>
        <Btn title={tr('raja.cfg.roles')} icon={Settings2} variant="ghost" size="sm" onPress={() => router.push('/offline/settings')} />
      </Panel>

      <HowSheet open={how} onClose={() => setHow(false)} local />
      <EditPlayer player={editing} onClose={() => setEditing(null)} onChanged={() => { setPicked((cur) => cur.filter((id) => id !== editing?.id || players.some((p) => p.id === id))); load(); }} />
    </Page>
  );
}

function EditPlayer({ player, onClose, onChanged }) {
  const toast = useToast();
  const [value, setValue] = useState('');
  const [shownFor, setShownFor] = useState(null);
  if (player && shownFor !== player.id) {
    setShownFor(player.id);
    setValue(player.name);
  }
  const save = async () => {
    try {
      await repo.renamePlayer(player.id, value);
      onClose();
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const remove = async () => {
    try {
      await repo.deletePlayer(player.id);
      onClose();
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Sheet open={!!player} onClose={onClose} title={tr('raja.pp.edit')}>
      <Field label={tr('common.name')} value={value} onChangeText={setValue} maxLength={20} autoCapitalize="words" />
      <Row>
        <Btn title={tr('common.remove')} icon={Trash2} variant="ghost" flex onPress={remove} />
        <Btn title={tr('common.save')} icon={Check} flex disabled={!value.trim()} onPress={save} />
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  resume: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: 'rgba(20,60,50,0.55)', borderWidth: 1, borderColor: 'rgba(70,211,154,0.5)' },
  resumeDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.good },
  resumeTitle: { fontFamily: F.uiX, fontSize: 16, color: C.text },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: 6, paddingRight: 12, borderRadius: 20, backgroundColor: 'rgba(60,28,120,0.55)', borderWidth: 1, borderColor: C.line2, maxWidth: 170 },
  personOn: { backgroundColor: C.gold2, borderColor: '#ffe7a0' },
  personName: { fontFamily: F.uiBold, fontSize: 14.5, color: C.text, flexShrink: 1 },
  seat: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.goldInk, alignItems: 'center', justifyContent: 'center' },
  seatText: { fontFamily: F.num, fontSize: 14, color: C.gold2 },
  line: { justifyContent: 'space-between' },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 8 },
  roleChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, borderRadius: 99, backgroundColor: 'rgba(10,4,26,0.4)' },
  amount: { fontFamily: F.num, fontSize: 15, color: C.gold2 },
});
