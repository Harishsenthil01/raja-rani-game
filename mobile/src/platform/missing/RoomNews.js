/** In every online room, over whatever is on screen: who is out, and "Are you still there?". */
import * as kit from '../../kit';
import { useRoom } from '../../state/room';
import { StillThere, useRoomNews } from './Missing';

/** `outs`: also say it when somebody simply left (the other games do that at their table). `ui`: Raja Rani brings its own look. */
export default function RoomNews({ room, outs, ui = kit }) {
  const { here } = useRoom();
  useRoomNews(room.news, outs);
  const { missing } = room.players.find((p) => p.userId === room.me) ?? {};
  return <StillThere missing={missing} onHere={here} Sheet={ui.Sheet} Btn={ui.Btn} T={ui.T} />;
}
