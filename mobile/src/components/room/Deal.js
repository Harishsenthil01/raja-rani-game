import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../../lib/Text';
import RoleCard from '../RoleCard';
import { Avatar, T } from '../ui';
import { roomHelpers } from '../../state/room';
import { paletteOf, roleName } from '../../lib/roles';
import { rich, tr } from '../../platform/language';
import { money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { bump } from '../../lib/haptics';

function dealLine(r, cfg) {
  const mine = r.deck[r.myRole];
  if (r.myRole === 0) return tr('raja.deal.lead', { role: roleName(r.deck[1]) });
  if (r.myRole === r.deck.length - 1) {
    return tr(cfg.wrongGuessRule === 'swap' ? 'raja.deal.thief.swap' : 'raja.deal.thief');
  }
  return tr('raja.deal.secret', { money: money(mine.amount) });
}

/** Role assignment: your card is dealt face down, then flips to show your secret role. */
export default function Deal({ room }) {
  const r = room.round;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const land = width > height * 1.3 && height < 600;
  const { name, byId } = roomHelpers(room);
  const [flipped, setFlipped] = useState(false);
  const drop = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    setFlipped(false);
    drop.setValue(0);
    bar.setValue(0);
    Animated.spring(drop, { toValue: 1, useNativeDriver: true, friction: 6 }).start();
    Animated.timing(bar, { toValue: 1, duration: 5000, useNativeDriver: false }).start();
    const t = setTimeout(() => { setFlipped(true); bump(); }, 900);
    return () => clearTimeout(t);
  }, [r.number, drop, bar]);
  const mine = r.myRole !== null ? r.deck[r.myRole] : null;
  const seeker = byId.get(r.seekerId);
  const textIn = flipped ? 1 : 0;

  return (
    <View style={[s.wrap, land && s.wrapLand, { paddingTop: insets.top + (land ? 12 : 30), paddingBottom: insets.bottom + (land ? 12 : 30) }]}>
      {!land && <T v="label">{tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}</T>}
      {mine ? (
        <View style={land ? s.landRow : s.col}>
          <Animated.View style={{ transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-300, 0] }) }, { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) }] }}>
            <Pressable onPress={() => setFlipped((f) => !f)} accessibilityLabel={tr('raja.deal.flip')}>
              <RoleCard role={mine} rank={r.myRole + 1} size={land ? 'lg' : 'xl'} faceDown={!flipped} />
            </Pressable>
          </Animated.View>
          <View style={{ alignItems: land ? 'flex-start' : 'center', gap: 10, opacity: textIn, maxWidth: 380 }}>
            {land && <T v="label">{tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}</T>}
            <Text style={[s.title, land && { textAlign: 'left' }]}>{rich('raja.deal.you', { role: <Text key="role" style={{ color: paletteOf(mine).main }}>{roleName(mine)}</Text> })}</Text>
            <T v="muted" style={{ textAlign: land ? 'left' : 'center', maxWidth: 340 }}>{dealLine(r, room.game.config)}</T>
            {land && r.myRole !== 0 && seeker && (
              <View style={s.announce}>
                <Avatar name={seeker.username} size={28} />
                <T v="body">{rich('raja.deal.is', { you: r.seekerId === room.me, name: <Text key="name" style={{ fontFamily: F.uiBold }}>{name(r.seekerId)}</Text>, role: roleName(r.deck[0]) })}</T>
              </View>
            )}
            {land && <View style={[s.track, { width: 240 }]}><Animated.View style={[s.fill, { width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /></View>}
          </View>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={s.title}>{tr('raja.deal.late')}</Text>
          <T v="muted" style={{ textAlign: 'center' }}>{tr('raja.deal.late.text')}</T>
        </View>
      )}
      {!(land && mine) && r.myRole !== 0 && seeker && (
        <View style={s.announce}>
          <Avatar name={seeker.username} size={30} />
          <T v="body">{rich('raja.deal.is', { you: r.seekerId === room.me, name: <Text key="name" style={{ fontFamily: F.uiBold }}>{name(r.seekerId)}</Text>, role: roleName(r.deck[0]) })}</T>
        </View>
      )}
      {!(land && mine) && <View style={s.track}><Animated.View style={[s.fill, { width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: 24 },
  wrapLand: { justifyContent: 'center' },
  col: { alignItems: 'center', gap: 22 },
  landRow: { flexDirection: 'row', alignItems: 'center', gap: 36 },
  title: { fontFamily: F.display, fontSize: 28, color: C.text, textAlign: 'center' },
  announce: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 99, backgroundColor: 'rgba(36,16,76,0.8)', borderWidth: 1, borderColor: 'rgba(233,185,73,0.4)' },
  track: { width: '60%', maxWidth: 260, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  fill: { height: 4, backgroundColor: C.gold2 },
});
