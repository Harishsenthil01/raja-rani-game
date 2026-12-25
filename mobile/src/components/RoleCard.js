import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown } from 'lucide-react-native';
import Text from '../lib/Text';
import RoleIcon from './RoleIcon';
import { paletteOf, roleName } from '../lib/roles';
import { money } from '../lib/format';
import { C, F } from '../lib/theme';

// Card sizes, as "em" units like a real deck: 6.4 × 9.
export const CARD_EM = { xxs: 6.2, xs: 7.5, sm: 10, tile: 12, md: 15, lg: 21, xl: 30 };
export const cardSize = (size) => ({ w: 6.4 * CARD_EM[size], h: 9 * CARD_EM[size] });

/** A playing card that flips (3D) between its face and the royal back. */
export default function RoleCard({ role, rank, size = 'sm', faceDown = false, showAmount = true }) {
  const em = CARD_EM[size];
  const { w, h } = cardSize(size);
  const flip = useRef(new Animated.Value(faceDown || !role ? 1 : 0)).current;
  const down = faceDown || !role;
  useEffect(() => {
    Animated.spring(flip, { toValue: down ? 1 : 0, useNativeDriver: true, friction: 7, tension: 60 }).start();
  }, [down, flip]);
  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['-180deg', '0deg'] });
  const radius = 0.75 * em;
  const p = paletteOf(role);
  const tiny = em <= CARD_EM.xs;

  return (
    <View style={{ width: w, height: h }}>
      {role && (
        <Animated.View style={[st.face, { width: w, height: h, borderRadius: radius, transform: [{ perspective: 900 }, { rotateY: front }] }]}>
          <LinearGradient colors={['#fffbf1', '#f4e7c8']} style={[st.fill, { width: w, height: h, borderRadius: radius, borderWidth: 0.16 * em, borderColor: p.main }]}>
            <View style={[st.inset, { borderRadius: radius * 0.7, margin: 0.28 * em, borderColor: `${p.main}66` }]} />
            {!tiny && (
              <View style={[st.corner, { top: 0.55 * em, left: 0.6 * em }]}>
                <Text style={{ fontFamily: F.display, fontSize: 0.78 * em, color: p.main }}>{rank}</Text>
                <RoleIcon icon={role.icon} size={0.7 * em} color={p.main} strokeWidth={2.4} />
              </View>
            )}
            <View style={[st.emblemWrap, tiny ? { top: 0, bottom: 0 } : { top: 1.35 * em }]}>
              <LinearGradient colors={[p.main, p.main, p.ink]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ width: (tiny ? 3.9 : 3.3) * em, height: (tiny ? 3.9 : 3.3) * em, borderRadius: 3 * em, alignItems: 'center', justifyContent: 'center' }}>
                <RoleIcon icon={role.icon} size={(tiny ? 2.2 : 1.9) * em} color="#fff" strokeWidth={2.2} />
              </LinearGradient>
            </View>
            {!tiny && (
              <Text numberOfLines={1} style={[st.name, { bottom: (showAmount ? 2.15 : 1.3) * em, fontSize: 1.0 * em, color: p.ink }]}>{roleName(role).toUpperCase()}</Text>
            )}
            {!tiny && showAmount && (
              <View style={[st.amount, { bottom: 0.7 * em, backgroundColor: p.main, borderRadius: em, paddingHorizontal: 0.6 * em, paddingVertical: 0.15 * em }]}>
                <Text style={{ color: '#fff', fontFamily: F.num, fontSize: 0.78 * em }}>{money(role.amount)}</Text>
              </View>
            )}
          </LinearGradient>
        </Animated.View>
      )}
      <Animated.View style={[st.face, { width: w, height: h, borderRadius: radius, transform: [{ perspective: 900 }, { rotateY: back }] }]}>
        <LinearGradient colors={['#7c3aed', '#4c1d95', '#2e1065']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.fill, { width: w, height: h, borderRadius: radius, borderWidth: 0.16 * em, borderColor: '#d9a73d' }]}>
          <View style={[st.backFrame, { margin: 0.42 * em, borderRadius: 0.45 * em, borderWidth: Math.max(1, 0.08 * em) }]}>
            <View style={[st.backBadge, { width: 3.2 * em, height: 3.2 * em, borderRadius: 1.6 * em }]}>
              <Crown size={1.9 * em} color={C.gold2} strokeWidth={2} />
            </View>
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

/** Small pill with a role's icon and name. */
export function RoleChip({ role, small }) {
  const p = paletteOf(role);
  return (
    <View style={[st.chip, { backgroundColor: p.soft, borderColor: p.main }, small && { paddingVertical: 3, paddingHorizontal: 9 }]}>
      <RoleIcon icon={role.icon} size={small ? 13 : 15} color={p.main} strokeWidth={2.6} />
      <Text style={{ fontFamily: F.uiX, fontSize: small ? 12.5 : 14, color: p.ink }}>{roleName(role)}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  face: { position: 'absolute', top: 0, left: 0, backfaceVisibility: 'hidden', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
  fill: { overflow: 'hidden' },
  inset: { ...StyleSheet.absoluteFillObject, borderWidth: 1 },
  corner: { position: 'absolute', alignItems: 'center' },
  emblemWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  name: { position: 'absolute', left: 2, right: 2, textAlign: 'center', fontFamily: F.display, letterSpacing: 0.6 },
  amount: { position: 'absolute', alignSelf: 'center' },
  backFrame: { flex: 1, borderColor: 'rgba(233,185,73,0.7)', alignItems: 'center', justifyContent: 'center' },
  backBadge: { backgroundColor: 'rgba(233,185,73,0.18)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(233,185,73,0.5)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 11, borderRadius: 99, borderWidth: 1.5 },
});
