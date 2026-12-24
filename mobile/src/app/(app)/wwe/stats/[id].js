import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowDownNarrowWide, ArrowUp, ChevronRight, Plus, SlidersHorizontal, Trash2, WifiOff } from 'lucide-react-native';
import { Btn, Chip, Empty, Field, Header, IconBtn, Page, Row, Sheet, Spinner, T, useKeyboardScroll } from '../../../../kit';
import { CardArt } from '../../../../games/wwe/Card';
import { statText } from '../../../../games/wwe/format';
import StatInput, { toText, toValue } from '../../../../games/wwe/StatInput';
import { useWwe } from '../../../../games/wwe/state';
import { ARENA } from '../../../../games/wwe/theme';
import { api } from '../../../../lib/api';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { c, f } = ARENA;
const inUnits = (a) => (a.format === 'feet' ? 'Feet and inches' : a.unit === '"' ? 'Inches' : a.unit || 'Number');

/**
 * The stats printed on a set's cards: which there are, which way each is compared, and (with ?stat=)
 * one stat's value on every card at once, for updating the rankings.
 */
export default function StatsScreen() {
  const { id, stat } = useLocalSearchParams();
  const [set, setSet] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); api(`/wwe/sets/${id}`).then((d) => setSet(d.set)).catch((e) => setError(e.message)); }, [id]);
  useFocusEffect(load);
  if (!set) return <Page header={<Header title="Stats" />}>{error ? <Empty icon={WifiOff} title="Can’t load the stats" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;
  const attr = stat && set.attributes.find((a) => a.key === stat);
  return attr ? <Values key={attr.key} set={set} attr={attr} /> : <Attributes set={set} setSet={setSet} />;
}

