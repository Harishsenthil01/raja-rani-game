// Card sets, cards and photos in the database. Rooms and totals are in platform/gameStore.js.
//
// The original cards (superstars.js) are fixed: whoever asks, their name, stats and photo never
// change, in the built-in set and in every copy of it. Players add cards of their own next to them.

import crypto from 'node:crypto';
import { PlayError } from '../../platform/errors.js';
import { BUILT_IN } from './superstars.js';
import { CARD_LIMITS, cleanAttributes, cleanCard, cleanSetInfo, cleanStats, photoType } from './cards.js';
import { rowId } from '../../platform/ids.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS wwe_sets (
  id          SERIAL PRIMARY KEY,
  slug        TEXT UNIQUE,
  owner_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  attributes  JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wwe_photos (
  id         TEXT PRIMARY KEY,
  owner_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  mime       TEXT NOT NULL,
  bytes      BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wwe_cards (
  id         SERIAL PRIMARY KEY,
  set_id     INTEGER NOT NULL REFERENCES wwe_sets(id) ON DELETE CASCADE,
  no         INTEGER NOT NULL,
  base_no    INTEGER, -- which original card this is; null for a card somebody added
  name       TEXT NOT NULL,
  subtitle   TEXT NOT NULL DEFAULT '',
  stats      JSONB NOT NULL,
  art        JSONB NOT NULL,
  photo_id   TEXT REFERENCES wwe_photos(id) ON DELETE SET NULL,
  enabled    BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wwe_cards_set ON wwe_cards (set_id, no);
CREATE UNIQUE INDEX IF NOT EXISTS wwe_cards_base ON wwe_cards (set_id, base_no);
CREATE INDEX IF NOT EXISTS wwe_cards_photo ON wwe_cards (photo_id);
CREATE INDEX IF NOT EXISTS wwe_sets_owner ON wwe_sets (owner_id);
`;

const CARD_COLUMNS = 'id, set_id, no, base_no, name, subtitle, stats, art, photo_id, enabled';
const ORIGINALS = 'jsonb_to_recordset($1::jsonb) AS b(no int, name text, subtitle text, stats jsonb, art jsonb)';
const FIXED = 'The original cards can’t be changed. Add a card of your own instead.';

const publicCard = (c) => ({ id: c.id, setId: c.set_id, no: c.no, original: c.base_no !== null, name: c.name, subtitle: c.subtitle, stats: c.stats, art: c.art, photo: c.photo_id, enabled: c.enabled });

/** `admins`: usernames allowed to add cards to the built-in set, for everyone. */
export async function createCardStore(store, { admins = [] } = {}) {
  const { query, exec, one, many } = store.sql;
  await exec(SCHEMA);

  // The built-in set is what superstars.js says. A card added there joins the set the next time the
  // server starts, and originals always read the same as the ones in the app, in copies too.
  const stats = JSON.stringify(BUILT_IN.attributes);
  const originals = JSON.stringify(BUILT_IN.cards);
  const { id: builtInId } = await one(
    `INSERT INTO wwe_sets (slug, name, description, attributes) VALUES ($1, $2, $3, $4)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description RETURNING id`,
    [BUILT_IN.slug, BUILT_IN.name, BUILT_IN.description, stats],
  );
  await query(
    `INSERT INTO wwe_cards (set_id, no, base_no, name, subtitle, stats, art)
     SELECT $2, b.no, b.no, b.name, b.subtitle, b.stats, b.art FROM ${ORIGINALS} ORDER BY b.no
     ON CONFLICT (set_id, base_no) DO NOTHING`,
    [originals, builtInId],
  );
  await query(
    `UPDATE wwe_cards c SET name = b.name, subtitle = b.subtitle, stats = b.stats, art = b.art, updated_at = now()
       FROM ${ORIGINALS}
      WHERE c.base_no = b.no AND (c.name, c.subtitle, c.stats, c.art) IS DISTINCT FROM (b.name, b.subtitle, b.stats, b.art)`,
    [originals],
  );
  await query(
    `UPDATE wwe_sets s SET attributes = $1, updated_at = now()
      WHERE s.attributes <> $1 AND EXISTS (SELECT 1 FROM wwe_cards c WHERE c.set_id = s.id AND c.base_no IS NOT NULL)`,
    [stats],
  );

  // An admin is remembered by account, not by name: if they rename themselves, whoever takes the
  // old name later does not become an admin.
  const adminIds = new Set();
  for (const name of admins) {
    const known = await store.getMeta(`admin:${name.toLowerCase()}`);
    if (known) adminIds.add(Number(known));
    else {
      const user = await store.findUserByName(name);
      if (user) adminIds.add(Number(await store.setMetaIfMissing(`admin:${name.toLowerCase()}`, String(user.id))));
    }
  }
  const isAdmin = (userId) => adminIds.has(userId);

  const COUNTS = `(SELECT count(*)::int FROM wwe_cards c WHERE c.set_id = s.id) AS cards,
                  (SELECT count(*)::int FROM wwe_cards c WHERE c.set_id = s.id AND c.base_no IS NOT NULL) AS originals,
                  (SELECT count(*)::int FROM wwe_cards c WHERE c.set_id = s.id AND c.enabled) AS enabled`;
  const publicSet = (s, userId) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    attributes: s.attributes,
    builtIn: s.owner_id === null,
    mine: s.owner_id === userId,
    editable: s.owner_id === null ? isAdmin(userId) : s.owner_id === userId, // cards can be added
    cards: s.cards,
    enabled: s.enabled,
    originals: s.originals,
  });

  /** The set, if this player may see it. Other players' sets look the same as missing ones. */
  async function readable(setId, userId, advice = '') {
    const s = await one(`SELECT s.*, ${COUNTS} FROM wwe_sets s WHERE s.id = $1 AND (s.owner_id IS NULL OR s.owner_id = $2)`, [rowId(setId), userId]);
    if (!s) throw new PlayError(`That card set was not found.${advice}`, 404);
    return s;
  }
  async function editable(setId, userId) {
    const s = await readable(setId, userId);
    if (s.owner_id === null && !isAdmin(userId)) throw new PlayError('The built-in set can’t be changed. Make a set of your own to add cards.', 403);
    return s;
  }
  /** A card in a set the player may change. An original one is only let through to be switched on or off. */
  async function editableCard(cardId, userId, { switching = false } = {}) {
    const card = await one(`SELECT ${CARD_COLUMNS} FROM wwe_cards WHERE id = $1`, [rowId(cardId)]);
    if (!card) throw new PlayError('That card was not found.', 404);
    const set = await editable(card.set_id, userId).catch((e) => {
      throw e.status === 404 ? new PlayError('That card was not found.', 404) : e;
    });
    if (card.base_no !== null && !(switching && set.owner_id !== null)) throw new PlayError(FIXED, 403);
    return { card, set };
  }
  /** What is printed on the cards belongs to the whole set, so it's fixed as soon as an original card is in there. */
  function ownStats(set) {
    if (set.originals) throw new PlayError('This set has original cards in it, and their stats can’t be changed.', 403);
  }
  const stamp = (setId) => query('UPDATE wwe_sets SET updated_at = now() WHERE id = $1', [setId]);
  const forget = async (userId) => {
    await query('DELETE FROM wwe_sets WHERE owner_id = $1', [userId]);
    await query('DELETE FROM wwe_photos WHERE owner_id = $1', [userId]);
  };
  const dropPhoto = (id) => (id ? query('DELETE FROM wwe_photos p WHERE p.id = $1 AND NOT EXISTS (SELECT 1 FROM wwe_cards c WHERE c.photo_id = p.id)', [id]) : null);

  return {
    isAdmin,

    forget,
    async listSets(userId) {
      const rows = await many(`SELECT s.*, ${COUNTS} FROM wwe_sets s WHERE s.owner_id IS NULL OR s.owner_id = $1 ORDER BY s.owner_id IS NOT NULL, s.id`, [userId]);
      return rows.map((s) => publicSet(s, userId));
    },
    async getSet(setId, userId) {
      const s = await readable(setId, userId);
      const cards = await many(`SELECT ${CARD_COLUMNS} FROM wwe_cards WHERE set_id = $1 ORDER BY no, id`, [s.id]);
      return { ...publicSet(s, userId), list: cards.map(publicCard) };
    },
    builtInId,

    /** A new set: empty, or a full copy (stats, cards and photos) of one the player can see. Originals stay originals. */
    async createSet(userId, raw) {
      const info = cleanSetInfo(raw);
      const { n } = await one('SELECT count(*)::int AS n FROM wwe_sets WHERE owner_id = $1', [userId]);
      if (n >= CARD_LIMITS.setsPerUser) throw new PlayError(`You can keep up to ${CARD_LIMITS.setsPerUser} card sets. Delete one first.`);
      const source = raw?.copyFrom ? await readable(raw.copyFrom, userId) : null;
      const attributes = source ? source.attributes : cleanAttributes(raw?.attributes ?? BUILT_IN.attributes);
      const s = await one('INSERT INTO wwe_sets (owner_id, name, description, attributes) VALUES ($1, $2, $3, $4) RETURNING *', [userId, info.name, info.description, JSON.stringify(attributes)]);
      if (source) {
        await query(
          `INSERT INTO wwe_cards (set_id, no, base_no, name, subtitle, stats, art, photo_id, enabled)
           SELECT $1, no, base_no, name, subtitle, stats, art, photo_id, enabled FROM wwe_cards WHERE set_id = $2 ORDER BY no, id`,
          [s.id, source.id],
        );
      }
      return this.getSet(s.id, userId);
    },
    async updateSet(setId, userId, raw) {
      const s = await editable(setId, userId);
      if (s.owner_id === null) throw new PlayError('The built-in set can’t be changed.', 403);
      if (raw?.attributes !== undefined) ownStats(s);
      const info = cleanSetInfo({ name: raw?.name ?? s.name, description: raw?.description ?? s.description });
      const attributes = raw?.attributes === undefined ? s.attributes : cleanAttributes(raw.attributes);
      await query('UPDATE wwe_sets SET name = $2, description = $3, attributes = $4, updated_at = now() WHERE id = $1', [s.id, info.name, info.description, JSON.stringify(attributes)]);
      // Values of a removed stat go with it; a new stat starts blank on every card.
      const gone = s.attributes.map((a) => a.key).filter((k) => !attributes.some((a) => a.key === k));
      if (gone.length) await query('UPDATE wwe_cards SET stats = stats - $2::text[] WHERE set_id = $1', [s.id, gone]);
      return this.getSet(s.id, userId);
    },
    async deleteSet(setId, userId) {
      const s = await editable(setId, userId);
      if (s.owner_id === null) throw new PlayError('The built-in set can’t be deleted.', 403);
      await query('DELETE FROM wwe_sets WHERE id = $1', [s.id]);
    },

    async addCard(setId, userId, raw) {
      const s = await editable(setId, userId);
      const card = cleanCard(raw, s.attributes);
      const { n, last } = await one('SELECT count(*)::int AS n, coalesce(max(no), 0)::int AS last FROM wwe_cards WHERE set_id = $1', [s.id]);
      if (n >= CARD_LIMITS.cardsPerSet) throw new PlayError(`A set can have up to ${CARD_LIMITS.cardsPerSet} cards. Delete one to make room.`);
      const row = await one(
        `INSERT INTO wwe_cards (set_id, no, name, subtitle, stats, art, enabled) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${CARD_COLUMNS}`,
        [s.id, last + 1, card.name, card.subtitle, JSON.stringify(card.stats), JSON.stringify(card.art), card.enabled],
      );
      await stamp(s.id);
      return publicCard(row);
    },
    /** Fields left out keep their value, so a switch can be flipped without sending the whole card. */
    async updateCard(cardId, userId, raw) {
      const switching = Object.keys(raw ?? {}).every((k) => k === 'enabled');
      const { card, set } = await editableCard(cardId, userId, { switching });
      const enabled = raw?.enabled ?? card.enabled;
      const next = card.base_no !== null ? { ...card, enabled: enabled !== false } : cleanCard(
        { name: raw?.name ?? card.name, subtitle: raw?.subtitle ?? card.subtitle, stats: { ...card.stats, ...(raw?.stats ?? {}) }, art: { ...card.art, ...(raw?.art ?? {}) }, enabled },
        set.attributes,
      );
      const row = await one(
        `UPDATE wwe_cards SET name = $2, subtitle = $3, stats = $4, art = $5, enabled = $6, updated_at = now() WHERE id = $1 RETURNING ${CARD_COLUMNS}`,
        [card.id, next.name, next.subtitle, JSON.stringify(next.stats), JSON.stringify(next.art), next.enabled],
      );
      await stamp(set.id);
      return publicCard(row);
    },
    async deleteCard(cardId, userId) {
      const { card, set } = await editableCard(cardId, userId);
      await query('DELETE FROM wwe_cards WHERE id = $1', [card.id]);
      await dropPhoto(card.photo_id);
      await stamp(set.id);
    },
    /** Change one stat on many cards at once, e.g. after re-ordering the rankings. `values`: { cardId: number }. */
    async setStat(setId, userId, key, values) {
      const s = await editable(setId, userId);
      ownStats(s);
      const attr = s.attributes.find((a) => a.key === key);
      if (!attr) throw new PlayError('That stat is not on these cards.');
      const entries = Object.entries(values && typeof values === 'object' ? values : {}).slice(0, CARD_LIMITS.cardsPerSet);
      const rows = entries.map(([id, v]) => ({ id: rowId(id), value: cleanStats({ [key]: v }, [attr])[key] }));
      if (rows.some((r) => r.value === null)) throw new PlayError(`Every card needs a ${attr.name}.`);
      await query(
        `UPDATE wwe_cards c SET stats = jsonb_set(c.stats, ARRAY[$2::text], to_jsonb(x.value)), updated_at = now()
           FROM jsonb_to_recordset($3::jsonb) AS x(id int, value numeric) WHERE c.id = x.id AND c.set_id = $1`,
        [s.id, key, JSON.stringify(rows)],
      );
      await stamp(s.id);
      return this.getSet(s.id, userId);
    },

    async setPhoto(cardId, userId, bytes) {
      const { card, set } = await editableCard(cardId, userId);
      const mime = Buffer.isBuffer(bytes) ? photoType(bytes) : null;
      if (!mime) throw new PlayError('Use a JPG, PNG or WebP photo.');
      if (bytes.length > CARD_LIMITS.photoBytes) throw new PlayError('That photo is too large.', 413);
      const { n } = await one('SELECT count(*)::int AS n FROM wwe_photos WHERE owner_id = $1', [userId]);
      if (n >= CARD_LIMITS.photosPerUser) throw new PlayError(`You can keep up to ${CARD_LIMITS.photosPerUser} photos. Remove some first.`);
      const id = crypto.randomBytes(16).toString('hex'); // can't be guessed, and changes with every new photo
      await query('INSERT INTO wwe_photos (id, owner_id, mime, bytes) VALUES ($1, $2, $3, $4)', [id, userId, mime, bytes]);
      const row = await one(`UPDATE wwe_cards SET photo_id = $2, updated_at = now() WHERE id = $1 RETURNING ${CARD_COLUMNS}`, [card.id, id]);
      await dropPhoto(card.photo_id);
      await stamp(set.id);
      return publicCard(row);
    },
    async removePhoto(cardId, userId) {
      const { card, set } = await editableCard(cardId, userId);
      const row = await one(`UPDATE wwe_cards SET photo_id = NULL, updated_at = now() WHERE id = $1 RETURNING ${CARD_COLUMNS}`, [card.id]);
      await dropPhoto(card.photo_id);
      await stamp(set.id);
      return publicCard(row);
    },
    async photo(id) {
      if (!/^[0-9a-f]{32}$/.test(String(id))) return null;
      const p = await one('SELECT mime, bytes FROM wwe_photos WHERE id = $1', [id]);
      return p && { mime: p.mime, bytes: Buffer.from(p.bytes) };
    },
    /** Photos no card uses any more (their set or account was deleted). */
    sweepPhotos() {
      return query(`DELETE FROM wwe_photos p WHERE p.created_at < now() - interval '1 hour' AND NOT EXISTS (SELECT 1 FROM wwe_cards c WHERE c.photo_id = p.id)`);
    },

    /** The deck for a match: every card that is switched on, with its values as they are now. */
    async deck(setId, userId) {
      const s = await readable(setId, userId, ' Choose another one in the rules.');
      const rows = await many(`SELECT ${CARD_COLUMNS} FROM wwe_cards WHERE set_id = $1 AND enabled ORDER BY no, id`, [s.id]);
      return { set: publicSet(s, userId), cards: rows.map((c) => ({ id: c.id, no: c.no, name: c.name, subtitle: c.subtitle, stats: c.stats, art: c.art, photo: c.photo_id })) };
    },
    async summary(setId, userId) {
      const s = await readable(setId, userId, ' Choose another one in the rules.');
      return { id: s.id, name: s.name, cards: s.enabled, attributes: s.attributes };
    },
  };
}
