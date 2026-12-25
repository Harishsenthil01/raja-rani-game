/** Who has filled in their sheet: Waiting, or Ready. Nobody ever sees more of the others than this. */
import { StyleSheet, View } from 'react-native';
import { Check, Hourglass } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Row } from '../../kit';
import Fit from '../../lib/Fit';
import { tr } from '../../platform/language';
import { INK, PAPER } from './theme';

const { c, f } = PAPER;

export function Status({ ready }) {
  const Icon = ready ? Check : Hourglass;
  const color = ready ? c.good : c.gold;
  return <Row gap={3}><Icon size={13} color={color} strokeWidth={ready ? 3.4 : 2.6} /><Text style={[s.tag, { color }]}>{tr(ready ? 'common.ready' : 'bingo.fill.waiting')}</Text></Row>;
}

export const People = ({ players }) => players.map((p, i) => (
  <View key={p.userId} style={[s.row, i > 0 && s.under]}>
    <Avatar name={p.username} size={34} />
    <View style={{ flex: 1, minWidth: 0 }}><Fit style={s.name}>{p.username}</Fit></View>
    <Status ready={p.ready} />
  </View>
));

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  under: { borderTopWidth: 1.5, borderTopColor: '#cfe0ee' },
  name: { fontFamily: f.uiBold, fontSize: 16, lineHeight: 21, color: INK },
  tag: { fontFamily: f.uiSemi, fontSize: 13, lineHeight: 17 },
});
