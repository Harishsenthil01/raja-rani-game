import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getSetting, setSetting } from '../../db/repo';
import { useAuth } from '../../state/auth';
import { useRoom } from '../../state/room';
import { tr } from '../../platform/language';
import { useToast } from '../../state/toast';

/** What the table screens talk to: a room on the server (below), or a match on this phone (local/Table.js). */
export const WweCtx = createContext(null);
export const useWwe = () => useContext(WweCtx);

/**
 * The player's table. The server decides everything: it sends each player their own view after every change
 * (`wwe:state`) and this only keeps the latest one. Moves go out with `send`. `gameId`: whose table it is.
 */
export function WweProvider({ gameId = 'wwe', children }) {
  const { socket, connected, emit } = useRoom();
  const { meta } = useAuth();
  const toast = useToast();
  const [table, setTable] = useState(undefined); // undefined: not known yet, null: in no room
  const [saved, setSaved] = useState(null); // the rules this player last hosted with, kept on the phone
  const offset = useRef(0);

  useEffect(() => {
    if (!socket) {
      setTable(undefined);
      return undefined;
    }
    const handlers = {
      [`${gameId}:state`]: (t) => { offset.current = t.serverNow - Date.now(); setTable(t); },
      [`${gameId}:none`]: () => setTable(null),
      [`${gameId}:kicked`]: () => { toast(tr('common.kicked'), 'error'); setTable(null); },
      connect: () => socket.emit(`${gameId}:sync`, {}, () => {}),
    };
    for (const [name, fn] of Object.entries(handlers)) socket.on(name, fn);
    if (socket.connected) handlers.connect();
    return () => { for (const [name, fn] of Object.entries(handlers)) socket.off(name, fn); };
  }, [socket, toast, gameId]);

  const key = `${gameId}.config`;
  useEffect(() => { getSetting(key).then((v) => v && setSaved(v)).catch(() => {}); }, [key]);
  const saveRules = useCallback((config) => {
    setSaved(config);
    setSetting(key, config).catch(() => {});
  }, [key]);

  const now = useCallback(() => Date.now() + offset.current, []);
  const game = meta?.games?.[gameId] ?? null;
  const rules = { ...(game?.defaultConfig ?? {}), ...(saved ?? {}) };
  return <WweCtx.Provider value={{ table, connected, send: emit, now, game, rules, saveRules }}>{children}</WweCtx.Provider>;
}

/** Names and seats as the current player sees them. Around one phone everyone reads the same screen, so nobody is "you". */
export function seatHelpers(table) {
  const { match, me } = table;
  const here = new Map(table.players.map((p) => [p.userId, p]));
  const realName = (id) => match?.names[id] ?? here.get(id)?.username ?? tr('common.someone');
  return {
    name: (id) => (id === me && !table.local ? tr('common.you') : realName(id)),
    realName,
    online: (id) => here.get(id)?.online ?? false,
    missing: (id) => here.get(id)?.missing ?? null, // not at the table just now
    isHost: table.hostId === me,
    outOf: (id) => match?.out.find((o) => o.userId === id) ?? null,
  };
}
