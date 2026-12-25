import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ImagePlus, Trash2, WifiOff } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Btn, Empty, Field, Header, IconBtn, Page, Panel, Row, Sheet, Spinner, T, Toggle } from '../../../../kit';
import { CardArt, TrumpCard } from '../../../../games/wwe/Card';
import { pickPhoto } from '../../../../games/wwe/pickPhoto';
import StatInput, { toText, toValue } from '../../../../games/wwe/StatInput';
import { useWwe } from '../../../../games/wwe/state';
import { ARENA } from '../../../../games/wwe/theme';
import { api } from '../../../../lib/api';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';
import { tr } from '../../../../platform/language';

const { c } = ARENA;
const TONES = ['#1f6fd6', '#1583c7', '#27466b', '#4a2c7a', '#5a2fa0', '#b0307e', '#a3161f', '#c21f34', '#b8451d', '#c77a12', '#7a5a34', '#3f6b3a', '#596b2c', '#5b6470'];
const ACCENTS = ['#ffb52e', '#ff8a1f', '#e63327', '#ffe07a', '#d9f08a', '#5dffb0', '#8fe3ff', '#c9b8ff', '#ffb0f0', '#f3f3f7'];

/** Add a wrestler, or edit one that was added. The card at the top shows every change as it's made. */
export default function CardEditor() {
  useLanguage();
  const { id, set: setId } = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const { game } = useWwe();
  const toast = useToast();
  const [set, setSet] = useState(null);
  const [card, setCard] = useState(null); // as saved on the server; null for a new one
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [file, setFile] = useState(null); // a photo chosen but not saved yet
  const [bare, setBare] = useState(false); // the saved photo is to be removed
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState(null); // 'leave' | 'delete'
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    api(`/wwe/sets/${setId}`).then(({ set: s }) => {
      const found = id === 'new' ? null : s.list.find((x) => String(x.id) === id);
      if (id !== 'new' && !found) return setError(tr('wwe.edit.gone'));
      if (found?.original) return setError(tr('wwe.edit.fixed'));
      setSet(s);
      setCard(found);
      setDraft({
        name: found?.name ?? '',
        subtitle: found?.subtitle ?? '',
        enabled: found?.enabled ?? true,
        art: found?.art ?? { look: 'short', tone: TONES[s.list.length % TONES.length], accent: ACCENTS[0] },
        text: Object.fromEntries(s.attributes.map((a) => [a.key, toText(a, found?.stats?.[a.key])])),
      });
      return undefined;
    }).catch((e) => setError(e.message));
  }, [id, setId]);
  useEffect(load, [load]);

  const change = (patch) => { setDirty(true); setDraft((d) => ({ ...d, ...patch })); };
  const art = (patch) => change({ art: { ...draft.art, ...patch } });
  const leave = () => (dirty ? setAsk('leave') : router.back());
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; setAsk('leave'); return true; });
    return () => sub.remove();
  }, [dirty]);

  const stats = useMemo(() => (draft ? Object.fromEntries(set.attributes.map((a) => [a.key, toValue(a, draft.text[a.key])])) : {}), [draft, set]);
  if (!draft) return <Page header={<Header title={id === 'new' ? tr('wwe.edit.new') : tr('wwe.edit.title')} />}>{error ? <Empty icon={WifiOff} title={tr('wwe.edit.failed')} text={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const saved = bare ? null : card?.photo;
  const hasPhoto = Boolean(file || saved);
  const preview = { id: card?.id ?? 'new', no: card?.no ?? (set.list.at(-1)?.no ?? 0) + 1, name: draft.name || tr('common.name'), subtitle: draft.subtitle, stats, art: draft.art, photo: saved };

  const choose = async () => {
    setBusy('photo');
    try {
      const picked = await pickPhoto(game?.cardLimits?.photoBytes ?? 400 * 1024);
      if (picked) { setFile(picked); setDirty(true); }
    } catch (e) {
      fail();
      toast(e.message || tr('wwe.edit.photo.failed'), 'error');
    } finally {
      setBusy('');
    }
  };
  /** Takes away the photo on show: the chosen one, then the saved one. */
  const clear = () => {
    setDirty(true);
    if (file) setFile(null);
    else setBare(true);
  };

  const save = async () => {
    setBusy('save');
    let now = card;
    try {
      const body = { name: draft.name, subtitle: draft.subtitle, stats, enabled: draft.enabled, art: draft.art };
      now = (await (card ? api(`/wwe/cards/${card.id}`, { method: 'PUT', body }) : api(`/wwe/sets/${setId}/cards`, { method: 'POST', body }))).card;
      setCard(now); // from here on it exists, so trying again changes it instead of adding a second one
      if (file) await api(`/wwe/cards/${now.id}/photo`, { method: 'PUT', raw: { bytes: file.bytes, type: file.type }, timeout: 60000 });
      else if (bare && now.photo) await api(`/wwe/cards/${now.id}/photo`, { method: 'DELETE' });
      success();
      router.back();
    } catch (e) {
      fail();
      toast(now !== card && file ? tr('wwe.edit.photo.half', { why: e.message }) : e.message, 'error');
      setBusy('');
    }
  };
  const remove = async () => {
    setBusy('delete');
    try {
      await api(`/wwe/cards/${card.id}`, { method: 'DELETE' });
      success();
      setAsk(null);
      router.back();
      toast(tr('wwe.edit.removed', { name: card.name }));
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy('');
    }
  };

  const w = Math.min(width * 0.6, 270);
  return (
    <Page
      header={<Header title={id === 'new' ? tr('wwe.edit.new') : tr('wwe.edit.title')} sub={set.name} onBack={leave} right={card && <IconBtn icon={Trash2} label={tr('wwe.edit.delete')} onPress={() => setAsk('delete')} />} />}
      footer={<Btn title={card ? tr('wwe.edit.save') : tr('wwe.edit.add')} size="lg" loading={busy === 'save'} disabled={draft.name.trim().length < 2 || busy === 'photo'} onPress={save} />}
    >
      <View style={{ alignItems: 'center' }}><TrumpCard card={preview} attributes={set.attributes} width={w} uri={file?.uri} /></View>

      <Row>
        <Btn title={hasPhoto ? tr('wwe.edit.photo.change') : tr('wwe.edit.photo.add')} icon={ImagePlus} variant="second" flex loading={busy === 'photo'} onPress={choose} />
        {hasPhoto && <Btn title={tr('common.remove')} icon={Trash2} variant="ghost" label={tr('wwe.edit.photo.remove')} onPress={clear} />}
      </Row>

      {!hasPhoto && (
        <Panel>
          <T v="h2">{tr('wwe.edit.drawn')}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -4 }}>
            {(game?.looks ?? []).map((look) => (
              <Pressable key={look} onPress={() => { tap(); art({ look }); }} accessibilityRole="radio" accessibilityState={{ selected: draft.art.look === look }} accessibilityLabel={look} style={{ width: 74, height: 62, borderRadius: 9, overflow: 'hidden', borderWidth: 2.5, borderColor: draft.art.look === look ? c.gold : 'transparent' }}>
                <CardArt art={{ ...draft.art, look }} />
              </Pressable>
            ))}
          </ScrollView>
          <Swatches label={tr('wwe.edit.colour1')} colors={TONES} value={draft.art.tone} onChange={(tone) => art({ tone })} />
          <Swatches label={tr('wwe.edit.colour2')} colors={ACCENTS} value={draft.art.accent} onChange={(accent) => art({ accent })} />
        </Panel>
      )}

      <Panel>
        <Field label={tr('common.name')} value={draft.name} onChangeText={(name) => change({ name })} maxLength={28} placeholder="S. Michaels" autoCapitalize="words" />
        <Field label={tr('wwe.edit.nick')} value={draft.subtitle} onChangeText={(subtitle) => change({ subtitle })} maxLength={36} placeholder="The Heartbreak Kid" autoCapitalize="words" />
      </Panel>

      <Panel>
        <T v="h2">{tr('wwe.one.stats')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {set.attributes.map((a) => (
            <View key={a.key} style={{ flexBasis: '46%', flexGrow: 1 }}>
              <StatInput attr={a} text={draft.text[a.key]} onChange={(patch) => change({ text: { ...draft.text, [a.key]: { ...draft.text[a.key], ...patch } } })} />
            </View>
          ))}
        </View>
      </Panel>

      <Panel>
        <Row>
          <View style={{ flex: 1 }}><T v="bold">{tr('wwe.edit.inDeck')}</T><T v="small">{tr('wwe.edit.inDeck.text')}</T></View>
          <Toggle label={tr('wwe.edit.inDeck')} value={draft.enabled} onChange={(enabled) => change({ enabled })} />
        </Row>
      </Panel>

      <Sheet open={ask === 'leave'} onClose={() => setAsk(null)} title={tr('wwe.ask.unsaved')}>
        <T v="muted">{tr('wwe.ask.unsaved.card')}</T>
        <Row>
          <Btn title={tr('wwe.ask.editing')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('common.leave')} variant="danger" flex onPress={() => { setAsk(null); router.back(); }} />
        </Row>
      </Sheet>
      <Sheet open={ask === 'delete'} onClose={() => setAsk(null)} title={tr('wwe.ask.delete', { name: card?.name ?? 'card' })}>
        <T v="muted">{tr('wwe.edit.delete.text', { set: set.name })}</T>
        <Row>
          <Btn title={tr('wwe.ask.keep')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('wwe.delete')} variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}

function Swatches({ label, colors, value, onChange }) {
  const all = !value || colors.includes(value) ? colors : [value, ...colors];
  return (
    <View style={{ gap: 8 }}>
      <T v="bold" style={{ fontSize: 13.5, color: c.muted }}>{label}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        {all.map((x, i) => <Pressable key={x} onPress={() => { tap(); onChange(x); }} accessibilityRole="radio" accessibilityState={{ selected: value === x }} accessibilityLabel={`${label} ${i + 1}`} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: x, borderWidth: value === x ? 3 : 1, borderColor: value === x ? '#ffffff' : c.line2 }} />)}
      </View>
    </View>
  );
}
