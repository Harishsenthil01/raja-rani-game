import { View } from 'react-native';
import { Chip, Field, Option, Panel, Row, Stepper, T } from '../../kit';
import { choices, tr } from '../../platform/language';
import { Sizes } from './Fill';
import { modeOf } from './fillIn';

function Choice({ title, rule, options, value, onChange }) {
  return (
    <Panel>
      <T v="h2">{title}</T>
      <View style={{ gap: 8 }}>
        {choices('bingo', rule, options).map((o) => <Option key={o.id} name={o.name} desc={o.desc} on={value === o.id} onPress={() => onChange(o.id)} />)}
      </View>
    </Panel>
  );
}

/** 5 × 5 up to 8 × 8. */
export function Size({ value, set, modes }) {
  const mode = modeOf(value);
  return (
    <View style={{ gap: 9 }}>
      <T v="bold">{tr('bingo.fill.size')}</T>
      <Sizes value={mode.id} modes={modes} onChange={(id) => set({ mode: id })} />
      <T v="small">{tr('bingo.set.sheet', { size: mode.size, numbers: mode.numbers })}</T>
    </View>
  );
}

/** The clock. `local`: on one phone it can be off. */
export function Timer({ value, set, local }) {
  return (
    <View style={{ gap: 9 }}>
      <T v="bold">{tr('common.turnTime')}</T>
      <View style={{ flexDirection: 'row', gap: 7 }}>{(local ? [0, 15, 20, 30, 60] : [15, 20, 30, 45, 60]).map((n) => <Chip even key={n} label={n ? tr('common.sec', { n }) : tr('common.off')} on={value.turnSeconds === n} onPress={() => set({ turnSeconds: n })} />)}</View>
    </View>
  );
}

/** The rules most people leave as they are. */
export function MoreRules({ value, set, rules }) {
  return (
    <>
      <Choice title={tr('bingo.set.tie')} rule="tieRule" options={rules.tieRule} value={value.tieRule} onChange={(tieRule) => set({ tieRule })} />
      <Choice title={tr('bingo.set.starter')} rule="starter" options={rules.starter} value={value.starter} onChange={(starter) => set({ starter })} />
    </>
  );
}

/** Everything the host of a room can set. The server checks it all again. */
export default function RulesForm({ value, onChange, game, minPlayers }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const { limits, rules, modes } = game;
  return (
    <>
      <Panel>
        <Field label={tr('bingo.set.name')} placeholder={tr('bingo.set.name.example')} value={value.name ?? ''} onChangeText={(name) => set({ name })} maxLength={limits.roomName} autoCapitalize="sentences" returnKeyType="done" />
        <Row>
          <View style={{ flex: 1 }}><T v="h2">{tr('common.players.title')}</T><T v="small">{tr('common.players.most')}</T></View>
          <Stepper label={tr('common.unit.players')} value={value.maxPlayers} min={Math.max(limits.minPlayers, minPlayers ?? 0)} max={limits.maxPlayers} onChange={(maxPlayers) => set({ maxPlayers })} />
        </Row>
        <Size value={value} set={set} modes={modes} />
        <Timer value={value} set={set} />
      </Panel>
      <MoreRules value={value} set={set} rules={rules} />
    </>
  );
}
