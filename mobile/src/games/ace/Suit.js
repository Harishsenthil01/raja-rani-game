import Svg, { Path } from 'react-native-svg';
import { suitInk } from './theme';

const PATHS = {
  S: 'M50 3C56 21 93 39 93 64C93 78 83 86.5 72.5 86.5C64 86.5 57.5 82 54 75.5C55 85 59 92.5 68.5 97H31.5C41 92.5 45 85 46 75.5C42.5 82 36 86.5 27.5 86.5C17 86.5 7 78 7 64C7 39 44 21 50 3Z',
  H: 'M50 95C40 80 5 60 5 32C5 16 16 6 28.5 6C38.5 6 46.5 12 50 22C53.5 12 61.5 6 71.5 6C84 6 95 16 95 32C95 60 60 80 50 95Z',
  D: 'M50 2C57 19 72 37 88 50C72 63 57 81 50 98C43 81 28 63 12 50C28 37 43 19 50 2Z',
  C: 'M50 4A21.5 21.5 0 0 1 65.5 40.4A21.5 21.5 0 1 1 54.3 72.6C55 84 59 92.5 68.5 97H31.5C41 92.5 45 84 45.7 72.6A21.5 21.5 0 1 1 34.5 40.4A21.5 21.5 0 0 1 50 4Z',
};

/** Spades, hearts, clubs or diamonds. `edge` gives it a thin line, so a black one can be seen on the felt. */
export default function Suit({ suit, size = 16, color = suitInk(suit), edge }) {
  return <Svg width={size} height={size} viewBox={edge ? '-6 -6 112 112' : '0 0 100 100'}><Path d={PATHS[suit]} fill={color} stroke={edge} strokeWidth={edge ? 6 : 0} strokeLinejoin="round" /></Svg>;
}
