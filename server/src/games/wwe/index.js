// WWE Cards, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import express from 'express';
import { createGameStore } from '../../platform/gameStore.js';
import { LIMITS, RULES, defaultConfig } from './config.js';
import { CARD_LIMITS, LOOKS } from './cards.js';
import { createCardStore } from './store.js';
import { WweRooms } from './rooms.js';
import { numbers } from './record.js';
import { photoRoute, tableEvents, tableRoutes, tableSummary } from './table.js';

export const wwe = {
  id: 'wwe',
  name: 'WWE Cards',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const admins = (process.env.ADMIN_USERS ?? '').split(',').map((n) => n.trim()).filter(Boolean);
    const cards = await createCardStore(store, { admins });
    const saved = createGameStore(store.sql, 'wwe');
    await saved.takeOver(saved.oldMatches(numbers));
    const rooms = new WweRooms({ store, saved, cards, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    return {
      rooms,
      cards,
      meta: { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, defaultConfig: defaultConfig(), rules: RULES, limits: LIMITS, cardLimits: CARD_LIMITS, looks: LOOKS },

      publicRoutes: (api, wrap) => photoRoute(api, wrap, cards.photo),

      routes(api, wrap) {
        api.get('/sets', wrap(async (req, res) => res.json({ sets: await cards.listSets(req.user.id), admin: cards.isAdmin(req.user.id) })));
        api.post('/sets', wrap(async (req, res) => res.status(201).json({ set: await cards.createSet(req.user.id, req.body) })));
        api.get('/sets/:id', wrap(async (req, res) => res.json({ set: await cards.getSet(req.params.id, req.user.id) })));
        api.put('/sets/:id', wrap(async (req, res) => res.json({ set: await cards.updateSet(req.params.id, req.user.id, req.body) })));
        api.delete('/sets/:id', wrap(async (req, res) => { await cards.deleteSet(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.put('/sets/:id/stats/:key', wrap(async (req, res) => res.json({ set: await cards.setStat(req.params.id, req.user.id, req.params.key, req.body?.values) })));
        api.post('/sets/:id/cards', wrap(async (req, res) => res.status(201).json({ card: await cards.addCard(req.params.id, req.user.id, req.body) })));
        api.put('/cards/:id', wrap(async (req, res) => res.json({ card: await cards.updateCard(req.params.id, req.user.id, req.body) })));
        api.delete('/cards/:id', wrap(async (req, res) => { await cards.deleteCard(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.put('/cards/:id/photo', express.raw({ type: 'image/*', limit: CARD_LIMITS.photoBytes }), wrap(async (req, res) => res.json({ card: await cards.setPhoto(req.params.id, req.user.id, req.body) })));
        api.delete('/cards/:id/photo', wrap(async (req, res) => res.json({ card: await cards.removePhoto(req.params.id, req.user.id) })));

        tableRoutes(api, wrap, { rooms });
      },

      events: (user) => tableEvents('wwe', rooms, user),

      /** Somebody deletes their account: their own cards and pictures go too. */
      forget: (userId) => cards.forget(userId),
      summary: (userId) => tableSummary(saved, userId),

      async sweep() {
        await rooms.sweep();
        await cards.sweepPhotos();
      },
    };
  },
};
