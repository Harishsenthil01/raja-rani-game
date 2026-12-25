import { View } from 'react-native';
import { Field, Row, T } from '../../kit';
import { tr } from '../../platform/language';
import { statName } from './labels';
import { ARENA } from './theme';

const digits = (t) => t.replace(',', '.').replace(/[^0-9.]/g, '');

/** What a stat's value looks like in its box (or its two boxes, for feet and inches) … */
export const toText = (attr, v) => (v === null || v === undefined ? { a: '', b: '' } : attr.format === 'feet' ? { a: String(Math.floor(v / 12)), b: String(Math.round((v % 12) * 10) / 10) } : { a: String(v), b: '' });
/** … and back again. An empty box is no value. */
export const toValue = (attr, t) => {
  if (!t || (t.a === '' && t.b === '')) return null;
  const n = attr.format === 'feet' ? (Number(t.a) || 0) * 12 + (Number(t.b) || 0) : Number(t.a);
  return Number.isFinite(n) ? n : null;
};
const unitName = (unit) => (unit === '"' ? tr('wwe.unit.inches') : unit);

/** Type a stat's value. `text` is { a, b }; `onChange` gets the part that changed. `compact` drops the title, for lists. */
export default function StatInput({ attr, text, onChange, compact, who }) {
  const stat = statName(attr);
  const about = who ? tr('wwe.input.of', { stat, name: who }) : stat;
  const style = compact ? { textAlign: 'center', minHeight: 44, paddingHorizontal: 6 } : null;
  if (attr.format !== 'feet') {
    return <Field label={compact ? undefined : attr.unit ? `${stat}, ${unitName(attr.unit)}` : stat} accessibilityLabel={about} value={text.a} onChangeText={(v) => onChange({ a: digits(v) })} keyboardType="decimal-pad" maxLength={9} style={style} selectTextOnFocus={compact} />;
  }
  return (
    <View style={{ gap: 6 }}>
      {!compact && <T v="bold" style={{ fontSize: 13.5, color: ARENA.c.muted }}>{tr('wwe.input.feetInches', { stat })}</T>}
      <Row gap={compact ? 5 : 8}>
        <View style={{ flex: 1 }}><Field value={text.a} onChangeText={(v) => onChange({ a: digits(v) })} keyboardType="number-pad" maxLength={2} accessibilityLabel={tr('wwe.input.feet', { stat: about })} placeholder="ft" style={[{ textAlign: 'center' }, style]} selectTextOnFocus={compact} /></View>
        <View style={{ flex: 1 }}><Field value={text.b} onChangeText={(v) => onChange({ b: digits(v) })} keyboardType="decimal-pad" maxLength={4} accessibilityLabel={tr('wwe.input.inches', { stat: about })} placeholder="in" style={[{ textAlign: 'center' }, style]} selectTextOnFocus={compact} /></View>
      </Row>
    </View>
  );
}
