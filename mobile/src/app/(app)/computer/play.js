import { useLanguage } from '../../../platform/language/TranslationProvider';
import { RoomMain } from '../room/[code]';
import SidewaysBar from '../../../components/room/SidewaysBar';
import SoloTable from '../../../games/raja-rani/computer/Table';
import { solo } from '../../../games/raja-rani/computer/match';
import SoloPlay from '../../../platform/computer/SoloPlay';

/** The table against the computer. It takes up the game that was just started, or the one that was left open. */
export default function RajaRaniSoloPlay() {
  useLanguage();
  return <SoloPlay solo={solo} base="/computer" asks>{(room) => <SoloTable><SidewaysBar /><RoomMain key={room.game.startedAt} room={room} /></SoloTable>}</SoloPlay>;
}
