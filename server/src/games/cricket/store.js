// The cricket players in the database: at most 150, each with a record for the IPL, for ODIs, or for both.
// Everybody can look at them; only admins (ADMIN_USERS) can add, change or switch them on and off.
//
// The players of the game (players.js) are put in when the server starts. What an admin has changed stays as it is,
// also when players.js brings newer figures later. Rooms and totals are in platform/gameStore.js.

import crypto from 'node:crypto';
import { PlayError } from '../../platform/errors.js';
import { photoType } from '../wwe/cards.js';
import { COUNTRIES, FORMATS, ROLES, TEAMS, formatOf, readStat } from './formats.js';
import { ORIGINALS, deckOf } from './players.js';
import { rowId } from '../../platform/ids.js';

export const PLAYER_LIMITS = { players: 150, photoBytes: 400 * 1024 };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cricket_photos (
  id         TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  bytes      BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cricket_players (
  id         SERIAL PRIMARY KEY,
  base_no    INTEGER UNIQUE, -- which player of players.js this is; null for one an admin has added
  name       TEXT NOT NULL,
  country    TEXT NOT NULL,
  role       TEXT NOT NULL,
  photo      TEXT,           -- the photo that comes with the app
  photo_id   TEXT REFERENCES cricket_photos(id) ON DELETE SET NULL, -- the one an admin has uploaded
  enabled    BOOLEAN NOT NULL DEFAULT true,
  edited     BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cricket_players_name ON cricket_players (lower(name));
-- One row for each player and format, so the figures of the IPL and of ODIs can never mix.
CREATE TABLE IF NOT EXISTS cricket_records (
  player_id  INTEGER NOT NULL REFERENCES cricket_players(id) ON DELETE CASCADE,
  format     TEXT NOT NULL,
  team       TEXT,                         -- the franchise, for the IPL
  years      TEXT NOT NULL DEFAULT '',
  cups       JSONB NOT NULL DEFAULT '[]',  -- World Cups won, for ODIs
  stats      JSONB NOT NULL,
  enabled    BOOLEAN NOT NULL DEFAULT true,
  edited     BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (player_id, format)
);
`;

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** One format's figures as an admin has typed them: { team, years, cups, stats: { runs: '9336', top: '113*', … }, enabled }. */
function cleanRecord({ key, attributes }, raw) {
  const stats = {};
  for (const a of attributes) {
    const value = readStat(a, raw?.stats?.[a.key]);
    if (value === undefined) {
      const example = { score: '113*', bowling: '5/32', decimal: '40.41' }[a.format] ?? '9336';
      throw new PlayError(`${a.name} can’t be read. Write it like ${example}, or leave it empty.`);
    }
    stats[a.key] = value;
  }
  const enabled = raw?.enabled !== false;
  if (enabled && Object.values(stats).every((v) => v === null)) throw new PlayError('Fill in at least one figure, or switch this format off.');
  const team = key === 'ipl' ? raw?.team : null;
  if (key === 'ipl' && !Object.hasOwn(TEAMS, String(team))) throw new PlayError('Choose the IPL team.');
  const cups = key === 'odi' && Array.isArray(raw?.cups) ? [...new Set(raw.cups.map(Number))].filter((y) => y >= 1975 && y <= 2100 && Number.isInteger(y)).sort((a, b) => a - b) : [];
  return { team: team ?? null, years: text(raw?.years, 11), cups, stats, enabled };
}

function cleanPlayer(raw) {
  const name = text(raw?.name, 28);
  if (name.length < 2) throw new PlayError('Give the player a name.');
  if (!COUNTRIES.includes(raw?.country)) throw new PlayError('Choose the country.');
  if (!ROLES.includes(raw?.role)) throw new PlayError('Choose what the player does: batsman, bowler, all-rounder or wicketkeeper.');
  return { name, country: raw.country, role: raw.role, enabled: raw?.enabled !== false };
}

const SELECT = `SELECT p.id, p.base_no, p.name, p.country, p.role, p.photo, p.photo_id, p.enabled, p.edited,
  coalesce((SELECT jsonb_object_agg(r.format, jsonb_build_object('team', r.team, 'years', r.years, 'cups', r.cups, 'stats', r.stats, 'enabled', r.enabled)) FROM cricket_records r WHERE r.player_id = p.id), '{}') AS records
  FROM cricket_players p`;
const player = (r) => r && {
  id: r.id, no: r.base_no ?? r.id + 1000, original: r.base_no !== null, name: r.name, country: r.country, role: r.role, photo: r.photo, upload: r.photo_id, enabled: r.enabled,
  ...Object.fromEntries(FORMATS.map(({ key }) => [key, r.records[key] ?? null])),
};

/** `admins`: the usernames that may change the players. */
export async function createPlayerStore(store, { admins = [] } = {}) {
  const { query, exec, one, many } = store.sql;
  await exec(SCHEMA);
  await fill();

  /** The players of the game that aren't there yet, and newer figures for those nobody has changed. */
  async function fill() {
    const there = await many('SELECT base_no, lower(name) AS name FROM cricket_players');
    const numbers = new Set(there.map((r) => r.base_no));
    const names = new Set(there.map((r) => r.name));
    const missing = ORIGINALS.filter((p) => !numbers.has(p.no) && !names.has(p.name.toLowerCase()));
    const room = Math.max(0, PLAYER_LIMITS.players - there.length);
    if (missing.length > room) console.warn(`Cricket Cards: no room for ${missing.length - room} new players, the most is ${PLAYER_LIMITS.players}.`);
    const basics = JSON.stringify(ORIGINALS.map(({ no, name, country, role, photo }) => ({ no, name, country, role, photo })));
    const figures = JSON.stringify(ORIGINALS.flatMap((p) => FORMATS.filter((f) => p[f.key]).map((f) => ({ no: p.no, format: f.key, ...p[f.key] }))));
    await query(
      `INSERT INTO cricket_players (base_no, name, country, role, photo)
       SELECT b.no, b.name, b.country, b.role, b.photo FROM jsonb_to_recordset($1::jsonb) AS b(no int, name text, country text, role text, photo text)
        WHERE b.no = ANY($2::int[]) ORDER BY b.no ON CONFLICT DO NOTHING`,
      [basics, missing.slice(0, room).map((p) => p.no)],
    );
    await query(
      `UPDATE cricket_players p SET country = b.country, role = b.role, photo = b.photo, updated_at = now()
         FROM jsonb_to_recordset($1::jsonb) AS b(no int, name text, country text, role text, photo text)
        WHERE p.base_no = b.no AND NOT p.edited AND (p.country, p.role, p.photo) IS DISTINCT FROM (b.country, b.role, b.photo)`,
      [basics],
    );
    await query(
      `INSERT INTO cricket_records (player_id, format, team, years, cups, stats)
       SELECT p.id, b.format, b.team, b.years, b.cups, b.stats
         FROM jsonb_to_recordset($1::jsonb) AS b(no int, format text, team text, years text, cups jsonb, stats jsonb) JOIN cricket_players p ON p.base_no = b.no
       ON CONFLICT (player_id, format) DO UPDATE SET team = EXCLUDED.team, years = EXCLUDED.years, cups = EXCLUDED.cups, stats = EXCLUDED.stats
        WHERE NOT cricket_records.edited AND (cricket_records.team, cricket_records.years, cricket_records.cups, cricket_records.stats) IS DISTINCT FROM (EXCLUDED.team, EXCLUDED.years, EXCLUDED.cups, EXCLUDED.stats)`,
      [figures],
    );
  }

  // An admin is remembered by account, not by name (as in wwe/store.js): whoever takes the name later doesn't become one.
  const adminIds = new Set();
  for (const name of admins) {
    const known = await store.getMeta(`admin:${name.toLowerCase()}`);
    const found = known ?? (await store.findUserByName(name))?.id;
    if (found) adminIds.add(Number(known ?? await store.setMetaIfMissing(`admin:${name.toLowerCase()}`, String(found))));
  }
  const isAdmin = (userId) => adminIds.has(userId);
  const onlyAdmins = (userId) => { if (!isAdmin(userId)) throw new PlayError('Only an admin can change the players.', 403); };

  const read = async (id) => {
    const found = player(await one(`${SELECT} WHERE p.id = $1`, [rowId(id)]));
    if (!found) throw new PlayError('That player was not found.', 404);
    return found;
  };
  const list = async () => (await many(`${SELECT} ORDER BY p.base_no NULLS LAST, p.id`)).map(player);
  const sameName = (e) => { throw e.code === '23505' ? new PlayError('There is already a player with that name.', 409) : e; };
  const saveRecord = (id, format, r) => query(
    `INSERT INTO cricket_records (player_id, format, team, years, cups, stats, enabled, edited) VALUES ($1, $2, $3, $4, $5, $6, $7, true)
     ON CONFLICT (player_id, format) DO UPDATE SET team = $3, years = $4, cups = $5, stats = $6, enabled = $7, edited = true`,
    [id, format, r.team, r.years, JSON.stringify(r.cups), JSON.stringify(r.stats), r.enabled],
  );
  const dropPhoto = (id) => (id ? query('DELETE FROM cricket_photos WHERE id = $1', [id]) : null);

  /** The two formats as a room's rules see them: how many players can be dealt, and which figures are played. */
  const formats = async () => {
    const players = await list();
    return FORMATS.map((f) => {
      const { set, cards } = deckOf(f.key, players);
      return { id: f.id, key: f.key, name: f.name, cards: players.filter((p) => p[f.key]).length, enabled: cards.length, attributes: set.attributes, builtIn: f.id === FORMATS[0].id };
    });
  };
  const asked = (id) => {
    const f = formatOf(id);
    if (!f) throw new PlayError('Choose IPL or ODI / World Cup.');
    return f;
  };

  return {
    isAdmin,
    list,
    read,
    formats,
    builtInId: FORMATS[0].id,

    async add(userId, raw) {
      onlyAdmins(userId);
      const p = cleanPlayer(raw);
      const records = FORMATS.filter((f) => raw?.[f.key]).map((f) => [f.key, cleanRecord(f, raw[f.key])]);
      if (!records.length) throw new PlayError('Give the player IPL figures, ODI figures, or both.');
      // The limit and the new player in one statement, so two admins at once can't get past it.
      const row = await one(
        `INSERT INTO cricket_players (name, country, role, enabled, edited)
         SELECT $1, $2, $3, $4, true WHERE (SELECT count(*) FROM cricket_players) < $5 RETURNING id`,
        [p.name, p.country, p.role, p.enabled, PLAYER_LIMITS.players],
      ).catch(sameName);
      if (!row) throw new PlayError(`There can be ${PLAYER_LIMITS.players} players at most. Delete one you added to make room.`);
      for (const [format, r] of records) await saveRecord(row.id, format, r);
      return read(row.id);
    },
    /** What is left out keeps its value, so a switch can be flipped without sending the whole player. */
    async update(id, userId, raw) {
      onlyAdmins(userId);
      const was = await read(id);
      const p = cleanPlayer({ name: raw?.name ?? was.name, country: raw?.country ?? was.country, role: raw?.role ?? was.role, enabled: raw?.enabled ?? was.enabled });
      const records = FORMATS.filter((f) => raw?.[f.key]).map((f) => {
        const old = was[f.key];
        if (old && Object.keys(raw[f.key]).every((k) => k === 'enabled')) return [f.key, { ...old, enabled: raw[f.key].enabled !== false }];
        return [f.key, cleanRecord(f, raw[f.key])];
      });
      const details = ['name', 'country', 'role'].some((k) => p[k] !== was[k]);
      await one('UPDATE cricket_players SET name = $2, country = $3, role = $4, enabled = $5, edited = edited OR $6, updated_at = now() WHERE id = $1 RETURNING id', [was.id, p.name, p.country, p.role, p.enabled, details]).catch(sameName);
      for (const [format, r] of records) await saveRecord(was.id, format, r);
      return read(was.id);
    },
    /** Only players an admin has added can be deleted. The game's own can be switched off. */
    async remove(id, userId) {
      onlyAdmins(userId);
      const was = await read(id);
      if (was.original) throw new PlayError('This player comes with the game and can’t be deleted. Switch them off instead.', 403);
      await query('DELETE FROM cricket_players WHERE id = $1', [was.id]);
      await dropPhoto(was.upload);
    },

    async setPhoto(id, userId, bytes) {
      onlyAdmins(userId);
      const was = await read(id);
      const mime = Buffer.isBuffer(bytes) ? photoType(bytes) : null;
      if (!mime) throw new PlayError('Use a JPG, PNG or WebP photo.');
      if (bytes.length > PLAYER_LIMITS.photoBytes) throw new PlayError('That photo is too large.', 413);
      const photoId = crypto.randomBytes(16).toString('hex'); // can't be guessed, and changes with every new photo
      await query('INSERT INTO cricket_photos (id, mime, bytes) VALUES ($1, $2, $3)', [photoId, mime, bytes]);
      await query('UPDATE cricket_players SET photo_id = $2, updated_at = now() WHERE id = $1', [was.id, photoId]);
      await dropPhoto(was.upload);
      return read(was.id);
    },
    async removePhoto(id, userId) {
      onlyAdmins(userId);
      const was = await read(id);
      await query('UPDATE cricket_players SET photo_id = NULL, updated_at = now() WHERE id = $1', [was.id]);
      await dropPhoto(was.upload);
      return read(was.id);
    },
    async photo(id) {
      if (!/^[0-9a-f]{32}$/.test(String(id))) return null;
      const p = await one('SELECT mime, bytes FROM cricket_photos WHERE id = $1', [id]);
      return p && { mime: p.mime, bytes: Buffer.from(p.bytes) };
    },

    // ---- what a table asks for (wwe/rooms.js): here a "set of cards" is one of the two formats
    async deck(id) {
      return deckOf(asked(id).key, await list());
    },
    async summary(id) {
      const { key } = asked(id);
      const { set, cards } = deckOf(key, await list());
      return { ...set, cards: cards.length };
    },
  };
}
