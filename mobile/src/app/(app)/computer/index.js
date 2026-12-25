import { View } from 'react-native';
import { router } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { RoleChip } from '../../../components/RoleCard';
import { defaultConfig, LIMITS, WRONG_GUESS_RULES } from '../../../game/config';
import { HowSheet } from '../../../games/raja-rani/HowTo';
import Resume from '../../../games/raja-rani/Resume';
import { COURT, rulesFor, solo } from '../../../games/raja-rani/computer/match';
import { Chip, Link, Option, Panel, Row, Stepper, T } from '../../../kit';
import ComputerSetup from '../../../platform/computer/ComputerSetup';
import { tr } from '../../../platform/language';

const STANDARD = defaultConfig();
const GUESTS = new Set(COURT.map((r) => r.id));

function Rules({ value, set, players }) {
  const guests = rulesFor(value, players).roles.filter((r) => GUESTS.has(r.id) && !value.roles.some((x) => x.id === r.id));
  return (
    <>
      <Panel>
        <T v="h2">{tr('computer.setup.rules')}</T>
        <Row>
          <View style={{ flex: 1 }}><T v="bold">{tr('raja.rounds')}</T><T v="small">{tr('raja.rounds.text')}</T></View>
          <Stepper label={tr('raja.rounds')} value={value.rounds} min={1} max={LIMITS.maxRounds} onChange={(rounds) => set({ rounds })} />
        </Row>
        <T v="bold">{tr('raja.time')}</T>
        <View style={{ flexDirection: 'row', gap: 7 }}>{[0, 20, 30, 45, 60].map((n) => <Chip even key={n} label={n ? tr('common.sec', { n }) : tr('common.off')} on={value.turnSeconds === n} onPress={() => set({ turnSeconds: n })} />)}</View>
        {guests.length > 0 && (
          <View style={{ gap: 8 }}>
            <T v="small">{tr('raja.court', { n: players })}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>{guests.map((r) => <RoleChip key={r.id} role={r} small />)}</View>
          </View>
        )}
        <Link title={tr('raja.customize')} icon={SlidersHorizontal} onPress={() => router.push('/computer/rules')} />
      </Panel>
      <Panel>
        <T v="h2">{tr('raja.wrong')}</T>
        <View style={{ gap: 8 }}>{Object.entries(WRONG_GUESS_RULES).map(([id, r]) => <Option key={id} name={tr(`raja.wrong.${id}`, undefined, r.label)} desc={tr(`raja.wrong.${id}.text`, undefined, r.description)} on={value.wrongGuessRule === id} onPress={() => set({ wrongGuessRule: id })} />)}</View>
      </Panel>
    </>
  );
}

export default function RajaRaniSetup() {
  useLanguage();
  return <ComputerSetup solo={solo} base="/computer" standard={STANDARD} Rules={Rules} HowSheet={HowSheet} Resume={Resume} />;
}
