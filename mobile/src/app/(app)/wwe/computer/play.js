import { useLanguage } from '../../../../platform/language/TranslationProvider';
import Final from '../../../../games/wwe/Final';
import Match from '../../../../games/wwe/Match';
import SoloPlay from '../../../../platform/computer/SoloPlay';
import { useSkin } from '../../../../games/wwe/skin';

/** The table against the computer. It takes up the match that was just started, or the one that was left open. */
export default function WweSoloPlay() {
  useLanguage();
  const { base, solo: { host, Table } } = useSkin();
  return (
    <SoloPlay solo={host} base={`${base}/computer`}>
      {(table) => <Table>{table.status === 'finished' ? <Final table={table} /> : <Match key={table.match.startedAt} table={table} />}</Table>}
    </SoloPlay>
  );
}
