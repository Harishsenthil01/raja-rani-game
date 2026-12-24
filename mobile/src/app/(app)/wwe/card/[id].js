import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ImagePlus, Trash2, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Field, Header, IconBtn, Page, Panel, Row, Sheet, Spinner, T, Toggle } from '../../../../kit';
import { CardArt, TrumpCard } from '../../../../games/wwe/Card';
import { pickPhoto } from '../../../../games/wwe/pickPhoto';
import StatInput, { toText, toValue } from '../../../../games/wwe/StatInput';
import { useWwe } from '../../../../games/wwe/state';
import { ARENA } from '../../../../games/wwe/theme';
import { api } from '../../../../lib/api';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { c } = ARENA;
const TONES = ['#1f6fd6', '#1583c7', '#27466b', '#4a2c7a', '#5a2fa0', '#b0307e', '#a3161f', '#c21f34', '#b8451d', '#c77a12', '#7a5a34', '#3f6b3a', '#596b2c', '#5b6470'];
const ACCENTS = ['#ffb52e', '#ff8a1f', '#e63327', '#ffe07a', '#d9f08a', '#5dffb0', '#8fe3ff', '#c9b8ff', '#ffb0f0', '#f3f3f7'];

/** Add a wrestler, or edit one that was added. The card at the top shows every change as it's made. */
export default function CardEditor() {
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
      if (id !== 'new' && !found) return setError('This card isn’t in the set any more.');
      if (found?.original) return setError('This is one of the original cards. They can’t be changed.');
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
  if (!draft) return <Page header={<Header title={id === 'new' ? 'New wrestler' : 'Edit card'} />}>{error ? <Empty icon={WifiOff} title="Can’t open this card" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const saved = bare ? null : card?.photo;
  const hasPhoto = Boolean(file || saved);
  const preview = { id: card?.id ?? 'new', no: card?.no ?? (set.list.at(-1)?.no ?? 0) + 1, name: draft.name || 'Name', subtitle: draft.subtitle, stats, art: draft.art, photo: saved };

  const choose = async () => {
    setBusy('photo');
    try {
      const picked = await pickPhoto(game?.cardLimits?.photoBytes ?? 400 * 1024);
      if (picked) { setFile(picked); setDirty(true); }
    } catch (e) {
      fail();
      toast(e.message || 'That photo couldn’t be opened.', 'error');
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
      toast(now !== card && file ? `The card is saved, but not the photo. ${e.message}` : e.message, 'error');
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
      toast(`${card.name} is removed`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy('');
    }
  };

  const w = Math.min(width * 0.6, 270);
  return (
    <Page
      header={<Header title={id === 'new' ? 'New wrestler' : 'Edit card'} sub={set.name} onBack={leave} right={card && <IconBtn icon={Trash2} label="Delete this card" onPress={() => setAsk('delete')} />} />}
      footer={<Btn title={card ? 'Save card' : 'Add card'} size="lg" loading={busy === 'save'} disabled={draft.name.trim().length < 2 || busy === 'photo'} onPress={save} />}
    >
      <View style={{ alignItems: 'center' }}><TrumpCard card={preview} attributes={set.attributes} width={w} uri={file?.uri} /></View>

      <Row>
        <Btn title={hasPhoto ? 'Change photo' : 'Add a photo'} icon={ImagePlus} variant="second" flex loading={busy === 'photo'} onPress={choose} />
        {hasPhoto && <Btn title="Remove" icon={Trash2} variant="ghost" label="Remove the photo" onPress={clear} />}
      </Row>

      {!hasPhoto && (
        <Panel>
          <T v="h2">Drawn picture</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -4 }}>
            {(game?.looks ?? []).map((look) => (
              <Pressable key={look} onPress={() => { tap(); art({ look }); }} accessibilityRole="radio" accessibilityState={{ selected: draft.art.look === look }} accessibilityLabel={look} style={{ width: 74, height: 62, borderRadius: 9, overflow: 'hidden', borderWidth: 2.5, borderColor: draft.art.look === look ? c.gold : 'transparent' }}>
                <CardArt art={{ ...draft.art, look }} />
              </Pressable>
            ))}
          </ScrollView>
          <Swatches label="Main colour" colors={TONES} value={draft.art.tone} onChange={(tone) => art({ tone })} />
          <Swatches label="Highlight" colors={ACCENTS} value={draft.art.accent} onChange={(accent) => art({ accent })} />
        </Panel>
      )}

      <Panel>
        <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} maxLength={28} placeholder="S. Michaels" autoCapitalize="words" />
        <Field label="Nickname" value={draft.subtitle} onChangeText={(subtitle) => change({ subtitle })} maxLength={36} placeholder="The Heartbreak Kid" autoCapitalize="words" />
      </Panel>

      <Panel>
        <T v="h2">Stats</T>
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
          <View style={{ flex: 1 }}><T v="bold">In the deck</T><T v="small">Switched off, this card stays here but isn’t dealt.</T></View>
          <Toggle label="In the deck" value={draft.enabled} onChange={(enabled) => change({ enabled })} />
        </Row>
      </Panel>

      <Sheet open={ask === 'leave'} onClose={() => setAsk(null)} title="Leave without saving?">
        <T v="muted">Your changes to this card will be lost.</T>
        <Row>
          <Btn title="Keep editing" variant="second" flex onPress={() => setAsk(null)} />
          <Btn title="Leave" variant="danger" flex onPress={() => { setAsk(null); router.back(); }} />
        </Row>
      </Sheet>
      <Sheet open={ask === 'delete'} onClose={() => setAsk(null)} title={`Delete ${card?.name ?? 'card'}?`}>
        <T v="muted">The card and its photo are removed from {set.name}. This can’t be undone.</T>
        <Row>
          <Btn title="Keep it" variant="second" flex onPress={() => setAsk(null)} />
          <Btn title="Delete" variant="danger" flex loading={busy === 'delete'} onPress={remove} />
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
