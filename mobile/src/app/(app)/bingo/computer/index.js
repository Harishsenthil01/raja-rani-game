import { useEffect } from 'react';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { tr } from '../../../../platform/language';
import Fill from '../../../../games/bingo/Fill';
import { MoreRules, Size, Timer } from '../../../../games/bingo/Rules';
import Resume from '../../../../games/bingo/Resume';
import { HowSheet } from '../../../../games/bingo/Sheets';
import { solo } from '../../../../games/bingo/computer/match';
import { modeOf, useOwnSheet } from '../../../../games/bingo/fillIn';
import { localGame } from '../../../../games/bingo/local/match';
import { Panel, T } from '../../../../kit';
import ComputerSetup from '../../../../platform/computer/ComputerSetup';

const { rules, modes, defaultConfig } = localGame;

/** Their sheet. It begins with a random one, so whoever is in a hurry can start at once. */
function MySheet({ mode, tell }) {
  const sheet = useOwnSheet(mode, { begin: 'random' });
  const { full, stored } = sheet;
  useEffect(() => { tell({ ready: full, sheet: full ? stored : null }); }, [full, stored, tell]);
  return <Panel><T v="h2">{tr('bingo.sheet', { you: true })}</T><Fill sheet={sheet} /></Panel>;
}

const Rules = ({ value, set, tell }) => (
  <>
    <Panel><Size value={value} set={set} modes={modes} /></Panel>
    <MySheet key={modeOf(value).id} mode={modeOf(value)} tell={tell} />
    <Panel><Timer value={value} set={set} local /></Panel>
    <MoreRules value={value} set={set} rules={rules} />
  </>
);

export default function BingoComputer() {
  useLanguage();
  return <ComputerSetup solo={solo} base="/bingo/computer" standard={defaultConfig} Rules={Rules} HowSheet={HowSheet} Resume={Resume} />;
}
