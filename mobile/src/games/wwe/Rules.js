import { View } from 'react-native';
import { router } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { Chip, Link, Option, Panel, Row, Stepper, T, Toggle } from '../../kit';
import { choices } from '../../platform/language';
import { deckSize } from './format';
import { useSkin } from './skin';

function Choice({ title, rule, options, value, onChange }) {
  return (
    <Panel>
      <T v="h2">{title}</T>
      <View style={{ gap: 8 }}>
        {choices('wwe', rule, options).map((o) => <Option key={o.id} name={o.name} desc={o.desc} on={value === o.id} onPress={() => onChange(o.id)} />)}
      </View>
    </Panel>
  );
}

function Chips({ children }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

export const chosenSet = (sets, id) => sets?.find((s) => s.id === id) ?? sets?.find((s) => s.builtIn);

export function CardSets({ value, set, sets }) {
  const { base, tr } = useSkin();
  const chosen = chosenSet(sets, value.setId);
  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="h2">{tr('wwe.set.sets')}</T>
        <Link title={tr('wwe.manager')} icon={Layers} onPress={() => router.push(`${base}/sets`)} />
      </Row>
      <View style={{ gap: 8 }}>
        {(sets ?? []).map((s) => (
          <Option key={s.id} name={s.name} desc={s.builtIn ? tr('wwe.set.sets.builtIn', { cards: tr('common.cards', { n: s.enabled }) }) : s.enabled < s.cards ? tr('wwe.set.sets.some', { cards: tr('common.cards', { n: s.enabled }), all: s.cards }) : tr('common.cards', { n: s.enabled })} on={chosen?.id === s.id} onPress={() => set({ setId: s.id, cardLimit: 0 })} />
        ))}
        {!sets && <T v="muted">{tr('wwe.set.sets.loading')}</T>}
      </View>
    </>
  );
}

/** How many of the set's `cards` one match is played with. */
export function DeckSize({ value, set, cards, limits, players }) {
  const { tr } = useSkin();
  const most = Math.min(cards, limits.maxDeck);
  const sizes = [40, 32, 24, 16].filter((n) => n < most);
  if (!sizes.length) return null;
  const deck = deckSize(value, cards, limits);
  return (
    <View style={{ gap: 9 }}>
      <T v="bold">{tr('wwe.set.deck')}</T>
      <Chips>
        <Chip even label={most < cards ? String(most) : tr('wwe.set.deck.all', { n: most })} on={deck === most} onPress={() => set({ cardLimit: 0 })} />
        {sizes.map((n) => <Chip even key={n} label={String(n)} on={deck === n} onPress={() => set({ cardLimit: n })} />)}
      </Chips>
      <T v="small">{[most < cards && tr('wwe.set.deck.mix', { n: cards }), tr('wwe.set.deck.text', { players, cards: tr('common.cards', { n: Math.floor(deck / players) }) })].filter(Boolean).join(' ')}</T>
    </View>
  );
}

/** The clock, how long a match goes on, and whether the cards lie open. `local`: on one phone the clock can be off. */
export function Pace({ value, set, local }) {
  const { tr } = useSkin();
  return (
    <>
      <View style={{ gap: 9 }}>
        <T v="bold">{tr('wwe.set.timer')}</T>
        <Chips>{(local ? [0, 20, 30, 45, 60] : [20, 30, 40, 45, 60, 90]).map((n) => <Chip even key={n} label={n ? tr('common.sec', { n }) : tr('common.off')} on={value.turnSeconds === n} onPress={() => set({ turnSeconds: n })} />)}</Chips>
      </View>
      <View style={{ gap: 9 }}>
        <T v="bold">{tr('wwe.set.until')}</T>
        <Chips>
          <Chip even label={tr('wwe.set.until.all')} on={!value.maxRounds} onPress={() => set({ maxRounds: 0 })} />
          {[20, 40, 60].map((n) => <Chip even key={n} label={tr('wwe.set.until.n', { n })} on={value.maxRounds === n} onPress={() => set({ maxRounds: n })} />)}
        </Chips>
        <T v="small">{value.maxRounds ? tr('wwe.set.until.limit') : tr('wwe.set.until.text')}</T>
      </View>
      <Row>
        <View style={{ flex: 1 }}><T v="bold">{tr('wwe.label.open')}</T><T v="small">{local ? tr('wwe.set.open.local') : tr('wwe.set.open.text')}</T></View>
        <Toggle label={tr('wwe.label.open')} value={value.openCards} onChange={(openCards) => set({ openCards })} />
      </Row>
    </>
  );
}

/** The rules most people leave as they are. */
export function MoreRules({ value, set, rules }) {
  const { tr } = useSkin();
  return (
    <>
      <Choice title={tr('wwe.set.late')} rule="timeoutRule" options={rules.timeoutRule} value={value.timeoutRule} onChange={(timeoutRule) => set({ timeoutRule })} />
      <Choice title={tr('wwe.set.tie')} rule="tieRule" options={rules.tieRule} value={value.tieRule} onChange={(tieRule) => set({ tieRule })} />
      <Choice title={tr('wwe.set.next')} rule="nextTurn" options={rules.nextTurn} value={value.nextTurn} onChange={(nextTurn) => set({ nextTurn })} />
      <Choice title={tr('wwe.set.left')} rule="leftover" options={rules.leftover} value={value.leftover} onChange={(leftover) => set({ leftover })} />
    </>
  );
}

/** Every rule the host of a room can set. The server checks them all again. */
export default function RulesForm({ value, onChange, game, sets, minPlayers }) {
  const { parts, tr } = useSkin();
  const set = (patch) => onChange({ ...value, ...patch });
  const { limits, rules } = game;
  return (
    <>
      <Panel>
        {parts.Formats ? <parts.Formats value={chosenSet(sets, value.setId)?.id} sets={sets} onChange={(setId) => set({ setId, cardLimit: 0 })} /> : <CardSets value={value} set={set} sets={sets} />}
        <DeckSize value={value} set={set} cards={chosenSet(sets, value.setId)?.enabled ?? 0} limits={limits} players={value.maxPlayers} />
      </Panel>
      <Panel>
        <Row>
          <View style={{ flex: 1 }}><T v="h2">{tr('common.players.title')}</T><T v="small">{tr('common.players.most')}</T></View>
          <Stepper label={tr('common.unit.players')} value={value.maxPlayers} min={Math.max(limits.minPlayers, minPlayers ?? 0)} max={limits.maxPlayers} onChange={(maxPlayers) => set({ maxPlayers })} />
        </Row>
        <Pace value={value} set={set} />
      </Panel>
      <MoreRules value={value} set={set} rules={rules} />
    </>
  );
}
