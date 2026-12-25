/**
 * Voice chat for any game built with the kit, in that game's own colours: a mic beside your name,
 * a choice of who hears you, a mark on whoever is talking, and a switch for their voices.
 * It talks on the line of the nearest <VoiceProvider> (state/voice.js).
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AudioLines, Check, ChevronDown, Loader, Lock, Mic, MicOff, RefreshCw, Users, Volume2, VolumeX, WifiOff } from 'lucide-react-native';
import Text from '../lib/Text';
import { Avatar, Btn, IconBtn, Sheet, T, useKit } from './index';
import { useVoice } from '../state/voice';
import Fit from '../lib/Fit';
import { tap } from '../lib/haptics';
import { ThinkingDots, useThinking } from '../platform/computer/Robot';
import { tr } from '../platform/language';

function usePulse(on) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) {
      v.setValue(0);
      return undefined;
    }
    const step = (toValue) => Animated.timing(v, { toValue, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return v;
}

/**
 * Your mic. Tap to talk, tap again to stop. The label beside it, or a long press, chooses who hears you.
 * compact  shows that label as an icon, where there is little room
 */
export function MicButton({ room, size = 42, compact, style }) {
  const k = useKit();
  const v = useVoice();
  const [choosing, setChoosing] = useState(false);
  const pulse = usePulse(!!v?.live);
  if (!v?.available) return null;
  const only = v.target === null ? null : room.players.find((p) => p.userId === v.target)?.username;
  const who = only ?? tr('common.everyone');
  const on = only ? k.c.gold : k.c.good;
  // Nobody can hear this yet: said here, so that people don't talk to themselves.
  const alone = v.live && v.missing.length > 0 && v.missing.length === room.players.filter((p) => p.userId !== room.me && p.online && !p.left && (v.target === null || v.target === p.userId)).length;
  const open = () => { tap(); setChoosing(true); };
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7 }, style]}>
      <View style={{ width: size, height: size }}>
        {v.live && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: on, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }] }]} />}
        <Pressable
          onPress={() => { tap(); v.toggle(); }}
          onLongPress={open}
          disabled={v.busy}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={v.live ? tr('common.voice.live', { who }) : tr('common.voice.on')}
          style={({ pressed }) => [s.mic, { width: size, height: size, borderRadius: size / 2, backgroundColor: v.live ? on : k.c.well, borderColor: v.live ? '#ffffff' : k.c.line2, opacity: v.busy ? 0.5 : pressed ? 0.75 : 1 }]}
        >
          {v.live ? <Mic size={size * 0.5} color="#0b0b10" strokeWidth={2.6} /> : <MicOff size={size * 0.48} color={k.c.text} strokeWidth={2.2} />}
        </Pressable>
      </View>
      <Pressable onPress={open} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('common.voice.to', { who })} style={({ pressed }) => [s.to, { borderColor: only ? k.c.gold : k.c.line2, backgroundColor: k.c.well, opacity: pressed ? 0.7 : 1 }]}>
        {(only || compact) && <View>{only ? <Lock size={compact ? 14 : 11} color={k.c.gold} strokeWidth={2.6} /> : <Users size={14} color={v.live ? on : k.c.text} strokeWidth={2.4} />}</View>}
        {!compact && <Fit style={{ fontFamily: k.f.uiBold, fontSize: 12.5, color: alone ? k.c.muted : v.live ? on : k.c.text, flexShrink: 1 }} min={0.72}>{alone ? tr('common.voice.connecting') : who}</Fit>}
        <View><ChevronDown size={13} color={k.c.muted} /></View>
      </Pressable>
      <TalkToSheet room={room} open={choosing} onClose={() => setChoosing(false)} />
    </View>
  );
}

/** A player's voice as an icon and a word: speaking, mic on, mic off, or what is wrong with the connection. */
const STATUS = { speaking: [AudioLines, 'good'], on: [Mic, 'good'], muted: [MicOff, 'muted'], connecting: [Loader, 'gold'], again: [RefreshCw, 'gold'], failed: [WifiOff, 'bad'], away: [WifiOff, 'faint'] };
export function VoiceStatus({ userId, style }) {
  const k = useKit();
  const v = useVoice();
  if (!v?.available) return null;
  const status = v.statusOf(userId);
  const [Icon, color] = STATUS[status];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 4 }, style]} accessible accessibilityLabel={tr(`common.voice.is.${status}`)}>
      <Icon size={13} color={k.c[color]} strokeWidth={2.6} />
      <Text style={{ flexShrink: 1, fontFamily: k.f.uiSemi, fontSize: 13, lineHeight: 17, color: k.c[color] }}>{tr(`common.voice.is.${status}`)}</Text>
    </View>
  );
}

