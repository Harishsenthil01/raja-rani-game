import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ImagePlus, Trash2, WifiOff } from 'lucide-react-native';
import { TrumpCard } from '../../../../games/cricket/Card';
import { formatName, roleName } from '../../../../games/cricket/figures';
import { COUNTRIES, FORMATS, ROLES, TEAMS, readStat, writeStat } from '../../../../games/cricket/local/formats';
import { cardOf } from '../../../../games/cricket/local/players';
import { forgetPlayers } from '../../../../games/cricket/phone';
import { statName } from '../../../../games/wwe/labels';
import { pickPhoto } from '../../../../games/wwe/pickPhoto';
import { Btn, Chip, Empty, Field, Header, IconBtn, Page, Panel, Row, Sheet, Spinner, T, Toggle } from '../../../../kit';
import { api } from '../../../../lib/api';
import { fail, success } from '../../../../lib/haptics';
import { tr } from '../../../../platform/language';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { useToast } from '../../../../state/toast';

const EXAMPLE = { number: '9336', decimal: '40.41', score: '113*', bowling: '5/32' };
const NOTHING = { on: false, team: 'CSK', years: '', cups: '', text: {} };
/** One format's record as it is typed. */
const typed = (r, f) => (r ? { on: r.enabled, team: r.team ?? 'CSK', years: r.years ?? '', cups: (r.cups ?? []).join(', '), text: Object.fromEntries(f.attributes.map((a) => [a.key, writeStat(a, r.stats?.[a.key])])) } : NOTHING);

