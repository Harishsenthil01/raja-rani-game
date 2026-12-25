import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { RotateCcw } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Link, T } from '../../kit';
import { tap } from '../../lib/haptics';
import { reducedMotion } from '../../lib/motion';
import Finished from './Finished';
import { howSteps } from '../../platform/howTo';
import { listNames, tr } from '../../platform/language';
import { MODES } from './local/config';
import { fullLines, lineKind } from './local/grid';
import { INK, NOTE, PAPER, crayon } from './theme';

const [MODE] = MODES;
const SHEET = [4, 12, 1, 19, 22, 8, 15, 23, 5, 11, 17, 2, 9, 24, 6, 21, 13, 18, 3, 25, 7, 20, 10, 16, 14];
const BEGUN = [8, 23, 5];
// What it plays by itself: a row for the B, then one number that finishes a column and a diagonal.
const SHOW = [...BEGUN, 15, 11, 1, 18, 4, 14, 10, 3, 9];

/** The complete lines in the order they were completed. */
export function linesInOrder(grid, called, size) {
  const lines = [];
  called.forEach((_, i) => { for (const line of fullLines(grid, called.slice(0, i + 1), size)) if (!lines.includes(line)) lines.push(line); });
  return lines;
}

/** What the last number did. */
function told(called, lines) {
  const n = called.at(-1);
  const was = linesInOrder(SHEET, called.slice(0, -1), MODE.size).length;
  const gained = lines.slice(was);
  const letters = listNames([...MODE.letters].slice(was, was + gained.length));
  if (lines.length >= MODE.letters.length && gained.length) return tr('bingo.try.bingo', { n, letter: letters });
  if (gained.length > 1) return tr('bingo.try.many', { n, lines: gained.length, letters });
  if (gained.length) return tr('bingo.try.one', { n, kind: tr(`bingo.kind.${lineKind(gained[0], MODE.size)}`), letter: letters });
  return tr('bingo.try.out', { n });
}

/** A sheet to try: tap numbers and see what happens. It plays by itself until you do. */
function TryIt({ width }) {
  const [called, setCalled] = useState(BEGUN);
  const [yours, setYours] = useState(false);
  useEffect(() => {
    if (yours || reducedMotion()) return undefined;
    const over = called.length >= SHOW.length;
    const t = setTimeout(() => setCalled(over ? BEGUN : SHOW.slice(0, called.length + 1)), over ? 5200 : 1500);
    return () => clearTimeout(t);
  }, [called, yours]);
  const lines = useMemo(() => linesInOrder(SHEET, called, MODE.size), [called]);
  const won = lines.length >= MODE.letters.length;
  const good = called.length > BEGUN.length && lines.length > linesInOrder(SHEET, called.slice(0, -1), MODE.size).length;
  return (
    <View style={s.example}>
      <T v="bold">{tr('bingo.try.tap')}</T>
      <View style={{ marginTop: 6 }}><Finished key={yours ? 'yours' : called.length < SHOW.length ? 'show' : 'over'} grid={SHEET} lines={lines} called={called} mode={MODE} width={width} live={!won} onPick={(n) => { tap(); setYours(true); setCalled((c) => [...(yours ? c : c), n]); }} /></View>
      <View style={[s.told, good && { backgroundColor: NOTE }]}><Text style={[s.toldText, good && { color: INK }]} accessibilityLiveRegion="polite">{called.length > BEGUN.length ? told(called, lines) : tr('bingo.try.start')}</Text></View>
      {yours && <Link title={tr('bingo.try.over')} icon={RotateCcw} onPress={() => { setYours(false); setCalled(BEGUN); }} />}
    </View>
  );
}

/** How a match works: a sheet to try, then every rule in order. `local`: played on one phone. */
export default function HowTo({ local, solo }) {
  const { width } = useWindowDimensions();
  return (
    <View style={{ gap: 16 }}>
      <TryIt width={Math.min(width - 84, 330)} />
      <View style={{ gap: 13 }}>
        {howSteps('bingo', 7, solo ? 'solo' : local ? 'local' : 'online').map(([title, text], i) => (
          <View key={title} style={{ flexDirection: 'row', gap: 11 }}>
            <View style={[s.no, { backgroundColor: crayon(i % 5) }]}><Text style={s.noText}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}><T v="bold">{title}</T><T v="muted">{text}</T></View>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  example: { gap: 8, alignItems: 'center' },
  told: { paddingHorizontal: 13, paddingVertical: 5, borderRadius: 8, marginTop: 3 },
  toldText: { fontFamily: PAPER.f.uiBold, fontSize: 15, lineHeight: 20, color: PAPER.c.muted, textAlign: 'center' },
  no: { width: 27, height: 27, borderRadius: 14, borderBottomRightRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.8, borderColor: INK },
  noText: { fontFamily: PAPER.f.uiX, fontSize: 15, lineHeight: 19, color: '#ffffff' },
});