function TalkToSheet({ room, open, onClose }) {
  const v = useVoice();
  const k = useKit();
  const others = room.players.filter((p) => p.userId !== room.me);
  const choose = (to) => {
    tap();
    v.setTarget(to);
    if (!v.live) v.start(to);
    onClose();
  };
  const row = (to, title, sub, icon) => (
    <Pressable
      key={to ?? 'all'}
      onPress={() => choose(to)}
      accessibilityRole="radio"
      accessibilityState={{ selected: v.target === to }}
      accessibilityLabel={typeof sub === 'string' ? `${title}. ${sub}` : title}
      style={({ pressed }) => [s.row, { borderRadius: k.slant ? 9 : 16, borderColor: v.target === to ? k.c.accent : k.c.line, backgroundColor: v.target === to ? k.c.accentSoft : 'transparent', opacity: pressed ? 0.7 : 1 }]}
    >
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}><T v="bold" fit>{title}</T>{typeof sub === 'string' ? <T v="small">{sub}</T> : sub}</View>
      {v.target === to && <Check size={18} color={k.c.accent} strokeWidth={3} />}
    </Pressable>
  );
  return (
    <Sheet open={open} onClose={onClose} title={tr('common.voice.title')} scroll>
      <T v="muted">{tr('common.voice.text')}</T>
      {row(null, tr('common.everyone'), tr('common.voice.all'), <View style={[s.all, { backgroundColor: k.c.good }]}><Users size={18} color="#0b0b10" strokeWidth={2.4} /></View>)}
      {others.map((p) => row(p.userId, p.username, <VoiceStatus userId={p.userId} />, <Avatar name={p.username} size={36} online={p.online} />))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T v="small">{tr('common.voice.you')}</T><VoiceStatus userId={room.me} /></View>
      {v.live && <Btn title={tr('common.voice.off')} icon={MicOff} variant="second" onPress={() => { v.stop(); onClose(); }} />}
    </Sheet>
  );
}

/** On a player while they talk: to everyone, privately to you, or privately to someone else. */
export function TalkBadge({ userId, size = 20, label, style }) {
  const k = useKit();
  const v = useVoice();
  const t = v?.talking(userId);
  const pulse = usePulse(!!t);
  const thinking = useThinking(userId); // against the computer nobody talks, and this is where it shows whose turn it is
  if (thinking) return <ThinkingDots size={size} style={style} />;
  if (!t) return null;
  const mine = t.to !== undefined; // my own private talk
  const heard = t.speaking && !t.trying && (!t.private || t.toMe || mine); // it only moves while something is said, and that reaches this phone
  const says = t.trying ? tr('common.voice.connecting') : tr(t.private ? (t.toMe ? 'common.voice.toYou' : 'common.voice.private') : t.speaking ? 'common.voice.talking' : 'common.voice.mic');
  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityLabel={says}
      style={[s.badge, { height: size, minWidth: size, borderRadius: size / 2, backgroundColor: t.trying ? '#9a9cae' : !t.private ? k.c.good : t.toMe || mine ? k.c.gold : '#9a9cae', transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, heard ? 1.16 : 1] }) }] }, style]}
    >
      {t.private ? <Lock size={size * 0.52} color="#0b0b10" strokeWidth={2.8} /> : <Mic size={size * 0.58} color="#0b0b10" strokeWidth={2.8} />}
      {label && <Text style={{ fontFamily: k.f.uiBold, fontSize: 11.5, color: '#0b0b10' }}>{says}</Text>}
    </Animated.View>
  );
}

/** Turns everyone else's voices on or off on this phone. */
export function SoundButton({ size = 40 }) {
  const k = useKit();
  const v = useVoice();
  if (!v?.available) return null;
  return <IconBtn icon={v.muted ? VolumeX : Volume2} size={size} color={v.muted ? k.c.bad : undefined} label={tr(v.muted ? 'common.voice.sound.on' : 'common.voice.sound.off')} onPress={v.toggleMuted} />;
}

const s = StyleSheet.create({
  mic: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  to: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 9, borderRadius: 14, borderWidth: 1, maxWidth: 112 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 1 },
  all: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4 },
});
