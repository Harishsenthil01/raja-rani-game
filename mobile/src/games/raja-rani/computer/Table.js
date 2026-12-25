import { RoomCtx } from '../../../state/room';
import { solo } from './match';

const MOVES = { 'game:guess': solo.play, 'game:next': solo.next, 'game:end': solo.endNow, 'game:again': solo.again, 'room:leave': solo.close };
const room = { room: null, socket: null, connected: true, serverNow: Date.now, emit: async (event, payload) => MOVES[event](payload) };

/** Lets the room screens show a game against the computer (see match.js) as if it were an online room. */
export default function SoloTable({ children }) {
  return <RoomCtx.Provider value={room}>{children}</RoomCtx.Provider>;
}
