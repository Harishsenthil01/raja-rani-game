import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { tokenStore } from '../lib/api.js';
import { useAuth } from './auth.jsx';
import { useToast } from './toast.jsx';

const RoomCtx = createContext(null);
export const useRoom = () => useContext(RoomCtx);

/**
 * One socket per signed-in user. The server pushes a personalised `room:state`
 * after every change; the client never computes game logic itself.
 */
export function RoomProvider({ children }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState(undefined); // undefined: not known yet, null: in no room
  const offset = useRef(0);

  useEffect(() => {
    if (!user) return undefined;
    const s = io({ auth: { token: tokenStore.get() }, transports: ['websocket', 'polling'] });
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (e) => {
      if (e.message === 'unauthorized') logout();
    });
    s.on('room:state', (state) => {
      offset.current = state.serverNow - Date.now();
      setRoom(state);
    });
    s.on('room:none', () => setRoom(null));
    s.on('room:kicked', () => {
      toast('The host removed you from the room.', 'error');
      setRoom(null);
    });
    setSocket(s);
    return () => {
      s.close();
      setSocket(null);
      setConnected(false);
      setRoom(undefined);
    };
  }, [user?.id, user?.username]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = useCallback(
    (event, payload = {}) =>
      new Promise((resolve, reject) => {
        if (!socket) return reject(new Error('Not connected yet.'));
        socket.timeout(10000).emit(event, payload, (err, res) => {
          if (err) reject(new Error('The server did not respond. Check your connection.'));
          else if (!res?.ok) reject(new Error(res?.error || 'Something went wrong.'));
          else resolve(res);
        });
      }),
    [socket],
  );

  const serverNow = useCallback(() => Date.now() + offset.current, []);

  return <RoomCtx.Provider value={{ room, connected, emit, serverNow }}>{children}</RoomCtx.Provider>;
}

/** Helpers derived from a room state. */
export function roomHelpers(room) {
  const byId = new Map(room.players.map((p) => [p.userId, p]));
  const name = (id, { you = true } = {}) => (you && id === room.me ? 'You' : byId.get(id)?.username ?? 'Someone');
  const isHost = room.hostId === room.me;
  const deck = room.round?.deck ?? [];
  return { byId, name, isHost, deck };
}
