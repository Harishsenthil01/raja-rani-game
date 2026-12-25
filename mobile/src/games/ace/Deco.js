/** The room: its wallpaper, the felt of the table, and the thin brass lines on everything. */
import { Image, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import Suit from './Suit';
import { BRASS, CLUB } from './theme';
import { tr } from '../../platform/language';

const { c, f } = CLUB;
const HALL = require('../../../assets/ace/hall.jpg');
const FELT = require('../../../assets/ace/felt.jpg');
const EMBLEM = require('../../../assets/ace/emblem.png');

export const Hall = () => <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}><Image source={HALL} style={s.fill} resizeMode="cover" fadeDuration={0} /></View>;

/** The table: felt, with a brass line inlaid round the edge and a square set into each corner. */
export function Felt({ inset = 5 }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0a3b2b' }]} pointerEvents="none">
      <Image source={FELT} style={s.fill} resizeMode="cover" fadeDuration={0} />
      <View style={[s.inlay, { left: inset, right: inset, top: inset, bottom: inset }]} />
      {CORNERS.map(([x, y]) => <View key={x + y} style={[s.square, { [x]: inset - 4, [y]: inset - 4 }]} />)}
    </View>
  );
}
const CORNERS = [['left', 'top'], ['right', 'top'], ['left', 'bottom'], ['right', 'bottom']];

/** A second line inside a panel, with a square in each corner. Put it first in the panel. */
export function Inlay({ inset = 5, color = 'rgba(233,196,117,0.3)', back = '#0a2f22' }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, borderWidth: 1, borderColor: color, borderRadius: 5 }} />
      {CORNERS.map(([x, y]) => <View key={x + y} style={{ position: 'absolute', [x]: inset - 3, [y]: inset - 3, width: 9, height: 9, borderWidth: 1, borderColor: color, backgroundColor: back, transform: [{ rotate: '45deg' }] }} />)}
    </View>
  );
}

/** The same for the shared pages, which only say how strong a panel is. */
export const Panels = ({ tone }) => <Inlay back={tone === 'strong' ? '#0d3829' : undefined} />;

/** A brass line with a suit in the middle. */
export const Rule = ({ suit = 'S', w = 150, style }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, width: w }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    <View style={s.line} /><Suit suit={suit} size={11} color={BRASS} /><View style={s.line} />
  </View>
);

export const Emblem = ({ size = 96, style }) => <Image source={EMBLEM} style={[{ width: size, height: size }, style]} resizeMode="contain" fadeDuration={0} accessibilityLabel="Ace of Spades" />;

/** The name of the game: ACE, and IN CARDS between two lines. */
export function Title({ size = 74 }) {
  return (
    <View style={{ alignItems: 'center' }} accessible accessibilityRole="header" accessibilityLabel={tr('common.game.ace')}>
      <Text style={{ fontFamily: f.display, fontSize: size, lineHeight: size * 1.12, letterSpacing: size * 0.05, marginRight: -size * 0.05, color: '#fffaf0', textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: size * 0.04 }, textShadowRadius: size * 0.09 }} allowFontScaling={false}>ACE</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.11, marginTop: -size * 0.05 }}>
        <View style={{ width: size * 0.34, height: 1.4, backgroundColor: BRASS }} />
        <Text style={{ fontFamily: f.uiBold, fontSize: size * 0.245, lineHeight: size * 0.33, letterSpacing: size * 0.075, marginRight: -size * 0.075, color: '#f3d692' }} allowFontScaling={false}>IN CARDS</Text>
        <View style={{ width: size * 0.34, height: 1.4, backgroundColor: BRASS }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  inlay: { position: 'absolute', borderWidth: 1.4, borderColor: 'rgba(233,196,117,0.42)', borderRadius: 3 },
  square: { position: 'absolute', width: 11, height: 11, borderWidth: 1.4, borderColor: 'rgba(233,196,117,0.55)', backgroundColor: '#0a3b2b', transform: [{ rotate: '45deg' }] },
  line: { flex: 1, height: 1, backgroundColor: 'rgba(233,196,117,0.5)' },
});
