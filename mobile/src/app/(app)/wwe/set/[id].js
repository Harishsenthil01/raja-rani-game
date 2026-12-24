import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, ListOrdered, Pencil, Plus, Search, Trash2, WifiOff, X } from 'lucide-react-native';
import { Btn, Chip, Empty, Field, Header, IconBtn, Page, Row, Sheet, Spinner, T } from '../../../../kit';
import { MiniCard } from '../../../../games/wwe/Card';
import Viewer from '../../../../games/wwe/Viewer';
import { plural } from '../../../../games/wwe/format';
import { ARENA } from '../../../../games/wwe/theme';
import { api } from '../../../../lib/api';
import { fail, success, tap } from '../../../../lib/haptics';
import { useToast } from '../../../../state/toast';

const { c, f } = ARENA;
const GAP = 10;

/**
 * The cards of one set. The original cards can only be looked at. In a set of your own you add new ones,
 * tap those to edit them, and switch any card in or out of the deck.
 */
export default function SetScreen() {
  const { id } = useLocalSearchParams();
  const { width } = useWindowDimensions();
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

  const area = Math.min(width, 860) - 32;
  const cols = Math.max(3, Math.floor((area + GAP) / 132));
  const w = Math.floor((area - GAP * (cols - 1)) / cols);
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
    const d = await api('/wwe/sets', { method: 'POST', body: { name: `My ${set.name}`.slice(0, 40), copyFrom: set.id } });
    router.replace(`/wwe/set/${d.set.id}`);
    toast('Your set is ready. Add your wrestlers to it.');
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
    toast(`${set.name} is deleted`);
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

  if (!set) return <Page header={<Header title="Cards" />}>{error ? <Empty icon={WifiOff} title="Can’t load these cards" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const on = set.list.filter((x) => x.enabled).length;
  const added = set.list.length - set.originals;
  return (
    <Page
      scroll={false}
      maxWidth={860}
      header={<Header title={set.name} sub={on === set.list.length ? plural(on, 'card') : `${on} of ${plural(set.list.length, 'card')} in the deck`} right={set.mine && <IconBtn icon={Pencil} label="Name and description" onPress={() => setInfo({ name: set.name, description: set.description ?? '' })} />} />}
      footer={set.editable ? (
        <Row>
          {set.originals === 0 && <Btn title="Stats" icon={ListOrdered} variant="second" flex label="Stats and rankings" onPress={() => router.push(`/wwe/stats/${set.id}`)} />}
          <Btn title="Add wrestler" icon={Plus} flex style={{ flex: 1.5 }} onPress={() => router.push(`/wwe/card/new?set=${set.id}`)} />
        </Row>
      ) : <Btn title="Make my own set" icon={Plus} loading={busy === 'copy'} onPress={copy} />}
    >
      <FlatList
        key={cols}
        data={shown}
        numColumns={cols}
        keyExtractor={(card) => String(card.id)}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: GAP }}
        initialNumToRender={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={(
          <View style={{ gap: 12, paddingBottom: 6 }}>
            {!set.editable && <T v="muted">These cards come with the game and can’t be changed. In a set of your own you can add new wrestlers and choose which cards are dealt.</T>}
            {set.list.length > 8 && (
              <View>
                <Field value={find} onChangeText={setFind} placeholder="Find a wrestler" accessibilityLabel="Find a wrestler" autoCorrect={false} returnKeyType="search" style={{ paddingLeft: 42 }} />
                <Search size={18} color={c.faint} style={{ position: 'absolute', left: 14, top: 16 }} pointerEvents="none" />
              </View>
            )}
            {set.mine && set.list.length > 0 && (
              <Row gap={8}>
                <Chip label={set.originals ? 'Look at cards' : 'Edit cards'} on={!deck} onPress={() => setDeck(false)} />
                <Chip label="Choose the deck" on={deck} onPress={() => setDeck(true)} />
              </Row>
            )}
            {deck && <T v="small">Tap a card to switch it on or off. Only cards that are on are dealt in a match.</T>}
            {!deck && set.editable && set.originals > 0 && <T v="small">The {set.originals} original cards can’t be changed. {added ? 'Tap a card you added to edit it.' : 'New wrestlers you add show up here first.'}</T>}
          </View>
        )}
        ListEmptyComponent={find ? <T v="muted" style={{ textAlign: 'center', padding: 24 }}>No wrestler called “{find.trim()}”.</T> : <Empty icon={Plus} title="No wrestlers yet" text="Add at least 4 cards to play with this set." />}
        renderItem={({ item }) => (
          <Pressable onPress={() => press(item)} style={({ pressed }) => pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }} accessibilityRole={deck ? 'switch' : 'button'} accessibilityState={deck ? { checked: item.enabled } : undefined} accessibilityLabel={`${item.name}${item.enabled ? '' : ', switched off'}`}>
            <MiniCard card={item} width={w} />
            {!item.enabled && <View style={[StyleSheet.absoluteFill, { borderRadius: w * 0.07, backgroundColor: 'rgba(7,7,10,0.68)' }]} />}
            {deck
              ? <View style={[st.mark, { backgroundColor: item.enabled ? c.good : '#3a3b47' }]}>{item.enabled ? <Check size={17} color="#04231a" strokeWidth={3.4} /> : <X size={16} color="#ffffff" strokeWidth={3} />}</View>
              : !item.enabled && <Text style={st.off}>Off</Text>}
            {!deck && set.editable && set.originals > 0 && !item.original && <View style={[st.mark, { backgroundColor: c.gold }]}><Pencil size={14} color="#1a1206" strokeWidth={2.8} /></View>}
          </Pressable>
        )}
      />

      <Viewer cards={shown} attributes={set.attributes} start={view} onClose={() => setView(null)} />

      <Sheet open={!!info} onClose={() => setInfo(null)} title="Card set">
        <Field label="Name" value={info?.name ?? ''} onChangeText={(name) => setInfo((v) => ({ ...v, name }))} maxLength={40} />
        <Field label="Description" value={info?.description ?? ''} onChangeText={(description) => setInfo((v) => ({ ...v, description }))} maxLength={140} placeholder="Optional" />
        <Btn title="Save" loading={busy === 'info'} disabled={(info?.name.trim().length ?? 0) < 2} onPress={saveInfo} />
        {set.mine && <Btn title="Delete this set" icon={Trash2} variant="danger" onPress={() => { setInfo(null); setSure(true); }} />}
      </Sheet>
      <Sheet open={sure} onClose={() => setSure(false)} title={`Delete ${set.name}?`}>
        <T v="muted">{added ? `This removes the ${added === 1 ? 'card' : `${added} cards`} you added. ` : ''}{set.originals ? 'The original cards stay in the game. ' : ''}Deleting can’t be undone.</T>
        <Row>
          <Btn title="Keep it" variant="second" flex onPress={() => setSure(false)} />
          <Btn title="Delete" variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}

const st = StyleSheet.create({
  mark: { position: 'absolute', right: 5, top: 5, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#0a090c' },
  off: { position: 'absolute', alignSelf: 'center', top: '36%', paddingHorizontal: 11, paddingVertical: 2, borderRadius: 5, overflow: 'hidden', backgroundColor: '#0a090c', fontFamily: f.display, fontSize: 18, color: '#fff', textTransform: 'uppercase' },
});
