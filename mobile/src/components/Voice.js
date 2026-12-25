import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AudioLines, Check, ChevronDown, Loader, Lock, Mic, MicOff, RefreshCw, Users, Volume2, VolumeX, WifiOff } from 'lucide-react-native';
import Text from '../lib/Text';
import { useVoice } from '../state/voice';
import { Avatar, IconBtn, Sheet, T } from './ui';
import Fit from '../lib/Fit';
import { C, F } from '../lib/theme';
import { tap } from '../lib/haptics';
import { ThinkingDots, useThinking } from '../platform/computer/Robot';
import { tr } from '../platform/language';

function usePulse(on) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) { v.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
      Animated.timing(v, { toValue: 0, duration: 650, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return v;
}

/** Round mic button. Tap: talk / stop. Long-press: choose who hears you. */
export function MicButton({ room, size = 50, showTarget = true, row = false }) {
  const v = useVoice();
  const [picking, setPicking] = useState(false);
  const pulse = usePulse(v?.live);
  if (!v?.available) return null;
  const targetName = (v.target !== null && room.players.find((p) => p.userId === v.target)?.username) || tr('common.everyone');
  // Nobody can hear this yet: said here, so that people don't talk to themselves.
  const alone = v.live && v.missing.length > 0 && v.missing.length === room.players.filter((p) => p.userId !== room.me && p.online && !p.left && (v.target === null || v.target === p.userId)).length;
  return (
    <View style={[{ alignItems: 'center', gap: 5 }, row && { flexDirection: 'row-reverse', gap: 8 }]}>
      <View style={{ width: size, height: size }}>
        {v.live && (
          <Animated.View pointerEvents="none" style={[st.halo, { width: size, height: size, borderRadius: size / 2, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }]} />
        )}
        <Pressable
          onPress={() => { tap(); v.toggle(); }}
          onLongPress={() => { tap(); setPicking(true); }}
          disabled={v.busy}
          accessibilityRole="button"
          accessibilityLabel={v.live ? tr('common.voice.live', { who: targetName }) : tr('common.voice.on')}
          hitSlop={6}
        >
          <LinearGradient
            colors={v.live ? (v.target === null ? ['#5eead4', '#059669'] : ['#f6d488', '#c48a22']) : ['rgba(120,70,200,0.9)', 'rgba(60,26,120,0.95)']}
            style={[st.btn, { width: size, height: size, borderRadius: size / 2 }, v.live && { borderColor: '#fff' }]}
          >
            {v.live ? <Mic size={size * 0.46} color="#0b0421" strokeWidth={2.6} /> : <MicOff size={size * 0.44} color={C.text} />}
          </LinearGradient>
        </Pressable>
      </View>
      {showTarget && (
        <Pressable onPress={() => { tap(); setPicking(true); }} style={[st.to, v.target !== null && { borderColor: C.gold }]} accessibilityRole="button" accessibilityLabel={tr('common.voice.to', { who: targetName })} hitSlop={6}>
          {v.target !== null && <Lock size={10} color={C.gold2} />}
          <Fit style={[st.toText, v.live && { color: alone ? C.muted : v.target === null ? '#5eead4' : C.gold2 }]} min={0.75}>{alone ? tr('common.voice.connecting') : targetName}</Fit>
          <ChevronDown size={11} color={C.muted} />
        </Pressable>
      )}
      <TalkToSheet room={room} open={picking} onClose={() => setPicking(false)} />
    </View>
  );
}

/** A player's voice as an icon and a word: speaking, mic on, mic off, or what is wrong with the connection. */
const STATUS = { speaking: [AudioLines, C.good], on: [Mic, C.good], muted: [MicOff, C.muted], connecting: [Loader, C.gold2], again: [RefreshCw, C.gold2], failed: [WifiOff, C.bad], away: [WifiOff, C.faint] };
export function VoiceStatus({ userId, style }) {
  const v = useVoice();
  if (!v?.available) return null;
  const status = v.statusOf(userId);
  const [Icon, color] = STATUS[status];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 4 }, style]} accessible accessibilityLabel={tr(`common.voice.is.${status}`)}>
      <Icon size={13} color={color} strokeWidth={2.6} />
      <Text style={{ flexShrink: 1, fontFamily: F.uiSemi, fontSize: 13, lineHeight: 17, color }}>{tr(`common.voice.is.${status}`)}</Text>
    </View>
  );
}

