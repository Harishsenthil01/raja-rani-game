/** Which game is in front of the player: the server lets the others know when it isn't, and waits a while for them. */
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';

// The pages where a player is at the table: the room itself, and what opens from it.
const PLACES = [
  ['raja-rani', /^\/(room\/|scores$|room-settings$)/],
  ['wwe', /^\/wwe\/(room\/|create$)/],
  ['bingo', /^\/bingo\/(room\/|create$)/],
  ['ace', /^\/ace\/(room\/|create$)/],
  ['cricket', /^\/cricket\/(room\/|create$)/],
];
export const placeOf = (path) => PLACES.find(([, where]) => where.test(path ?? ''))?.[0] ?? null;

/** Tells the server at every change, and again after every new connection. Returns `here()`: "I am still there". */
export function usePresence(socket) {
  const place = placeOf(usePathname());
  const latest = useRef(place);
  latest.current = place;
  const say = useCallback((state = AppState.currentState) => {
    // "inactive" is an iPhone showing its control centre or a call coming in: the game is still in front.
    if (socket?.connected) socket.emit('presence', { at: state === 'background' ? null : latest.current });
  }, [socket]);
  useEffect(() => { say(); }, [say, place]);
  useEffect(() => {
    if (!socket) return undefined;
    const back = () => say();
    socket.on('connect', back);
    const sub = AppState.addEventListener('change', say);
    return () => { socket.off('connect', back); sub.remove(); };
  }, [socket, say]);
  return useCallback(() => say(), [say]);
}
