import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, ListOrdered, Pencil, Plus, Trash2, WifiOff, X } from 'lucide-react-native';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Text from '../../../../lib/Text';
import { Btn, Chip, Empty, Field, Header, IconBtn, Page, Row, Sheet, Spinner, T } from '../../../../kit';
import CardGrid from '../../../../games/wwe/CardGrid';
import { CreditsButton } from '../../../../games/wwe/CreditsPage';
import Viewer from '../../../../games/wwe/Viewer';
import { ARENA } from '../../../../games/wwe/theme';
import { api } from '../../../../lib/api';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';
import { tr } from '../../../../platform/language';

const { c, f } = ARENA;

/**
 * The cards of one set. The original cards can only be looked at. In a set of your own you add new ones,
 * tap those to edit them, and switch any card in or out of the deck.
 */
export default function SetScreen() {
  useLanguage();
  const { id } = useLocalSearchParams();
  const toast = useToast();
  const [set, setSet] = useState(null);
  const [error, setError] = useState('');
  const [deck, setDeck] = useState(false); // choosing which cards are in the deck
  const [find, setFind] = useState('');
  const [view, setView] = useState(null);
  const [info, setInfo] = useState(null); // { name, description } while they're being edited
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => { setError(''); api(`/wwe/sets/${id}`).then((d) => setSet(d.set)).catch((e) => setError(e.message)); }, [id]);
  useFocusEffect(load);

  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    // The ones somebody added come first, or they'd be hard to find behind all the originals.
    return (set?.list ?? []).filter((x) => !q || x.name.toLowerCase().includes(q) || x.subtitle?.toLowerCase().includes(q)).sort((a, b) => a.original - b.original);
  }, [set, find]);

  const run = async (what, job) => {
    setBusy(what);
    try {
      await job();
      success();
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const copy = () => run('copy', async () => {
    const d = await api('/wwe/sets', { method: 'POST', body: { name: tr('wwe.one.my', { name: set.name }).slice(0, 40), copyFrom: set.id } });
    router.replace(`/wwe/set/${d.set.id}`);
    toast(tr('wwe.one.ready'));
  });
  const saveInfo = () => run('info', async () => {
    const d = await api(`/wwe/sets/${id}`, { method: 'PUT', body: info });
    setSet(d.set);
    setInfo(null);
  });
  const remove = () => run('delete', async () => {
    await api(`/wwe/sets/${id}`, { method: 'DELETE' });
    setSure(false);
    router.back();
    toast(tr('wwe.one.deleted', { name: set.name }));
  });

  const patch = (cardId, change) => setSet((s) => ({ ...s, list: s.list.map((x) => (x.id === cardId ? { ...x, ...change } : x)) }));
  const flip = async (card) => {
    patch(card.id, { enabled: !card.enabled });
    try {
      await api(`/wwe/cards/${card.id}`, { method: 'PUT', body: { enabled: !card.enabled } });
    } catch (e) {
      patch(card.id, { enabled: card.enabled });
      fail();
      toast(e.message, 'error');
    }
  };
  const press = (card) => {
    tap();
    if (deck) flip(card);
    else if (set.editable && !card.original) router.push(`/wwe/card/${card.id}?set=${set.id}`);
    else setView(shown.indexOf(card));
  };

  if (!set) return <Page header={<Header title={tr('wwe.detail.cards')} />}>{error ? <Empty icon={WifiOff} title={tr('wwe.one.failed')} text={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const on = set.list.filter((x) => x.enabled).length;
  const added = set.list.length - set.originals;
  return (
    <Page
      scroll={false}
      maxWidth={860}
      header={<Header title={set.name} sub={on === set.list.length ? tr('common.cards', { n: on }) : tr('wwe.one.inDeck', { n: on, all: tr('common.cards', { n: set.list.length }) })} right={set.mine ? <IconBtn icon={Pencil} label={tr('wwe.one.rename')} onPress={() => setInfo({ name: set.name, description: set.description ?? '' })} /> : <CreditsButton base="/wwe" />} />}
      footer={set.editable ? (
        <Row>
          {set.originals === 0 && <Btn title={tr('wwe.one.stats')} icon={ListOrdered} variant="second" flex label={tr('wwe.one.statsRank')} onPress={() => router.push(`/wwe/stats/${set.id}`)} />}
          <Btn title={tr('wwe.one.add')} icon={Plus} flex style={{ flex: 1.5 }} onPress={() => router.push(`/wwe/card/new?set=${set.id}`)} />
        </Row>
      ) : <Btn title={tr('wwe.one.makeOwn')} icon={Plus} loading={busy === 'copy'} onPress={copy} />}
    >
      <CardGrid
        items={shown}
        keyOf={(card) => card.id}
        cardOf={(card) => card}
        find={set.list.length > 8 && { value: find, onChange: setFind, label: tr('wwe.one.find') }}
        below={set.mine && set.list.length > 0 && (
          <>
            <Row gap={8}>
              <Chip label={set.originals ? tr('wwe.one.look') : tr('wwe.one.edit')} on={!deck} onPress={() => setDeck(false)} />
              <Chip label={tr('wwe.one.choose')} on={deck} onPress={() => setDeck(true)} />
            </Row>
            {deck && <T v="small">{tr('wwe.one.choose.text')}</T>}
            {!deck && set.editable && set.originals > 0 && <T v="small">{tr('wwe.one.edit.text', { n: set.originals, more: added ? tr('wwe.one.edit.own') : tr('wwe.one.edit.none') })}</T>}
          </>
        )}
        empty={find ? <T v="muted" style={{ textAlign: 'center', padding: 24 }}>{tr('wwe.one.notFound', { name: find.trim() })}</T> : <Empty icon={Plus} title={tr('wwe.sets.empty')} text={tr('wwe.one.addMore')} />}
        onPress={press}
        labelOf={(card) => (card.enabled ? card.name : tr('wwe.one.offLabel', { name: card.name }))}
        roleOf={deck ? (card) => ({ accessibilityRole: 'switch', accessibilityState: { checked: card.enabled } }) : undefined}
        over={(card, w) => (
          <>
            {!card.enabled && <View style={[StyleSheet.absoluteFill, { borderRadius: w * 0.07, backgroundColor: 'rgba(7,7,10,0.68)' }]} />}
            {deck
              ? <View style={[st.mark, { backgroundColor: card.enabled ? c.good : '#3a3b47' }]}>{card.enabled ? <Check size={17} color="#04231a" strokeWidth={3.4} /> : <X size={16} color="#ffffff" strokeWidth={3} />}</View>
              : !card.enabled && <Text style={st.off}>{tr('common.off')}</Text>}
            {!deck && set.editable && set.originals > 0 && !card.original && <View style={[st.mark, { backgroundColor: c.gold }]}><Pencil size={14} color="#1a1206" strokeWidth={2.8} /></View>}
          </>
        )}
      />

      <Viewer cards={shown} attributes={set.attributes} start={view} onClose={() => setView(null)} />

      <Sheet open={!!info} onClose={() => setInfo(null)} title={tr('wwe.set.sets')}>
        <Field label={tr('common.name')} value={info?.name ?? ''} onChangeText={(name) => setInfo((v) => ({ ...v, name }))} maxLength={40} />
        <Field label={tr('wwe.one.about')} value={info?.description ?? ''} onChangeText={(description) => setInfo((v) => ({ ...v, description }))} maxLength={140} placeholder={tr('wwe.one.optional')} />
        <Btn title={tr('common.save')} loading={busy === 'info'} disabled={(info?.name.trim().length ?? 0) < 2} onPress={saveInfo} />
        {set.mine && <Btn title={tr('wwe.one.delete')} icon={Trash2} variant="danger" onPress={() => { setInfo(null); setSure(true); }} />}
      </Sheet>
      <Sheet open={sure} onClose={() => setSure(false)} title={tr('wwe.ask.delete', { name: set.name })}>
        <T v="muted">{[added && tr('wwe.ask.removes', { n: added }), set.originals && tr('wwe.ask.originals'), tr('wwe.ask.noWay')].filter(Boolean).join(' ')}</T>
        <Row>
          <Btn title={tr('wwe.ask.keep')} variant="second" flex onPress={() => setSure(false)} />
          <Btn title={tr('wwe.delete')} variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}

const st = StyleSheet.create({
  mark: { position: 'absolute', right: 5, top: 5, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#0a090c' },
  off: { position: 'absolute', alignSelf: 'center', top: '36%', paddingHorizontal: 11, paddingVertical: 2, borderRadius: 5, overflow: 'hidden', backgroundColor: '#0a090c', fontFamily: f.display, fontSize: 18, color: '#fff', textTransform: 'uppercase' },
});
