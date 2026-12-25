/** Filling in a sheet before a match: what a player has filled in so far. How it looks is in Fill.js. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSetting, setSetting } from '../../db/repo';
import { fail, mark, success } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import { MODES, modeOf } from './local/config';
import { gridFrom, makeOther } from './local/grid';
import { useBingo } from './state';

export { MODES, modeOf };
const DRAFT = 'bingo.draft';
const same = (a, b) => a?.length === b?.length && a.every((n, i) => n === b[i]);
/** The boxes of a full sheet in the order of their numbers. */
const orderOf = (grid) => grid.map((n, i) => [n, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);

/**
 * stored  the full sheet where it is kept, { way, grid }, or null
 * write   (way, grid) → keep a full sheet, or put it away again when there is no way
 * draft   a name under which a half-filled sheet is kept on this phone, so closing the app doesn't lose it
 * live    false while there is no connection
 */
function useFilling({ mode, stored, write, draft, live = true }) {
  const all = mode.size ** 2;
  const [places, setPlaces] = useState(null); // the boxes tapped so far, in order; null when they aren't doing it themselves
  const latest = useRef(null); // the same, for taps that come faster than the screen is drawn
  const mine = places ?? (stored?.way === 'own' ? orderOf(stored.grid) : null);
  const full = Boolean(stored) && (!places || places.length === all);

  const keep = useCallback((next) => {
    latest.current = next;
    setPlaces(next);
    if (draft) setSetting(DRAFT, next?.length && next.length < all ? { draft, places: next } : null).catch(() => {});
  }, [draft, all]);

  // Another size, or another room: whatever was begun doesn't fit any more.
  useEffect(() => {
    let gone = false;
    latest.current = null;
    setPlaces(null);
    if (draft) getSetting(DRAFT).then((d) => { if (!gone && d?.draft === draft && !latest.current) { latest.current = d.places; setPlaces(d.places); } }).catch(() => {});
    return () => { gone = true; };
  }, [draft, mode.id]);

  // The last box: the sheet is full and can be kept. Again after the connection was lost, if it didn't arrive.
  useEffect(() => {
    if (!live || places?.length !== all) return;
    const grid = gridFrom(places, mode);
    if (!same(stored?.grid, grid)) write('own', grid);
  }, [places, live]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next) => {
    if (stored) write(null);
    keep(next);
  };
  const tapBox = useCallback((i) => {
    const now = latest.current ?? [];
    if (now.length >= all || now.includes(i)) return; // a box holds one number, and keeps it
    if (now.length === all - 1) success();
    else mark();
    keep([...now, i]);
  }, [all, keep]);

  return {
    way: mine ? 'own' : stored?.way ?? null,
    grid: mine ? gridFrom(mine, mode) : stored?.grid ?? null,
    count: mine ? mine.length : stored ? all : 0,
    full,
    tapBox,
    random: () => { keep(null); write('random'); },
    own: () => { if (!mine) change([]); },
    undo: () => change((latest.current ?? mine).slice(0, -1)),
    clear: () => change([]),
  };
}

/** Your sheet in a room: the server writes a random one, checks your own, and keeps it for you alone. */
export function useRoomSheet(table) {
  const { send, connected } = useBingo();
  const toast = useToast();
  const mode = modeOf(table.config);
  const write = (way, grid) => send('bingo:sheet', { way, grid, mode: mode.id }).catch((e) => {
    fail();
    toast(e.message, 'error');
  });
  return { mode, ...useFilling({ mode, stored: table.sheet ?? null, write, draft: `${table.code}/${table.me}/${mode.id}`, live: connected }) };
}

/** A sheet on this phone, for Pass & Play and against the computer. `others`: sheets it must not be like. */
export function useOwnSheet(mode, { begin = null, others = [] } = {}) {
  const make = (way, grid) => (way === 'random' ? { way, grid: makeOther(others, mode) } : way ? { way, grid } : null);
  const [stored, setStored] = useState(() => (begin === 'random' ? make('random') : null));
  return { mode, stored, ...useFilling({ mode, stored, write: (way, grid) => setStored(make(way, grid)) }) };
}
