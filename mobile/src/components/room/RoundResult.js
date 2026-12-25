import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ListOrdered, Play, Trophy } from 'lucide-react-native';
import Text from '../../lib/Text';
import { useRoom, whereOf } from '../../state/room';
import { useToast } from '../../state/toast';
import { RoundResultPage } from './RoundCards';
import { Btn, Header, Row } from '../ui';
import LeaveButton, { useGoBack } from './LeaveButton';
import { scoredPlayers } from '../Scoreboard';
import { MicButton } from '../Voice';
import { C, F } from '../../lib/theme';
import { tr } from '../../platform/language';

const MIN_PLAYERS = 3;

export default function RoundResult({ room }) {
  const goBack = useGoBack(room);
  const { emit, connected } = useRoom();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const game = room.game;
  const last = game.history[game.history.length - 1];
  const deck = room.round.deck;
  const isHost = room.hostId === room.me;
  const hostOnline = room.players.find((p) => p.userId === room.hostId)?.online;
  const canDeal = isHost || !hostOnline;
  const standings = scoredPlayers(room).filter((p) => p.userId in game.totals).map((p) => ({ id: p.userId, total: game.totals[p.userId], name: p.username, left: p.left }));
  const left = game.totalRounds - game.roundsPlayed;
  // Someone may leave while the results are up. With fewer than three nobody can be dealt in.
  const here = room.players.filter((p) => !p.left).length;
  const short = here < MIN_PLAYERS;

  const next = async () => {
    setBusy(true);
    try { await emit('game:next'); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <RoundResultPage
      header={<Header title={tr('raja.res.done', { n: last.number })} warn={!connected} sub={!connected ? whereOf(room, connected) : short ? tr('raja.res.few', { players: tr('common.players', { n: here }), n: MIN_PLAYERS }) : tr('raja.res.toGo', { rounds: tr('common.rounds', { n: left }) })} onBack={goBack} right={<Row gap={8}><MicButton room={room} size={40} showTarget={false} /><LeaveButton room={room} /></Row>} />}
      results={last.results}
      deck={deck}
      nameOf={(r) => (r.userId === room.me ? tr('common.you') : r.username)}
      rows={standings}
      me={room.me}
      right={(
        <Pressable onPress={() => router.push('/scores')} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <ListOrdered size={16} color={C.gold2} /><Text style={st.link}>{tr('raja.res.board')}</Text>
        </Pressable>
      )}
      action={canDeal ? <Btn title={short ? tr('raja.res.final') : tr('raja.res.deal', { n: last.number + 1 })} icon={short ? Trophy : Play} loading={busy} onPress={next} /> : (
        <View style={st.waiting}><Text style={st.waitingText}>{tr(short ? 'raja.res.waitHost' : 'raja.res.hostNext')}</Text></View>
      )}
    />
  );
}

const st = StyleSheet.create({
  link: { fontFamily: F.uiBold, fontSize: 13.5, color: C.gold2 },
  waiting: { height: 54, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30,12,64,0.6)' },
  waitingText: { fontFamily: F.uiSemi, fontSize: 14, color: C.muted },
});