/** Add a cricketer, or change one. IPL and ODI figures are filled in apart. The cards at the top show every change as it's made. */
export default function PlayerEditor() {
  useLanguage();
  const { id } = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const [player, setPlayer] = useState(null); // as saved on the server; null for a new one
  const [admin, setAdmin] = useState(false);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null); // a photo chosen but not saved yet
  const [bare, setBare] = useState(false); // the uploaded photo is to be removed
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState(null); // 'leave' | 'delete'
  const [busy, setBusy] = useState('');
  const fresh = id === 'new';

  const load = useCallback(() => {
    setError('');
    const start = (p, is) => {
      setPlayer(p);
      setAdmin(is);
      setDraft({ name: p?.name ?? '', country: p?.country ?? 'India', role: p?.role ?? ROLES[0], enabled: p?.enabled ?? true, ...Object.fromEntries(FORMATS.map((f) => [f.key, p ? typed(p[f.key], f) : { ...NOTHING, on: f.key === 'ipl' }])) });
    };
    if (fresh) start(null, true);
    else api(`/cricket/players/${id}`).then((d) => start(d.player, d.admin)).catch((e) => setError(e.message));
  }, [id, fresh]);
  useEffect(load, [load]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; setAsk('leave'); return true; });
    return () => sub.remove();
  }, [dirty]);

  const title = fresh ? tr('cricket.player.new') : tr('cricket.player.edit');
  if (!draft) return <Page header={<Header title={title} />}>{error ? <Empty icon={WifiOff} title={tr('cricket.player.failed')} text={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const change = (patch) => { setDirty(true); setDraft((d) => ({ ...d, ...patch })); };
  const record = (key, patch) => change({ [key]: { ...draft[key], ...patch } });
  const wrong = (f, a) => draft[f.key].on && readStat(a, draft[f.key].text[a.key]) === undefined;
  const unreadable = FORMATS.some((f) => f.attributes.some((a) => wrong(f, a)));
  const upload = bare ? null : player?.upload;
  const has = Boolean(file || upload);
  const look = (f) => {
    const r = draft[f.key];
    const stats = Object.fromEntries(f.attributes.map((a) => [a.key, readStat(a, r.text[a.key]) ?? null]));
    return cardOf({ id: player?.id ?? 'new', no: player?.no ?? 1001, name: draft.name.trim() || tr('common.name'), country: draft.country, role: draft.role, photo: player?.photo, upload, [f.key]: { ...r, cups: r.cups.match(/\d{4}/g)?.map(Number) ?? [], stats } }, f.key);
  };

  const choose = async () => {
    setBusy('photo');
    try {
      const picked = await pickPhoto(400 * 1024);
      if (picked) { setFile(picked); setDirty(true); }
    } catch (e) {
      fail();
      toast(e.message || tr('wwe.edit.photo.failed'), 'error');
    } finally {
      setBusy('');
    }
  };
  /** Takes away the photo on show: the chosen one, then the uploaded one. A player of the game keeps the photo of the app. */
  const clear = () => { setDirty(true); if (file) setFile(null); else setBare(true); };

  const save = async () => {
    setBusy('save');
    let now = player;
    try {
      const body = { name: draft.name, country: draft.country, role: draft.role, enabled: draft.enabled };
      for (const f of FORMATS) {
        const r = draft[f.key];
        if (r.on) body[f.key] = { team: r.team, years: r.years, cups: r.cups.match(/\d{4}/g) ?? [], stats: r.text, enabled: true };
        else if (player?.[f.key]) body[f.key] = { enabled: false };
      }
      now = (await (player ? api(`/cricket/players/${player.id}`, { method: 'PUT', body }) : api('/cricket/players', { method: 'POST', body }))).player;
      setPlayer(now); // from here on it exists, so trying again changes it instead of adding a second one
      if (file) await api(`/cricket/players/${now.id}/photo`, { method: 'PUT', raw: { bytes: file.bytes, type: file.type }, timeout: 60000 });
      else if (bare && now.upload) await api(`/cricket/players/${now.id}/photo`, { method: 'DELETE' });
      forgetPlayers();
      success();
      toast(tr('cricket.player.saved', { name: now.name }), 'success');
      router.back();
    } catch (e) {
      fail();
      toast(now !== player && file ? tr('wwe.edit.photo.half', { why: e.message }) : e.message, 'error');
      setBusy('');
    }
  };
  const remove = async () => {
    setBusy('delete');
    try {
      await api(`/cricket/players/${player.id}`, { method: 'DELETE' });
      forgetPlayers();
      success();
      setAsk(null);
      router.back();
      toast(tr('wwe.edit.removed', { name: player.name }));
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy('');
    }
  };

  const shown = FORMATS.filter((f) => draft[f.key].on);
  const w = Math.min((width - 32 - 12) / Math.max(1.6, shown.length), 230);
  const cards = shown.length > 0 && <Row gap={12} style={{ justifyContent: 'center' }}>{shown.map((f) => <TrumpCard key={f.key} card={look(f)} attributes={f.attributes} width={w} uri={file?.uri} />)}</Row>;
  if (!admin) return <Page header={<Header title={draft.name} sub={tr('cricket.player.cards')} />}>{cards}</Page>;
  return (
    <Page
      header={<Header title={title} sub={player ? player.name : undefined} onBack={() => (dirty ? setAsk('leave') : router.back())} right={player && !player.original && <IconBtn icon={Trash2} label={tr('cricket.player.delete')} onPress={() => setAsk('delete')} />} />}
      footer={<Btn title={tr('cricket.player.save')} size="lg" loading={busy === 'save'} disabled={draft.name.trim().length < 2 || !shown.length || unreadable || busy === 'photo'} onPress={save} />}
    >
      {cards}
      <Row>
        <Btn title={has ? tr('wwe.edit.photo.change') : tr('wwe.edit.photo.add')} icon={ImagePlus} variant="second" flex loading={busy === 'photo'} onPress={choose} />
        {has && <Btn title={tr('common.remove')} icon={Trash2} variant="ghost" label={tr('wwe.edit.photo.remove')} onPress={clear} />}
      </Row>

      <Panel>
        <Field label={tr('common.name')} value={draft.name} onChangeText={(name) => change({ name })} maxLength={28} placeholder={tr('cricket.player.name.example')} autoCapitalize="words" />
        <Choice label={tr('cricket.player.role')} options={ROLES} name={roleName} value={draft.role} onChange={(role) => change({ role })} />
        <Choice label={tr('cricket.player.country')} options={COUNTRIES} value={draft.country} onChange={(country) => change({ country })} />
        <Row style={s.line}>
          <View style={{ flex: 1 }}><T v="bold">{tr('cricket.player.on')}</T><T v="small">{tr('cricket.player.on.text')}</T></View>
          <Toggle label={tr('cricket.player.on')} value={draft.enabled} onChange={(enabled) => change({ enabled })} />
        </Row>
      </Panel>

      {FORMATS.map((f) => {
        const r = draft[f.key];
        const plays = tr('cricket.player.plays', { format: formatName(f.key, true) });
        return (
          <Panel key={f.key}>
            <Row>
              <View style={{ flex: 1 }}><T v="h2">{plays}</T><T v="small">{tr('cricket.player.plays.text')}</T></View>
              <Toggle label={plays} value={r.on} onChange={(on) => record(f.key, { on })} />
            </Row>
            {r.on && (
              <>
                {f.key === 'ipl' && <Choice label={tr('cricket.player.team')} options={Object.keys(TEAMS)} value={r.team} onChange={(team) => record(f.key, { team })} />}
                <Row style={{ alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}><Field label={tr('cricket.player.years')} value={r.years} onChangeText={(years) => record(f.key, { years })} maxLength={11} placeholder="2008–2026" keyboardType="numbers-and-punctuation" /></View>
                  {f.key === 'odi' && <View style={{ flex: 1 }}><Field label={tr('cricket.player.cups')} value={r.cups} onChangeText={(cups) => record(f.key, { cups })} maxLength={40} placeholder="1983, 2011" keyboardType="numbers-and-punctuation" /></View>}
                </Row>
                <View><T v="bold">{tr('cricket.player.figures')}</T><T v="small">{tr('cricket.player.figures.text')}</T></View>
                <View style={s.figures}>
                  {f.attributes.map((a) => (
                    <View key={a.key} style={s.figure}>
                      <Field
                        label={statName(a)} value={r.text[a.key] ?? ''} onChangeText={(text) => record(f.key, { text: { ...r.text, [a.key]: text } })} placeholder="N/A" maxLength={8}
                        keyboardType={a.format === 'score' || a.format === 'bowling' ? 'numbers-and-punctuation' : 'decimal-pad'} error={wrong(f, a) ? tr('server.cricket.read', { stat: statName(a), example: EXAMPLE[a.format] }) : undefined}
                      />
                    </View>
                  ))}
                </View>
              </>
            )}
          </Panel>
        );
      })}
      <T v="small" style={{ textAlign: 'center' }}>{tr('cricket.player.running')}</T>

      <Sheet open={ask === 'leave'} onClose={() => setAsk(null)} title={tr('wwe.ask.unsaved')}>
        <T v="muted">{tr('wwe.ask.unsaved.card')}</T>
        <Row>
          <Btn title={tr('wwe.ask.editing')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('common.leave')} variant="danger" flex onPress={() => { setAsk(null); router.back(); }} />
        </Row>
      </Sheet>
      <Sheet open={ask === 'delete'} onClose={() => setAsk(null)} title={tr('wwe.ask.delete', { name: player?.name ?? '' })}>
        <T v="muted">{tr('cricket.player.delete.text')}</T>
        <Row>
          <Btn title={tr('wwe.ask.keep')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('wwe.delete')} variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}

function Choice({ label, options, name = (x) => x, value, onChange }) {
  return (
    <View style={{ gap: 7 }}>
      <T v="bold" style={{ fontSize: 13.5 }}>{label}</T>
      <View style={s.choice}>{options.map((o) => <Chip key={o} label={name(o)} on={o === value} onPress={() => onChange(o)} />)}</View>
    </View>
  );
}

const s = StyleSheet.create({
  line: { paddingTop: 4 },
  choice: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  figure: { flexBasis: '46%', flexGrow: 1 },
});
