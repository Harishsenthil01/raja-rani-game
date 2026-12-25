import Svg, { Circle, Path } from 'react-native-svg';
import { Castle, Coins, Crown, Flower2, Gem, KeyRound, ScrollText, Shield, Star, Sword, VenetianMask } from 'lucide-react-native';

function Tiara({ size = 24, color = '#fff', strokeWidth = 2 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3.5 18.5c1.6-5.8 4.7-9 8.5-9s6.9 3.2 8.5 9" />
      <Path d="M3.5 18.5h17" />
      <Path d="M12 9.5 10.4 6.2 12 3l1.6 3.2z" />
      <Path d="M7.6 12.4 6.6 9.9M16.4 12.4l1-2.5" />
      <Circle cx="12" cy="14.6" r="1.6" />
    </Svg>
  );
}

const MAP = { crown: Crown, tiara: Tiara, scroll: ScrollText, shield: Shield, mask: VenetianMask, gem: Gem, sword: Sword, lotus: Flower2, star: Star, coin: Coins, key: KeyRound, castle: Castle };

export default function RoleIcon({ icon, size = 20, color = '#fff', strokeWidth = 2 }) {
  const Cmp = MAP[icon] ?? Star;
  return <Cmp size={size} color={color} strokeWidth={strokeWidth} />;
}
