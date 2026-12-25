import { View } from 'react-native';
import { router } from 'expo-router';
import Text from '../../lib/Text';
import { Btn, RiseSheet, Row, Sheet, T, useKit } from '../../kit';
import { useToast } from '../../state/toast';
import { StopSheet } from '../../platform/computer/SoloPlay';
import HowTo from './HowTo';
import { statName } from './labels';
import { seatHelpers, useWwe } from './state';
import { themed } from './skin';

export function LeaveSheet(props) {
  const { tr } = useLook();
  if (props.table.solo) return <StopSheet {...props} end={tr('wwe.end')} />;
  return props.table.local ? <PauseSheet {...props} /> : <LeaveRoom {...props} />;
}

/** On one phone nobody is left behind: the match is saved and can go on later. */
function PauseSheet({ open, onClose, table }) {
  const { base, gameId, tr } = useLook();
  const { send } = useWwe();
  const back = () => router.dismissTo(`${base}/pass`);
  const end = async () => {
    onClose();
    if (!(await send(`${gameId}:end`))) back(); // nothing had been played, so there is no result to show
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('common.stop.title')}>
      <T v="muted">{tr('common.stop.text', { round: table.match.round })}</T>
      <Row>
        <Btn title={tr('computer.stop.keep')} variant="second" flex onPress={onClose} />
        <Btn title={tr('computer.stop.save')} flex onPress={() => { onClose(); back(); }} />
      </Row>
      <Btn title={tr('wwe.end')} variant="ghost" size="sm" onPress={end} />
    </Sheet>
  );
}

/** Leaving: from the lobby, mid-match, or (for the host) ending it for everyone. */
function LeaveRoom({ open, onClose, table }) {
  const { base, gameId, tr } = useLook();
  const { send } = useWwe();
  const toast = useToast();
  const playing = table.status === 'playing';
  const host = table.hostId === table.me;
  const out = playing && table.match.out.some((o) => o.userId === table.me);
  const leave = async () => {
    onClose();
    router.dismissTo(base);
    await send(`${gameId}:leave`).catch((e) => toast(e.message, 'error'));
  };
  const end = async () => {
    onClose();
    await send(`${gameId}:end`).catch((e) => toast(e.message, 'error'));
  };
  return (
    <Sheet open={open} onClose={onClose} title={playing ? tr('common.quit.match') : tr('common.leave.title', { code: table.code })}>
      <T v="muted">
        {[tr(!playing ? 'common.quit.room' : out ? 'wwe.quit.out' : 'wwe.quit.text'), host && table.players.length > 1 && tr('common.quit.host')].filter(Boolean).join(' ')}
      </T>
      <Row>
        <Btn title={tr('common.stay')} variant="second" flex onPress={onClose} />
        <Btn title={tr('common.leave')} variant="danger" flex onPress={leave} />
      </Row>
      {playing && host && <Btn title={tr('wwe.end')} variant="ghost" size="sm" onPress={end} />}
    </Sheet>
  );
}

/** The last few rounds. */
export function LogSheet({ open, onClose, table }) {
  const { s, tr } = useLook();
  const k = useKit();
  const { match } = table;
  const { name } = seatHelpers(table);
  const you = (id) => id === table.me && !table.local;
  const stat = (key) => { const a = match.attributes.find((x) => x.key === key); return a ? statName(a) : key; };
  // The result on screen is still being shown, so it isn't listed until it is over.
  const list = match.recent.slice(0, match.phase === 'reveal' ? -1 : undefined).reverse();
  return (
    <Sheet open={open} onClose={onClose} title={tr('wwe.log.title')} scroll>
      {!list.length && <T v="muted">{tr('wwe.log.none')}</T>}
      {list.map((r, i) => (
        <View key={i} style={[s.row, { borderTopColor: k.c.line, borderTopWidth: i ? 1 : 0 }]}>
          <Text style={{ width: 34, fontFamily: k.f.num, fontSize: 20, color: k.c.faint }}>{r.round}</Text>
          <View style={{ flex: 1 }}>
            <T v="bold">{r.winnerId === null ? tr('wwe.log.tie') : tr('wwe.log.won', { you: you(r.winnerId), name: name(r.winnerId), cards: tr('common.cards', { n: r.collected }) })}</T>
            <T v="small">{tr(r.cause === 'timeout' ? 'wwe.log.timeout' : 'wwe.log.player', { you: you(r.callerId), name: name(r.callerId), stat: stat(r.stat).toLowerCase() })}</T>
          </View>
        </View>
      ))}
    </Sheet>
  );
}

/** `playing`: opened in a room or a match. Then nothing in it leads away from there. */
export function HowSheet({ open, onClose, local, solo, playing }) {
  const { base, tr } = useLook();
  const credits = () => { onClose(); router.push(`${base}/credits`); };
  return <RiseSheet open={open} onClose={onClose} title={tr('common.how')}><HowTo local={local} solo={solo} onCredits={playing ? undefined : credits} /></RiseSheet>;
}

const useLook = themed((c, f) => ({ row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 } }));
