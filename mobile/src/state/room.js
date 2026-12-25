import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { io } from 'socket.io-client';
import { getServer, getToken } from '../lib/api';
import { useAuth } from './auth';
import { useToast } from './toast';
import { setServerTime } from '../platform/missing/clock';
import { usePresence } from '../platform/missing/presence';
import { said, tr } from '../platform/language';

/** What the table screens talk to: a room on the server (below), or a game against the computer (games/raja-rani/computer/Table.js). */
export const RoomCtx = createContext(null);
export const useRoom = () => useContext(RoomCtx);

/**
 * One socket per signed-in user. The server is authoritative: it pushes a personalised
 * `room:state` after every change and the app only renders it.
 */
export function RoomProvider({ children }) {
  const { user, logout, server, offline, refresh } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState(undefined); // undefined: unknown yet, null: in no room
  const offset = useRef(0);

  useEffect(() => {
    if (!user) return undefined;
    const s = io(getServer(), {
      auth: (give) => give({ token: getToken() }), // asked for at every connection: a new password brings a new token
      transports: ['websocket'],
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    s.on('connect', () => setConnected(true));
    s.on('disconnect', (reason) => {
      setConnected(false);
      if (reason === 'io server disconnect') s.connect(); // the socket does not retry this one by itself
    });
    s.on('connect_error', (e) => {
      if (e.message === 'unauthorized') {
        toast(tr('common.error.signIn'), 'error');
        logout();
      } else if (!s.active) {
        setTimeout(() => { if (!s.connected) s.connect(); }, 3000); // server busy: refused connections are not retried automatically
      }
    });
    s.on('room:state', (state) => {
      offset.current = state.serverNow - Date.now();
      setRoom(state);
    });
    s.on('room:none', () => setRoom(null));
    // In every game: they stayed away too long and are out of that room.
    for (const game of ['room', 'wwe', 'bingo', 'ace', 'cricket']) s.on(`${game}:removed`, ({ playing }) => toast(tr(playing ? 'common.missing.removed' : 'common.missing.removed.lobby'), 'error'));
    s.onAny((event, state) => { if (state?.serverNow) setServerTime(state.serverNow); });
    s.on('room:kicked', () => {
      toast(tr('common.kicked'), 'error');
      setRoom(null);
    });
    setSocket(s);
    // Phones suspend sockets in the background: reconnect straight away on return.
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && !s.connected) s.connect();
    });
    return () => {
      sub.remove();
      s.close();
      setSocket(null);
      setConnected(false);
      setRoom(undefined);
    };
  }, [user?.id, user?.username, server]); // eslint-disable-line react-hooks/exhaustive-deps

  // The internet is back after the app started without it: load the account again by itself.
  useEffect(() => { if (connected && offline) refresh(); }, [connected, offline, refresh]);

  const emit = useCallback(
    (event, payload = {}) =>
      new Promise((resolve, reject) => {
        if (!socket) return reject(new Error(tr('common.error.notConnected')));
        socket.timeout(10000).emit(event, payload, (err, res) => {
          if (err) reject(new Error(tr('common.error.noAnswer')));
          else if (!res?.ok) reject(new Error(said(res?.error) || tr('common.error.any')));
          else resolve(res);
        });
      }),
    [socket],
  );

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  const here = usePresence(socket);

  return <RoomCtx.Provider value={{ room, connected, emit, serverNow, socket, here }}>{children}</RoomCtx.Provider>;
}

/** Under the title of a room screen: which room it is, or that the phone has no connection just now (the room comes back by itself). */
export const whereOf = (room, connected) => (!connected ? tr('common.offline.short') : room.solo ? tr('computer.against') : tr('common.room', { code: room.code }));
/** Back from a room screen. The room, or the game against the computer, stays as it is. */
export const backFrom = (room) => router.dismissTo(room.solo ? '/computer' : '/home');

export function roomHelpers(room) {
  const byId = new Map(room.players.map((p) => [p.userId, p]));
  const name = (id, { you = true } = {}) => (you && id === room.me ? tr('common.you') : byId.get(id)?.username ?? room.game?.names?.[id] ?? tr('common.someone'));
  const isHost = room.hostId === room.me;
  return { byId, name, isHost };
}
