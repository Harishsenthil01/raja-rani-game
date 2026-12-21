import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { useAuth } from './state/auth.jsx';
import { RoomProvider, useRoom } from './state/room.jsx';
import { DraftProvider } from './state/draft.jsx';
import { Spinner } from './components/ui.jsx';
import Auth from './screens/Auth.jsx';
import Home from './screens/Home.jsx';
import CreateRoom from './screens/CreateRoom.jsx';
import Customize from './screens/Customize.jsx';
import JoinRoom from './screens/JoinRoom.jsx';
import Room from './screens/Room.jsx';
import History from './screens/History.jsx';
import GameDetail from './screens/GameDetail.jsx';
import Profile from './screens/Profile.jsx';

export default function App() {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <div className="boot"><Spinner /></div>;
  if (status === 'out') {
    return (
      <Routes>
        <Route path="/login" element={<Auth />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: loc.pathname }} />} />
      </Routes>
    );
  }
  return (
    <RoomProvider>
      <DraftProvider>
        <ConnectionBanner />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/create" element={<CreateRoom />} />
          <Route path="/create/customize" element={<Customize mode="draft" />} />
          <Route path="/join" element={<JoinRoom />} />
          <Route path="/join/:code" element={<JoinRoom />} />
          <Route path="/room/:code/*" element={<Room />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<GameDetail />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/login" element={<Navigate to={loc.state?.from ?? '/'} replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </DraftProvider>
    </RoomProvider>
  );
}

function ConnectionBanner() {
  const { connected, room } = useRoom();
  if (connected || room === undefined) return null;
  return (
    <div className="conn-banner" role="status">
      <WifiOff size={14} /> Reconnecting… your seat is saved.
    </div>
  );
}
