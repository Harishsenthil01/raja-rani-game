import { router } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { IconBtn } from '../kit';
import { useGoOn } from './open';
import { tr } from './language';

const DOTS = [[7, 7], [17, 7], [7, 17], [17, 17]];

/** The dashboard's sign: four dots in a square. Takes the same props as the other icons, so a button can show it too. */
export function Dots({ size = 24, color = '#ffffff' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {DOTS.map(([x, y]) => <Circle key={`${x}.${y}`} cx={x} cy={y} r={3.9} fill={color} />)}
    </Svg>
  );
}

/**
 * The way from a game to the dashboard with all the games. It sits at the top left of every game's
 * first screen, in that game's own colours. It also finishes "Go back in" from the dashboard (open.js).
 */
export default function DashboardButton() {
  useGoOn();
  return <IconBtn icon={Dots} label={tr('common.allGames')} onPress={() => router.dismissTo('/hub')} />;
}
