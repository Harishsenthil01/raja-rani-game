import { useState } from 'react';
import { router } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { backFrom, useRoom } from '../../state/room';
import { Btn, IconBtn, Row, Sheet, T } from '../ui';
import { useSolo } from '../../platform/computer/SoloPlay';
import { tr } from '../../platform/language';

/** Back from the table. A room simply stays open; a running game against the computer asks first, as in every other game. */
export function useGoBack(room) {
  const against = useSolo();
  return () => (against && room.status !== 'finished' ? against.ask() : backFrom(room));
}

/** Against the computer: the game is saved, or it ends here. */
function StopButton() {
  const { ask } = useSolo();
  return <IconBtn icon={LogOut} size={36} label={tr('common.exit')} onPress={ask} />;
}

export default function LeaveButton({ room }) {
  const { emit } = useRoom();
  const [open, setOpen] = useState(false);
  if (room.solo) return room.status === 'finished' ? null : <StopButton />;
  const inGame = ['playing', 'round_end'].includes(room.status);
  const isHost = room.hostId === room.me;
  return (
    <>
      <IconBtn icon={LogOut} label={tr('raja.leave.room')} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={tr('common.leave.title', { code: room.code })}>
        <T v="muted">{[tr(inGame ? 'raja.leave.playing' : 'raja.leave.lobby'), isHost && tr('common.quit.host')].filter(Boolean).join(' ')}</T>
        <Row>
          <Btn title={tr('common.stay')} variant="ghost" flex onPress={() => setOpen(false)} />
          <Btn title={tr('common.leave')} variant="danger" flex onPress={async () => { setOpen(false); await emit('room:leave').catch(() => {}); router.dismissTo('/home'); }} />
        </Row>
        {inGame && isHost && (
          <Btn title={tr('raja.leave.end')} variant="ghost" onPress={async () => { setOpen(false); await emit('game:end').catch(() => {}); }} />
        )}
      </Sheet>
    </>
  );
}
