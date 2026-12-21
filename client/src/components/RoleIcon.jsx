import { Castle, Coins, Crown, Flower2, Gem, KeyRound, ScrollText, Shield, Star, Sword, VenetianMask } from 'lucide-react';

function Tiara(props) {
  const { size = 24, strokeWidth = 2, ...rest } = props;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d="M3.5 18.5c1.6-5.8 4.7-9 8.5-9s6.9 3.2 8.5 9" />
      <path d="M3.5 18.5h17" />
      <path d="M12 9.5 10.4 6.2 12 3l1.6 3.2z" />
      <path d="M7.6 12.4 6.6 9.9M16.4 12.4l1-2.5" />
      <circle cx="12" cy="14.6" r="1.6" />
    </svg>
  );
}

const MAP = {
  crown: Crown,
  tiara: Tiara,
  scroll: ScrollText,
  shield: Shield,
  mask: VenetianMask,
  gem: Gem,
  sword: Sword,
  lotus: Flower2,
  star: Star,
  coin: Coins,
  key: KeyRound,
  castle: Castle,
};

export default function RoleIcon({ icon, ...props }) {
  const Cmp = MAP[icon] ?? Star;
  return <Cmp aria-hidden="true" {...props} />;
}
