import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useRoom } from '../state/room.jsx';
import { Empty, Spinner } from '../components/ui.jsx';
import { DoorOpen } from 'lucide-react';
import Lobby from './room/Lobby.jsx';
import Deal from './room/Deal.jsx';
import Game from './room/Game.jsx';
import RoundResult from './room/RoundResult.jsx';
import Final from './room/Final.jsx';
import Scores from './room/Scores.jsx';
import Customize from './Customize.jsx';

export default function Room() {
  const { code: raw } = useParams();
  const code = raw.toUpperCase();
  const { room, connected, emit } = useRoom();
  const nav = useNavigate();
  const [error, setError] = useState('');
  const tried = useRef(false);

  // Opening /room/CODE when the server doesn't have us there: join it (deep links, kicked, refresh after leaving).
  useEffect(() => {
    if (!connected || room === undefined || room?.code === code || room) return;
    if (tried.current) return;
    tried.current = true;
    emit('room:join', { code }).catch((e) => setError(e.message));
  }, [connected, room, code, emit]);

  if (error && !room) {
    return (
      <div className="page center">
        <Empty icon={DoorOpen} title="Can’t open this room">
          <p>{error}</p>
          <Link className="btn btn--gold" to="/">Back home</Link>
        </Empty>
      </div>
    );
  }
  if (room && room.code !== code) {
    return (
      <div className="page center">
        <Empty icon={DoorOpen} title={`You’re in room ${room.code}`}>
          <p>You can only be in one room at a time.</p>
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => nav(`/room/${room.code}`)}>Go to {room.code}</button>
            <button type="button" className="btn btn--gold" onClick={() => emit('room:join', { code }).catch((e) => setError(e.message))}>Switch to {code}</button>
          </div>
        </Empty>
      </div>
    );
  }
  if (!room) return <div className="boot"><Spinner label="Joining room" /></div>;

  return (
    <Routes>
      <Route path="settings" element={room.hostId === room.me && ['lobby', 'finished'].includes(room.status) ? <Customize mode="room" /> : <Main room={room} />} />
      <Route path="scores" element={<Scores room={room} />} />
      <Route path="*" element={<Main room={room} />} />
    </Routes>
  );
}

function Main({ room }) {
  // When a round ends, keep the table up a few seconds so everyone sees the last catch and all cards flip.
  const [hold, setHold] = useState(false);
  const prev = useRef(room.status);
  useEffect(() => {
    const was = prev.current;
    prev.current = room.status;
    if (was === 'playing' && ['round_end', 'finished'].includes(room.status) && room.round?.phase === 'done') {
      setHold(true);
      const t = setTimeout(() => setHold(false), 3600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [room.status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hold && room.round?.phase === 'done') return <Game room={room} />;
  if (room.status === 'lobby') return <Lobby room={room} />;
  if (room.status === 'playing') return room.round?.phase === 'reveal' ? <Deal room={room} /> : <Game room={room} />;
  if (room.status === 'round_end') return <RoundResult room={room} />;
  return <Final room={room} />;
}
