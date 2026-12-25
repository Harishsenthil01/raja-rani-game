import { router } from 'expo-router';
import { activeGame } from '../../db/repo';
import Resume from '../../games/raja-rani/Resume';
import { PALACE } from '../../games/raja-rani/theme';
import { Kit } from '../../kit';
import FriendsPage from '../../platform/FriendsPage';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { useAuth } from '../../state/auth';
import { useRoom } from '../../state/room';

/** The way back into the room you are in. */
export const RoomResumeBar = ({ room }) => (room ? <Resume title={tr('raja.backTo', { code: room.code })} text={`${tr(`raja.status.${room.status}`)}, ${tr('common.players', { n: room.players.filter((p) => !p.left).length })}`} onPress={() => router.push(`/room/${room.code}`)} /> : null);

const stoppedAt = async () => { const { state } = (await activeGame()) ?? {}; return state && state.stage !== 'final' ? state.round?.number ?? 1 : null; };

/** Raja Rani with friends. A new room gets the roles, amounts and rules that were saved last. */
export default function Friends() {
  useLanguage();
  const { savedConfig, meta } = useAuth();
  const { room, emit, connected } = useRoom();
  return (
    <Kit theme={PALACE}>
      <FriendsPage
        id="raja-rani" event="room" base="" pass="/offline" live={{ table: room, connected, send: emit, game: meta }} limits={{ minPlayers: 3, maxPlayers: 5 }}
        rules={() => savedConfig ?? meta?.defaultConfig} resume={<RoomResumeBar room={room} />} unfinished={stoppedAt}
      />
    </Kit>
  );
}
