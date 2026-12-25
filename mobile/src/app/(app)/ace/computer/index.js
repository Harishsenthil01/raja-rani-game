import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { Limit, Rounds, Timer } from '../../../../games/ace/Rules';
import Resume from '../../../../games/ace/Resume';
import { HowSheet } from '../../../../games/ace/Sheets';
import { solo } from '../../../../games/ace/computer/match';
import { localGame } from '../../../../games/ace/local/match';
import { Panel } from '../../../../kit';
import ComputerSetup from '../../../../platform/computer/ComputerSetup';

const { limits, rules, defaultConfig } = localGame;

const Rules = ({ value, set }) => (
  <>
    <Rounds value={value} set={set} limits={limits} />
    <Panel><Timer value={value} set={set} local /></Panel>
    <Limit value={value} set={set} rules={rules} limits={limits} />
  </>
);

export default function AceComputer() {
  useLanguage();
  return <ComputerSetup solo={solo} base="/ace/computer" standard={defaultConfig} Rules={Rules} HowSheet={HowSheet} Resume={Resume} />;
}
