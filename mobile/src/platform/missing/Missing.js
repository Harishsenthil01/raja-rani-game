/**
 * Players who are not at the table just now, in every game: `missing` is what the server says about them,
 * { why: 'offline' | 'away' | 'idle', until }. The match waits for their turn until then. Nobody plays for them.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Hourglass, Moon, WifiOff } from 'lucide-react-native';
import Text from '../../lib/Text';
import { warn } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import { tr } from '../language';
import { serverNow } from './clock';

const ICONS = { offline: WifiOff, away: Moon, idle: Hourglass };

/** Seconds until the time to come back is over. */
export function useSecondsLeft(missing) {
  const until = missing?.until ?? null;
  const read = () => (until === null ? 0 : Math.max(0, Math.ceil((until - serverNow()) / 1000)));
  const [left, setLeft] = useState(read);
  useEffect(() => {
    if (until === null) return undefined;
    setLeft(read());
    const t = setInterval(() => setLeft(read()), 500);
    return () => clearInterval(t);
  }, [until]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}

/** "42", or "9m" while there is no hurry. */
const short = (s) => (s > 99 ? tr('common.min', { n: Math.ceil(s / 60) }) : String(s));

/** On a player's picture: why they are missing, and how long the others wait. */
export function MissingPill({ missing, size = 40 }) {
  const left = useSecondsLeft(missing);
  const Icon = ICONS[missing.why] ?? WifiOff;
  const h = Math.max(14, Math.min(19, size * 0.42));
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'flex-end' }]} accessible accessibilityLabel={`${tr(`common.missing.${missing.why}`)}, ${left}`}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: size, backgroundColor: 'rgba(10,8,20,0.5)' }]} />
      <View style={[s.pill, { height: h, borderRadius: h / 2, marginBottom: -h * 0.28 }]}>
        <Icon size={h * 0.62} color="#ffd9a0" strokeWidth={2.8} />
        <Text style={[s.number, { fontSize: h * 0.66, lineHeight: h * 0.9 }]}>{short(left)}</Text>
      </View>
    </View>
  );
}

/** In a list of players: Reconnecting, Away or Not responding. */
export function MissingTag({ missing, style }) {
  const left = useSecondsLeft(missing);
  const Icon = ICONS[missing.why] ?? WifiOff;
  return (
    <View style={s.tag}>
      <Icon size={12} color="#e08a2e" strokeWidth={2.6} />
      <Text style={[style, { color: '#e08a2e' }]}>{tr(`common.missing.${missing.why}`)} {short(left)}</Text>
    </View>
  );
}

/** What the middle of a table says while it waits for somebody, or null. */
export function waitingFor(players, userId, name) {
  const missing = players.find((p) => p.userId === userId)?.missing;
  return missing ? { missing, big: tr('common.missing.wait', { name }), small: tr(`common.missing.${missing.why}`) } : null;
}

/** Says it when somebody is out, or when there are too few players to go on. `outs`: also for those who simply left. */
export function useRoomNews(news, outs = false) {
  const toast = useToast();
  const seen = useRef(news?.id ?? 0);
  useEffect(() => {
    if (!news || news.id === seen.current) return;
    seen.current = news.id;
    if (news.kind === 'too_few') toast(tr('common.missing.few', { n: news.need }), 'error');
    else if (outs) toast(tr(news.why === 'away' ? 'common.missing.out' : 'common.event.left', { name: news.username }));
  }, [news, toast, outs]);
}

/** You are here, but your last turns ran out: one tap, and the others don't have to wait for you any longer. */
export function StillThere({ missing, onHere, Sheet, Btn, T }) {
  const idle = missing?.why === 'idle';
  const left = useSecondsLeft(idle ? missing : null);
  useEffect(() => { if (idle) warn(); }, [idle]);
  return (
    <Sheet open={idle} onClose={onHere} title={tr('common.missing.still')}>
      <T v="muted">{tr('common.missing.still.text', { n: left })}</T>
      <Btn title={tr('common.missing.here')} size="lg" onPress={onHere} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5, backgroundColor: '#2a1c10', borderWidth: 1, borderColor: '#e08a2e' },
  number: { fontWeight: '700', color: '#ffe9c9' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