/** Pick who hears you: the whole table, or one player privately. */
export function TalkToSheet({ room, open, onClose }) {
  const v = useVoice();
  if (!v) return null;
  const others = room.players.filter((p) => !p.left && p.userId !== room.me);
  const choose = (to) => {
    tap();
    v.setTarget(to);
    if (!v.live) v.start(to);
    onClose();
  };
  const Row = ({ to, title, sub, icon }) => {
    const on = v.target === to;
    return (
      <Pressable onPress={() => choose(to)} style={[st.row, on && st.rowOn]} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title}>
        {icon}
        <View style={{ flex: 1 }}>
          <T v="bold">{title}</T>
          {typeof sub === 'string' ? <T v="small">{sub}</T> : sub}
        </View>
        {on && <Check size={18} color={C.gold2} />}
      </Pressable>
    );
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('common.voice.title')}>
      <T v="muted">{tr('common.voice.text')}</T>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
        <Row to={null} title={tr('common.everyone')} sub={tr('common.voice.all')} icon={<View style={st.all}><Users size={18} color={C.goldInk} /></View>} />
        {others.map((p) => (
          <Row key={p.userId} to={p.userId} title={p.username} sub={<VoiceStatus userId={p.userId} />} icon={<Avatar name={p.username} size={36} online={p.online} />} />
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T v="small">{tr('common.voice.you')}</T><VoiceStatus userId={room.me} /></View>
      </ScrollView>
      {v.live && (
        <Pressable onPress={() => { v.stop(); onClose(); }} style={st.stop}><MicOff size={16} color={C.bad} /><Text style={st.stopText}>{tr('common.voice.off')}</Text></Pressable>
      )}
    </Sheet>
  );
}

/** Small badge next to a player while they talk: everyone, privately to you, or privately to someone else. */
export function TalkBadge({ userId, style }) {
  const v = useVoice();
  const s = v?.talking(userId);
  const pulse = usePulse(!!s);
  const thinking = useThinking(userId); // against the computer nobody talks, and this is where it shows whose turn it is
  if (thinking) return <ThinkingDots size={20} style={style} />;
  if (!s) return null;
  const heard = s.speaking && !s.trying && (!s.private || s.toMe || s.to !== undefined); // it only moves while something is said, and that reaches this phone
  const bg = s.trying ? 'rgba(120,100,160,0.95)' : !s.private ? C.good : s.toMe ? C.gold2 : 'rgba(120,100,160,0.95)';
  return (
    <Animated.View pointerEvents="none" style={[st.badge, s.private && { width: s.toMe ? 57 : 63 }, { backgroundColor: bg, transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, heard ? 1.15 : 1] }) }] }, style]}>
      {s.private ? <Lock size={10} color="#0b0421" strokeWidth={2.6} /> : <Mic size={11} color="#0b0421" strokeWidth={2.8} />}
      {s.private && <Text style={st.badgeText} numberOfLines={1}>{tr(s.toMe ? 'common.voice.toYou' : 'common.voice.private')}</Text>}
    </Animated.View>
  );
}

/** Turn everyone else's voices on or off on this phone. */
export function SoundButton() {
  const v = useVoice();
  if (!v?.available) return null;
  return <IconBtn icon={v.muted ? VolumeX : Volume2} color={v.muted ? C.bad : C.text} label={tr(v.muted ? 'common.voice.sound.on' : 'common.voice.sound.off')} onPress={() => { tap(); v.toggleMuted(); }} />;
}

const st = StyleSheet.create({
  halo: { position: 'absolute', top: 0, left: 0, backgroundColor: 'rgba(94,234,212,0.55)' },
  btn: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(233,185,73,0.55)', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 6, elevation: 6 },
  to: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 96, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9, borderWidth: 1, borderColor: C.line2, backgroundColor: 'rgba(20,8,44,0.9)' },
  toText: { fontFamily: F.numSemi, fontSize: 11.5, letterSpacing: 0.4, color: C.text, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  rowOn: { borderColor: C.gold, backgroundColor: 'rgba(233,185,73,0.12)' },
  all: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.gold2, alignItems: 'center', justifyContent: 'center' },
  stop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  stopText: { fontFamily: F.uiBold, fontSize: 14, color: C.bad },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 20, minWidth: 20, paddingHorizontal: 5, borderRadius: 10, justifyContent: 'center', borderWidth: 1.5, borderColor: '#1a0838' },
  badgeText: { fontFamily: F.num, fontSize: 10.5, color: '#0b0421', letterSpacing: 0.3 },
});
