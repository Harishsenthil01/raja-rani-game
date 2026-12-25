/**
 * The browser's version of repo.js: the same functions with the same answers (a test runs both through
 * the same steps). Browsers have no SQLite, so every table is a list kept in this browser's own storage.
 * Copies of online data stay in the tab's storage instead, so they are gone when the tab is closed.
 */
export class DbError extends Error {}

const now = () => Date.now();
const store = (where, key) => ({
  get(fallback) {
    try {
      return JSON.parse(globalThis[where].getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(value) {
    try {
      globalThis[where].setItem(key, JSON.stringify(value));
    } catch {
      throw new DbError('This browser has no room left to save the game.');
    }
  },
});
const settings = store('localStorage', 'retro.settings');
const players = store('localStorage', 'retro.players');
const games = store('localStorage', 'retro.games');
const matches = store('localStorage', 'retro.matches');
const solo = store('localStorage', 'retro.solo');
const soloTotals = store('localStorage', 'retro.solo.totals');
const cache = store('sessionStorage', 'retro.cache');

const nextId = (rows) => rows.reduce((n, r) => Math.max(n, r.id), 0) + 1;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const byName = (a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
const newest = (key) => (a, b) => b[key] - a[key] || b.id - a.id;
/** Change one row of a list, if it is there. */
function change(table, id, patch) {
  table.set(table.get([]).map((r) => (r.id === id ? { ...r, ...patch(r) } : r)));
}

/* ---------------- settings */

export async function getSetting(key, fallback = null) {
  return settings.get({})[key] ?? fallback;
}
export async function setSetting(key, value) {
  settings.set({ ...settings.get({}), [key]: value });
}

/* ---------------- players */

const cleanName = (name) => {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!clean) throw new Error('Enter a name.');
  return clean;
};

export async function listPlayers() {
  return players.get([]).map(({ id, name }) => ({ id, name })).sort(byName);
}
export async function addPlayer(name) {
  const clean = cleanName(name);
  const rows = players.get([]);
  const known = rows.find((p) => same(p.name, clean));
  if (known) return { id: known.id, name: known.name };
  const added = { id: nextId(rows), name: clean };
  players.set([...rows, { ...added, created_at: now() }]);
  return added;
}
export async function renamePlayer(id, name) {
  const clean = cleanName(name);
  if (players.get([]).some((p) => p.id !== id && same(p.name, clean))) throw new Error('Another player already has that name.');
  change(players, id, () => ({ name: clean }));
}
export async function deletePlayer(id) {
  players.set(players.get([]).filter((p) => p.id !== id));
}

/* ---------------- what is being played: Raja Rani's games, the other games' matches, and those against the computer */

const drop = (table, id) => table.set(table.get([]).filter((r) => r.id !== id));
const keep = (table, id, state) => change(table, id, () => ({ state, updated_at: now() }));

export async function createGame({ config, totalRounds, state }) {
  const rows = games.get([]);
  const id = nextId(rows);
  const t = now();
  games.set([...rows, { id, config, total_rounds: totalRounds, state: state ?? null, created_at: t, updated_at: t }]);
  return id;
}
export async function saveGameState(id, state) {
  keep(games, id, state);
}
export async function activeGame() {
  return games.get([]).filter((g) => !g.status || g.status === 'playing').sort(newest('updated_at'))[0] ?? null;
}
export async function dropGame(id) {
  drop(games, id);
}

const running = (rows) => rows.filter((m) => !m.status || m.status === 'playing').sort(newest('updated_at'));
const waiting = (rows) => { const [m] = running(rows); return m?.state ? { id: m.id, state: m.state } : null; };

export async function createMatch({ game, state }) {
  const rows = matches.get([]).filter((m) => m.game !== game);
  const id = nextId(rows);
  matches.set([...rows, { id, game, state: state ?? null, updated_at: now() }]);
  return id;
}
export async function saveMatch(id, state) {
  keep(matches, id, state);
}
export async function activeMatch(game) {
  return waiting(matches.get([]).filter((m) => m.game === game));
}
export async function dropMatch(id) {
  drop(matches, id);
}

export async function createSolo({ owner, game, level, state }) {
  const rows = solo.get([]).filter((m) => m.owner !== owner || m.game !== game);
  const id = nextId(rows);
  solo.set([...rows, { id, owner, game, level, state: state ?? null, updated_at: now() }]);
  return id;
}
export async function saveSolo(id, state) {
  keep(solo, id, state);
}
export async function finishSolo(id, { won }) {
  const m = solo.get([]).find((x) => x.id === id);
  if (!m) return;
  const rows = soloTotals.get([]);
  const mine = (r) => r.owner === m.owner && r.game === m.game && r.level === m.level;
  const { played = 0, won: before = 0 } = rows.find(mine) ?? {};
  soloTotals.set([...rows.filter((r) => !mine(r)), { owner: m.owner, game: m.game, level: m.level, played: played + 1, won: before + (won ? 1 : 0) }]);
  drop(solo, id);
}
export async function dropSolo(id) {
  drop(solo, id);
}
export async function forgetOwner(owner) {
  for (const table of [solo, soloTotals]) table.set(table.get([]).filter((m) => m.owner !== String(owner)));
}
export async function activeSolo(owner, game) {
  return waiting(solo.get([]).filter((m) => m.owner === String(owner) && m.game === game));
}
export async function soloRecord(owner, game) {
  return Object.fromEntries(soloTotals.get([]).filter((r) => r.owner === String(owner) && r.game === game).map(({ level, played, won }) => [level, { played, won }]));
}

/* ---------------- cache of online data */

export async function cacheSet(key, value) {
  cache.set({ ...cache.get({}), [key]: { value, at: now() } });
}
export async function cacheGet(key) {
  return cache.get({})[key] ?? null;
}
export async function cacheClear() {
  cache.set({});
}
