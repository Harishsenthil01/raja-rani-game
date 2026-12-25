import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Final from '../../../../games/bingo/Final';
import Match from '../../../../games/bingo/Match';
import SoloTable from '../../../../games/bingo/computer/Table';
import { solo } from '../../../../games/bingo/computer/match';
import SoloPlay from '../../../../platform/computer/SoloPlay';

/** The table against the computer. It takes up the match that was just started, or the one that was left open. */
export default function BingoSoloPlay() {
  useLanguage();
  return (
    <SoloPlay solo={solo} base="/bingo/computer">
      {(table) => <SoloTable>{table.status === 'finished' ? <Final table={table} /> : <Match key={table.match.startedAt} table={table} />}</SoloTable>}
    </SoloPlay>
  );
}
