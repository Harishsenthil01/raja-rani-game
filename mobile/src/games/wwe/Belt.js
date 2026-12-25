import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { tr } from '../../platform/language';

const STAR = 'M50 18l9.400 19.700 21.600 2.800-15.800 15 4 21.400L50 66.500 30.800 76.900l4-21.400-15.800-15 21.600-2.800Z';

/** The championship belt. */
export default function Belt({ width = 320 }) {
  return (
    <View accessible accessibilityLabel={tr('wwe.belt')}>
      <Svg width={width} height={width * 0.5} viewBox="0 0 320 160">
        <Defs>
          <LinearGradient id="gold" x1="0" y1="0" x2="0.4" y2="1"><Stop offset="0" stopColor="#fff3c2" /><Stop offset="0.35" stopColor="#f5c445" /><Stop offset="0.7" stopColor="#c98a12" /><Stop offset="1" stopColor="#7a4d05" /></LinearGradient>
          <LinearGradient id="strap" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#3a3a44" /><Stop offset="0.5" stopColor="#17171c" /><Stop offset="1" stopColor="#0a0a0d" /></LinearGradient>
          <RadialGradient id="ruby" cx="0.4" cy="0.3" r="0.9"><Stop offset="0" stopColor="#ff8088" /><Stop offset="0.5" stopColor="#d01625" /><Stop offset="1" stopColor="#5c0710" /></RadialGradient>
        </Defs>
        <Path d="M4 52C40 44 78 42 110 42H210C242 42 280 44 316 52V108C280 116 242 118 210 118H110C78 118 40 116 4 108Z" fill="url(#strap)" stroke="#50505c" strokeWidth={1.5} />
        <Path d="M10 58C44 51 80 49 110 49M10 102C44 109 80 111 110 111M310 58C276 51 240 49 210 49M310 102C276 109 240 111 210 111" fill="none" stroke="#6b6b78" strokeWidth={1.4} strokeDasharray="4 3.500" />
        {[52, 268].map((x) => (
          <G key={x}>
            <Path d={`M${x - 25} 56 ${x} 47 ${x + 25} 56V104L${x} 113 ${x - 25} 104Z`} fill="url(#gold)" stroke="#5e3c04" strokeWidth={1.5} />
            <Path d={`M${x - 18} 61 ${x} 54.500 ${x + 18} 61V99L${x} 105.500 ${x - 18} 99Z`} fill="none" stroke="#7a4d05" strokeWidth={1.4} />
            <Circle cx={x} cy="80" r="9.500" fill="url(#ruby)" stroke="#fff0bd" strokeWidth={1.5} />
          </G>
        ))}
        <Path d="M160 6 184 18 211 20 222 45 240 62 233 88 238 114 214 126 200 148 174 145 160 155 146 145 120 148 106 126 82 114 87 88 80 62 98 45 109 20 136 18Z" fill="url(#gold)" stroke="#5e3c04" strokeWidth={2} strokeLinejoin="round" />
        <Circle cx="160" cy="80" r="53" fill="#17171c" stroke="#fff0bd" strokeWidth={2} />
        <Circle cx="160" cy="80" r="46" fill="none" stroke="#c98a12" strokeWidth={1.6} strokeDasharray="1.500 4.500" />
        <Circle cx="160" cy="80" r="39" fill="url(#ruby)" stroke="#f5c445" strokeWidth={2.500} />
        <G transform="translate(118.500 38.200) scale(0.830)"><Path d={STAR} fill="url(#gold)" stroke="#5e3c04" strokeWidth={1.2} /></G>
        <Rect x="150" y="10.500" width="20" height="7" rx="3.500" fill="url(#ruby)" stroke="#fff0bd" strokeWidth={1} />
        <Rect x="150" y="143" width="20" height="7" rx="3.500" fill="url(#ruby)" stroke="#fff0bd" strokeWidth={1} />
      </Svg>
    </View>
  );
}
