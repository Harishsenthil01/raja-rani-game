import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Text from '../../lib/Text';
import { Btn, RiseSheet, Row, Sheet, T } from '../../kit';
import { useToast } from '../../state/toast';
import { StopSheet } from '../../platform/computer/SoloPlay';
import { tr } from '../../platform/language';
import HowTo from './HowTo';
import { seatHelpers, useBingo } from './state';
import { INK, NOTE, PAPER } from './theme';

const { c, f } = PAPER;

export function LeaveSheet(props) {
  if (props.table.solo) return <StopSheet {...props} end={tr('bingo.end')} />;
  return props.table.local ? <PauseSheet {...props} /> : <LeaveRoom {...props} />;
}

/** On one phone nobody is left behind: the match is saved and can go on later. */
function PauseSheet({ open, onClose, table }) {
  const { send } = useBingo();
  const back = () => router.dismissTo('/bingo/pass');
  const end = async () => {
    onClose();
    if (!(await send('bingo:end'))) back(); // nothing had been called, so there is no result to show
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('common.stop.title')}>
      <T v="muted">{tr('common.stop.text', { round: table.match.round })}</T>
      <Row>
        <Btn title={tr('computer.stop.keep')} variant="second" flex onPress={onClose} />
        <Btn title={tr('computer.stop.save')} flex onPress={() => { onClose(); back(); }} />
      </Row>
      <Btn title={tr('bingo.end')} variant="ghost" size="sm" onPress={end} style={{ marginTop: 6 }} />
    </Sheet>
  );
}

/** Leaving: from the lobby, during a match, or (for the host) ending it for everyone. */
function LeaveRoom({ open, onClose, table }) {
  const { send } = useBingo();
  const toast = useToast();
  const playing = table.status === 'playing';
  const host = table.hostId === table.me;
  const leave = async () => {
    onClose();
    router.dismissTo('/bingo');
    await send('bingo:leave').catch((e) => toast(e.message, 'error'));
  };
  const end = async () => {
    onClose();
    await send('bingo:end').catch((e) => toast(e.message, 'error'));
  };
  return (
    <Sheet open={open} onClose={onClose} title={playing ? tr('common.quit.match') : tr('common.leave.title', { code: table.code })}>
      <T v="muted">{[tr(playing ? 'bingo.quit.text' : 'common.quit.room'), host && table.players.length > 1 && tr('common.quit.host')].filter(Boolean).join(' ')}</T>
      <Row>
        <Btn title={tr('common.stay')} variant="second" flex onPress={onClose} />
        <Btn title={tr('common.leave')} variant="danger" flex onPress={leave} />
      </Row>
      {playing && host && <Btn title={tr('bingo.end')} variant="ghost" size="sm" onPress={end} style={{ marginTop: 6 }} />}
    </Sheet>
  );
}

/** Every call so far, round by round, the newest first. */
export function CallsSheet({ open, onClose, table }) {
  const { match } = table;
  const { name } = seatHelpers(table);
  // The call on screen is still being shown, so it isn't listed yet.
  const calls = match.phase === 'called' ? match.calls.slice(0, -1) : match.calls;
  const rounds = [...new Set(calls.map((x) => x.round))].reverse();
  return (
    <Sheet open={open} onClose={onClose} title={tr('bingo.calls.title')} scroll>
      <T v="muted">{calls.length ? tr('bingo.calls.text', { n: calls.length, left: match.mode.numbers - calls.length }) : tr('bingo.calls.none')}</T>
      {rounds.map((round) => (
        <View key={round} style={s.round}>
          <Text style={s.no}>{tr('common.round', { n: round })}</Text>
          {calls.filter((x) => x.round === round).reverse().map((x) => (
            <Row key={x.n} gap={11}>
              <View style={s.slip}><Text style={s.slipText}>{x.number}</Text></View>
              <T v="body" style={{ flex: 1 }} numberOfLines={2}>{x.cause === 'timeout' || x.cause === 'away' ? tr(`bingo.cause.${x.cause}`, { name: name(x.callerId) }) : name(x.callerId)}</T>
              <T v="small">{x.n}</T>
            </Row>
          ))}
        </View>
      ))}
    </Sheet>
  );
}

export function HowSheet({ open, onClose, local, solo }) {
  return <RiseSheet open={open} onClose={onClose} title={tr('common.how')}><HowTo local={local} solo={solo} /></RiseSheet>;
}

const s = StyleSheet.create({
  round: { gap: 7, paddingTop: 9, borderTopWidth: 1.5, borderTopColor: c.line },
  no: { fontFamily: f.display, fontSize: 18, lineHeight: 23, color: INK },
  slip: { width: 40, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1.5, borderColor: INK, backgroundColor: NOTE },
  slipText: { fontFamily: f.uiX, fontSize: 18, lineHeight: 23, color: INK },
});
