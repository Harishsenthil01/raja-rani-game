import { StyleSheet, View } from 'react-native';
import { Chip, Option, Panel, Row, Stepper, T } from '../../kit';
import { choices, tr } from '../../platform/language';
import { PlayingCard } from './PlayingCard';
import { cardName, stakes } from './labels';
import { penaltyFor } from './local/penalty';

const Options = ({ rule, options, value, onChange }) => <View style={{ gap: 8 }}>{choices('ace', rule, options).map((o) => <Option key={o.id} name={o.name} desc={o.desc} on={value === o.id} onPress={() => onChange(o.id)} />)}</View>;

/** How many rounds, and with that the last penalty card. */
export function Rounds({ value, set, limits }) {
  return (
    <Panel>
      <Row gap={14} style={{ alignItems: 'center' }}>
        <PlayingCard card={penaltyFor(value.rounds)} w={62} />
        <View style={{ flex: 1, gap: 7 }}>
          <View><T v="h2">{tr('ace.set.rounds')}</T><T v="small">{tr('ace.set.rounds.text', { stakes: stakes(value.rounds), card: cardName(penaltyFor(value.rounds)) })}</T></View>
          <Stepper label={tr('common.unit.rounds')} value={value.rounds} min={limits.rounds.min} max={limits.rounds.max} onChange={(rounds) => set({ rounds })} />
        </View>
      </Row>
      <View style={s.chips}>{[1, 4, 8, 12, 52].map((n) => <Chip even key={n} label={`${n}`} on={value.rounds === n} onPress={() => set({ rounds: n })} />)}</View>
    </Panel>
  );
}

/** The clock. `local`: on one phone it can be off. */
export function Timer({ value, set, local }) {
  return (
    <View style={{ gap: 9 }}>
      <T v="bold">{tr('common.turnTime')}</T>
      <View style={s.chips}>{(local ? [0, 15, 20, 30, 60] : [10, 15, 20, 30, 45]).map((n) => <Chip even key={n} label={n ? tr('common.sec', { n }) : tr('common.off')} on={value.turnSeconds === n} onPress={() => set({ turnSeconds: n })} />)}</View>
    </View>
  );
}

/** What happens to a player with many penalty cards. Without a limit nobody ever goes out. */
export function Limit({ value, set, rules, limits }) {
  return (
    <Panel>
      <View><T v="h2">{tr('ace.set.limit')}</T><T v="small">{tr('ace.set.limit.text')}</T></View>
      <Options rule="limit" options={rules.limit} value={value.limit} onChange={(limit) => set({ limit })} />
      {value.limit === 'cards' && (
        <Row>
          <View style={{ flex: 1 }}><T v="bold">{tr('ace.penaltyTitle')}</T><T v="small">{tr('ace.set.limit.many')}</T></View>
          <Stepper label={tr('ace.penaltyTitle')} value={value.limitCards} min={limits.limitCards.min} max={limits.limitCards.max} onChange={(limitCards) => set({ limitCards })} />
        </Row>
      )}
      {value.limit === 'set' && <><T v="bold">{tr('ace.set.limit.which')}</T><Options rule="limitSet" options={rules.limitSet} value={value.limitSet} onChange={(limitSet) => set({ limitSet })} /></>}
      {value.limit !== 'none' && <><T v="bold">{tr('ace.set.limit.then')}</T><Options rule="atLimit" options={rules.atLimit} value={value.atLimit} onChange={(atLimit) => set({ atLimit })} /></>}
    </Panel>
  );
}

/** Everything the host of a room can set. The server checks it all again. */
export default function RulesForm({ value, onChange, game, minPlayers }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const { limits, rules } = game;
  return (
    <>
      <Panel>
        <Row>
          <View style={{ flex: 1 }}><T v="h2">{tr('common.players.title')}</T><T v="small">{tr('common.players.most')}</T></View>
          <Stepper label={tr('common.unit.players')} value={value.maxPlayers} min={Math.max(limits.minPlayers, minPlayers ?? 0)} max={limits.maxPlayers} onChange={(maxPlayers) => set({ maxPlayers })} />
        </Row>
        <Timer value={value} set={set} />
      </Panel>
      <Rounds value={value} set={set} limits={limits} />
      <Limit value={value} set={set} rules={rules} limits={limits} />
    </>
  );
}

const s = StyleSheet.create({ chips: { flexDirection: 'row', gap: 7 } });
