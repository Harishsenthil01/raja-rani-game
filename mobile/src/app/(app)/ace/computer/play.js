import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Final from '../../../../games/ace/Final';
import Match from '../../../../games/ace/Match';
import SoloTable from '../../../../games/ace/computer/Table';
import { solo } from '../../../../games/ace/computer/match';
import SoloPlay from '../../../../platform/computer/SoloPlay';

/** The table against the computer. It takes up the match that was just started, or the one that was left open. */
export default function AceSoloPlay() {
  useLanguage();
  return (
    <SoloPlay solo={solo} base="/ace/computer">
      {(table) => <SoloTable>{table.status === 'finished' ? <Final table={table} /> : <Match key={table.match.startedAt} table={table} />}</SoloTable>}
    </SoloPlay>
  );
}
