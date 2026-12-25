import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Btn, RiseSheet, Row, Sheet, T } from '../../kit';
import { useToast } from '../../state/toast';
import { StopSheet } from '../../platform/computer/SoloPlay';
import { tr } from '../../platform/language';
import HowTo from './HowTo';
import { Collections, Rounds, Sequence, rowsOf } from './Penalties';
import { seatHelpers, useAce } from './state';

export function LeaveSheet(props) {
  if (props.table.solo) return <StopSheet {...props} end={tr('ace.end')} />;
  return props.table.local ? <PauseSheet {...props} /> : <LeaveRoom {...props} />;
}

/** On one phone nobody is left behind: the match is saved and can go on later. */
function PauseSheet({ open, onClose, table }) {
  const { send } = useAce();
  const back = () => router.dismissTo('/ace/pass');
  const end = async () => {
    onClose();
    if (!(await send('ace:end'))) back(); // no round was over, so there is no result to show
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('common.stop.title')}>
      <T v="muted">{tr('common.stop.text', { round: table.match.round })}</T>
      <Row>
        <Btn title={tr('computer.stop.keep')} variant="second" flex onPress={onClose} />
        <Btn title={tr('computer.stop.save')} flex onPress={() => { onClose(); back(); }} />
      </Row>
      <Btn title={tr('ace.end')} variant="ghost" size="sm" onPress={end} style={{ marginTop: 6 }} />
    </Sheet>
  );
}

/** Leaving: from the lobby, during a match, or (for the host) ending it for everyone. */
function LeaveRoom({ open, onClose, table }) {
  const { send } = useAce();
  const toast = useToast();
  const playing = table.status === 'playing';
  const host = table.hostId === table.me;
  const leave = async () => {
    onClose();
    router.dismissTo('/ace');
    await send('ace:leave').catch((e) => toast(e.message, 'error'));
  };
  const end = async () => {
    onClose();
    await send('ace:end').catch((e) => toast(e.message, 'error'));
  };
  return (
    <Sheet open={open} onClose={onClose} title={playing ? tr('common.quit.match') : tr('common.leave.title', { code: table.code })}>
      <T v="muted">{[tr(playing ? 'ace.quit.text' : 'common.quit.room'), host && table.players.length > 1 && tr('common.quit.host')].filter(Boolean).join(' ')}</T>
      <Row>
        <Btn title={tr('common.stay')} variant="second" flex onPress={onClose} />
        <Btn title={tr('common.leave')} variant="danger" flex onPress={leave} />
      </Row>
      {playing && host && <Btn title={tr('ace.end')} variant="ghost" size="sm" onPress={end} style={{ marginTop: 6 }} />}
    </Sheet>
  );
}

/** Everything about the penalty cards: who has which, the order they come in, and the rounds so far. */
export function BoardSheet({ open, onClose, table }) {
  const [width, setWidth] = useState(0);
  const { match } = table;
  const helpers = seatHelpers(table);
  const done = match.log.length;
  const loser = (round) => { const x = match.log.find((e) => e.round === round); return x && helpers.name(x.loserId); };
  return (
    <Sheet open={open} onClose={onClose} title={tr('ace.penaltyTitle')} scroll>
      <T v="muted">{tr(done === 0 ? 'ace.sheet.first' : match.phase === 'result' ? 'ace.sheet.done' : 'ace.sheet.playing', { done, rounds: match.rounds, round: match.round })}</T>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 14 }}>
        {width > 0 && (
          <>
            <Collections rows={rowsOf(match, helpers)} width={width} />
            <View style={{ gap: 9 }}>
              <T v="h2">{tr('ace.sheet.order')}</T>
              <Sequence round={match.round} rounds={match.rounds} loser={loser} width={width} playing={match.phase !== 'result'} />
            </View>
            {done > 0 && <View><T v="h2">{tr('ace.sheet.rounds')}</T><Rounds log={[...match.log].reverse()} name={helpers.name} /></View>}
          </>
        )}
      </View>
    </Sheet>
  );
}

export function HowSheet({ open, onClose, local, solo }) {
  return <RiseSheet open={open} onClose={onClose} title={tr('common.how')}><HowTo local={local} solo={solo} /></RiseSheet>;
}
