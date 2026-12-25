/** A sheet on its own, with its letters: for the winner page and the example. */
import { View } from 'react-native';
import Grid from './Grid';
import Letters from './Letters';
import { Squares, Tape } from './Paper';
import { INK } from './theme';

export default function Finished({ grid, lines, called, mode, width, fresh, live, chosen, onPick, turn = 0, tape = true }) {
  const { size, letters } = mode;
  const side = Math.round(width * 0.045);
  const cell = Math.floor((width - side * 2 - 4) / size);
  const top = cell * 0.98;
  const height = top + cell * size + side + 10;
  return (
    <View style={{ width, height, borderRadius: 7, borderBottomRightRadius: 19, borderWidth: 2, borderColor: INK, backgroundColor: '#fffdf6', boxShadow: '3px 6px 10px rgba(43,42,90,0.24)', transform: [{ rotate: `${turn}deg` }] }}>
      <Squares w={width - 4} h={height - 4} />
      {tape && <Tape w={62} turn={-3} style={{ top: -11, left: width / 2 - 33 }} />}
      <View style={{ marginLeft: (width - 4 - cell * size) / 2 }}>
        <View style={{ height: top, justifyContent: 'center', paddingTop: 5 }}><Letters word={letters} count={lines.length} size={Math.min(cell * 0.64, 46)} step={(cell * size) / letters.length} /></View>
        <Grid grid={grid} size={size} cell={cell} called={called} lines={lines} fresh={fresh} live={live} chosen={chosen} onPick={onPick} />
      </View>
    </View>
  );
}