/* ---------- which stats */
function Attributes({ set, setSet }) {
  const { game } = useWwe();
  const toast = useToast();
  const [edit, setEdit] = useState(null); // { at, name, unit, better, format }; `at` is -1 for a new stat
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState('');
  const { min = 2, max = 8 } = game?.cardLimits?.attributes ?? {};
  const list = set.attributes;

  const save = async (what, attributes, done) => {
    setBusy(what);
    try {
      const d = await api(`/wwe/sets/${set.id}`, { method: 'PUT', body: { attributes } });
      setSet(d.set);
      success();
      done?.(d.set);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const submit = () => {
    const { at, ...next } = edit;
    if (at >= 0) return save('save', list.map((a, i) => (i === at ? { ...a, ...next } : a)), () => setEdit(null));
    // A new stat is blank on every card, so its values are what's needed next.
    return save('save', [...list, next], (d) => { setEdit(null); router.push(`/wwe/stats/${set.id}?stat=${d.attributes.at(-1).key}`); });
  };
  const up = (i) => save(`up${i}`, list.map((a, n) => (n === i - 1 ? list[i] : n === i ? list[i - 1] : a)));
  const close = () => { setEdit(null); setSure(false); };
  const values = (a) => () => { tap(); router.push(`/wwe/stats/${set.id}?stat=${a.key}`); };

  return (
    <Page
      header={<Header title="Stats" sub={set.name} />}
      footer={<Btn title="Add a stat" icon={Plus} disabled={list.length >= max} onPress={() => setEdit({ at: -1, name: '', unit: '', better: 'high', format: 'number' })} />}
    >
      <T v="muted">These are printed on every card in this set. Tap a stat to change its value on each wrestler.</T>
      {list.map((a, i) => (
        <View key={a.key} style={st.attr}>
          <Pressable onPress={values(a)} accessibilityRole="button" accessibilityLabel={`${a.name}: change the values`} style={({ pressed }) => [st.attrMain, pressed && { opacity: 0.7 }]}>
            <Text style={st.attrName} numberOfLines={1}>{a.name}</Text>
            <T v="small" numberOfLines={1}>{inUnits(a)}, {a.better === 'low' ? 'lowest wins' : 'highest wins'}</T>
          </Pressable>
          {i > 0 && <IconBtn icon={ArrowUp} size={40} label={`Move ${a.name} up`} disabled={!!busy} onPress={() => up(i)} />}
          <IconBtn icon={SlidersHorizontal} size={40} label={`${a.name} settings`} onPress={() => setEdit({ at: i, name: a.name, unit: a.unit, better: a.better, format: a.format })} />
          <Pressable onPress={values(a)} hitSlop={8} accessibilityElementsHidden importantForAccessibility="no"><ChevronRight size={20} color={c.faint} /></Pressable>
        </View>
      ))}
      {list.length >= max && <T v="small" style={{ textAlign: 'center' }}>A card has room for {max} stats.</T>}

      <Sheet open={!!edit && !sure} onClose={close} title={edit?.at >= 0 ? 'Change stat' : 'New stat'} scroll>
        {edit && (
          <>
            <Field label="Name" value={edit.name} onChangeText={(name) => setEdit((v) => ({ ...v, name }))} maxLength={14} placeholder="Titles won" autoCapitalize="words" />
            <T v="bold">Which value wins?</T>
            <Row gap={8}>
              <Chip label="Highest" on={edit.better === 'high'} onPress={() => setEdit((v) => ({ ...v, better: 'high' }))} />
              <Chip label="Lowest" on={edit.better === 'low'} onPress={() => setEdit((v) => ({ ...v, better: 'low' }))} />
            </Row>
            <T v="bold">Shown as</T>
            <Row gap={8}>
              <Chip label="Number" on={edit.format === 'number'} onPress={() => setEdit((v) => ({ ...v, format: 'number' }))} />
              <Chip label={'Height, like 6\'1"'} on={edit.format === 'feet'} onPress={() => setEdit((v) => ({ ...v, format: 'feet' }))} />
            </Row>
            {edit.format === 'number' && <Field label="Unit" value={edit.unit} onChangeText={(unit) => setEdit((v) => ({ ...v, unit }))} maxLength={6} placeholder="Optional, like lbs" autoCapitalize="none" autoCorrect={false} />}
            <Btn title={edit.at >= 0 ? 'Save stat' : 'Add stat'} size="lg" loading={busy === 'save'} disabled={!edit.name.trim()} onPress={submit} />
            {edit.at >= 0 && list.length > min && <Btn title="Remove from every card" icon={Trash2} variant="danger" onPress={() => setSure(true)} />}
          </>
        )}
      </Sheet>
      <Sheet open={sure} onClose={() => setSure(false)} title={`Remove ${edit?.name ?? ''}?`}>
        <T v="muted">Its value is deleted from all {set.list.length} cards. This can’t be undone.</T>
        <Row>
          <Btn title="Keep it" variant="second" flex onPress={() => setSure(false)} />
          <Btn title="Remove" variant="danger" flex loading={busy === 'remove'} onPress={() => save('remove', list.filter((_, i) => i !== edit.at), close)} />
        </Row>
      </Sheet>
    </Page>
  );
}

/* ---------- one stat on every card */
const best = (attr) => (a, b) => (a.v === null) - (b.v === null) || (attr.better === 'low' ? a.v - b.v : b.v - a.v) || a.at - b.at;

function Values({ set, attr }) {
  const toast = useToast();
  const scroller = useKeyboardScroll();
  const [text, setText] = useState(() => Object.fromEntries(set.list.map((x) => [x.id, toText(attr, x.stats[attr.key])])));
  const [order, setOrder] = useState(() => set.list.map((x, at) => ({ id: x.id, v: x.stats[attr.key] ?? null, at })).sort(best(attr)).map((x) => x.id));
  const [touched, setTouched] = useState([]); // cards in the order they were typed in, latest first
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  const cards = useMemo(() => new Map(set.list.map((x) => [x.id, x])), [set]);
  const changed = useMemo(() => {
    const out = {};
    for (const x of set.list) {
      const v = toValue(attr, text[x.id]);
      if (v !== (x.stats[attr.key] ?? null)) out[x.id] = v;
    }
    return out;
  }, [set, attr, text]);
  const dirty = Object.keys(changed).length > 0;
  const ranking = attr.better === 'low' && attr.format === 'number' && !attr.unit;

  const type = useCallback((id, patch) => {
    setText((t) => ({ ...t, [id]: { ...t[id], ...patch } }));
    setTouched((l) => (l[0] === id ? l : [id, ...l.filter((x) => x !== id)]));
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; setAsk(true); return true; });
    return () => sub.remove();
  }, [dirty]);

  /** Sorts by what has been typed and numbers the cards 1, 2, 3 …; a number just typed goes ahead of an older equal one. */
  const renumber = () => {
    const late = (id) => (touched.includes(id) ? touched.indexOf(id) : touched.length + order.indexOf(id));
    const next = order.map((id) => ({ id, v: toValue(attr, text[id]), at: late(id) })).sort(best(attr)).map((x) => x.id);
    setOrder(next);
    setText(Object.fromEntries(next.map((id, i) => [id, { a: String(i + 1), b: '' }])));
    setTouched([]);
  };
  const save = async () => {
    setBusy(true);
    try {
      await api(`/wwe/sets/${set.id}/stats/${attr.key}`, { method: 'PUT', body: { values: changed } });
      success();
      router.back();
      toast(`${attr.name} is updated`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <Page
      scroll={false}
      header={<Header title={attr.name} sub={`${set.name}, ${attr.better === 'low' ? 'lowest wins' : 'highest wins'}`} onBack={() => (dirty ? setAsk(true) : router.back())} />}
      footer={<Btn title="Save values" size="lg" loading={busy} disabled={!dirty} onPress={save} />}
    >
      <FlatList
        {...scroller}
        data={order}
        keyExtractor={String}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={14}
        windowSize={9}
        removeClippedSubviews={false}
        ListHeaderComponent={ranking && order.length > 1 ? (
          <View style={{ gap: 8, paddingBottom: 6 }}>
            <T v="muted">Type a wrestler’s new place, then put them in order. Everyone below moves down.</T>
            <Btn title={`Number them 1 to ${order.length}`} icon={ArrowDownNarrowWide} variant="second" size="sm" onPress={renumber} />
          </View>
        ) : null}
        ListEmptyComponent={<Empty icon={Plus} title="No wrestlers yet" text="Add cards to this set first." />}
        renderItem={({ item }) => <Line card={cards.get(item)} attr={attr} text={text[item]} onType={type} />}
      />
      <Sheet open={ask} onClose={() => setAsk(false)} title="Leave without saving?">
        <T v="muted">Your new values will be lost.</T>
        <Row>
          <Btn title="Keep editing" variant="second" flex onPress={() => setAsk(false)} />
          <Btn title="Leave" variant="danger" flex onPress={() => { setAsk(false); router.back(); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const Line = memo(function Line({ card, attr, text, onType }) {
  const was = card.stats[attr.key] ?? null;
  const changed = toValue(attr, text) !== was;
  return (
    <View style={[st.line, changed && { borderColor: c.gold }]}>
      <View style={{ width: 54, height: 46, borderRadius: 6, overflow: 'hidden', backgroundColor: '#101015' }}><CardArt photo={card.photo} art={card.art} small /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.lineName} numberOfLines={1}>{card.name}</Text>
        <T v="small" style={changed && { color: c.gold }}>{changed ? `Was ${was === null ? 'blank' : statText(attr, was)}` : card.enabled ? card.subtitle || ' ' : 'Switched off'}</T>
      </View>
      <View style={{ width: attr.format === 'feet' ? 124 : 92 }}><StatInput compact attr={attr} who={card.name} text={text} onChange={(patch) => onType(card.id, patch)} /></View>
      {!!attr.unit && attr.format !== 'feet' && attr.unit !== '"' && <T v="small" style={{ minWidth: 20 }}>{attr.unit}</T>}
    </View>
  );
});

const st = StyleSheet.create({
  attr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 11, borderRadius: 13, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  attrMain: { flex: 1, minWidth: 0, paddingVertical: 11, paddingLeft: 15 },
  attrName: { fontFamily: f.num, fontSize: 21, lineHeight: 25, color: c.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 7, borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  lineName: { fontFamily: f.display, fontSize: 18.5, lineHeight: 22, color: c.text, textTransform: 'uppercase' },
});
