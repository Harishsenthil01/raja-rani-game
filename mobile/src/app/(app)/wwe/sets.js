import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Camera, ChevronRight, Plus, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Field, Header, Link, Option, Page, Sheet, Spinner, T } from '../../../kit';
import { CardBack } from '../../../games/wwe/Card';
import { plural } from '../../../games/wwe/format';
import { useWwe } from '../../../games/wwe/state';
import { ARENA } from '../../../games/wwe/theme';
import { api } from '../../../lib/api';
import { fail, success, tap } from '../../../lib/haptics';
import { useToast } from '../../../state/toast';

const { c, f } = ARENA;

/** Every card set you can play with: the built-in one and your own. */
export default function Sets() {
  const { game } = useWwe();
  const toast = useToast();
  const [sets, setSets] = useState(null);
  const [error, setError] = useState('');
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [from, setFrom] = useState(undefined); // the id of the set to copy, or null for an empty one
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { setError(''); api('/wwe/sets').then((d) => setSets(d.sets)).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);

  const mine = sets?.filter((s) => s.mine) ?? [];
  const limit = game?.cardLimits?.setsPerUser ?? 12;
  const source = from === undefined ? sets?.[0]?.id ?? null : from;
  const make = async () => {
    setBusy(true);
    try {
      const { set } = await api('/wwe/sets', { method: 'POST', body: { name, ...(source ? { copyFrom: source } : {}) } });
      success();
      setMaking(false);
      setName('');
      router.push(`/wwe/set/${set.id}`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title="Card manager" sub="Your wrestlers and their stats" />}
      footer={sets && <Btn title="New card set" icon={Plus} disabled={mine.length >= limit} onPress={() => setMaking(true)} />}
    >
      {error && !sets ? <Empty icon={WifiOff} title="Can’t load your cards" text={error}><Btn title="Try again" variant="second" onPress={load} /></Empty> : !sets ? <Spinner /> : (
        <>
          {sets.map((s) => (
            <Pressable key={s.id} onPress={() => { tap(); router.push(`/wwe/set/${s.id}`); }} style={({ pressed }) => [st.set, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`${s.name}, ${plural(s.cards, 'card')}`}>
              <View style={{ width: 62, height: 62 }}>
                {[-13, 0, 13].map((turn, i) => <CardBack flat key={turn} width={33} style={{ position: 'absolute', left: 14, top: 6, transform: [{ translateX: (i - 1) * 11 }, { rotate: `${turn}deg` }] }} />)}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name} numberOfLines={3}>{s.name}</Text>
                <T v="small" numberOfLines={3}>{s.description || (s.cards === 0 ? 'No wrestlers yet' : s.enabled < s.cards ? `${s.enabled} of ${plural(s.cards, 'card')} switched on` : `${plural(s.cards, 'card')}, all switched on`)}</T>
                {s.builtIn && <Text style={st.tag}>Built in</Text>}
              </View>
              <Text style={st.count}>{s.cards}</Text>
              <ChevronRight size={20} color={c.faint} />
            </Pressable>
          ))}
          {mine.length === 0 && <T v="muted" style={{ textAlign: 'center', paddingHorizontal: 12 }}>Make your own set to add new wrestlers, with your own photos and stats.</T>}
          {mine.length >= limit && <T v="small" style={{ textAlign: 'center' }}>You have {limit} card sets, which is the most you can keep.</T>}
          <Link title="Photo credits" icon={Camera} onPress={() => router.push('/wwe/credits')} style={{ marginTop: 4 }} />
        </>
      )}

      <Sheet open={making} onClose={() => setMaking(false)} title="New card set" scroll>
        <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="Attitude Era" autoFocus returnKeyType="done" />
        <T v="bold">Start with</T>
        {(sets ?? []).map((s) => <Option key={s.id} name={s.builtIn ? `All ${s.cards} originals` : `A copy of ${s.name}`} desc={s.builtIn ? 'Play with them and the wrestlers you add' : plural(s.cards, 'card')} on={source === s.id} onPress={() => setFrom(s.id)} />)}
        <Option name="An empty set" desc="Only wrestlers you add, with stats you choose" on={source === null} onPress={() => setFrom(null)} />
        <Btn title="Make the set" size="lg" loading={busy} disabled={name.trim().length < 2} onPress={make} />
      </Sheet>
    </Page>
  );
}

const st = StyleSheet.create({
  set: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel },
  name: { fontFamily: f.display, fontSize: 22, lineHeight: 25, color: c.text, textTransform: 'uppercase' },
  tag: { alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 4, overflow: 'hidden', fontFamily: f.uiBold, fontSize: 11.5, color: c.link, backgroundColor: c.accentSoft },
  count: { fontFamily: f.num, fontSize: 28, color: c.gold },
});
