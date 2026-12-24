// WWE Cards, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import express from 'express';
import { createMatchStore } from '../../platform/matches.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, RULES, defaultConfig } from './config.js';
import { CARD_LIMITS, LOOKS } from './cards.js';
import { createCardStore } from './store.js';
import { WweRooms } from './rooms.js';

export const wwe = {
  id: 'wwe',
  name: 'WWE Cards',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const admins = (process.env.ADMIN_USERS ?? '').split(',').map((n) => n.trim()).filter(Boolean);
    const cards = await createCardStore(store, { admins });
    const matches = createMatchStore(store.sql, 'wwe');
    const rooms = new WweRooms({ store, matches, cards, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    return {
      rooms,
      cards,
      meta: { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, defaultConfig: defaultConfig(), rules: RULES, limits: LIMITS, cardLimits: CARD_LIMITS, looks: LOOKS },

      /** Photos open without signing in, because an image tag can't send a token. Their ids can't be guessed. */
      publicRoutes(api, wrap) {
        api.get('/photos/:id', wrap(async (req, res) => {
          const photo = await cards.photo(req.params.id);
          if (!photo) throw new PlayError('Photo not found.', 404);
          res.set({ 'Content-Type': photo.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
          res.send(photo.bytes);
        }));
      },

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

        api.get('/rooms/:code', wrap(async (req, res) => {
          const info = rooms.lookup(req.params.code, req.user.id);
          if (!info) throw new PlayError('No room with that code. Check it and try again.', 404);
          res.json(info);
        }));
        api.get('/history', wrap(async (req, res) => res.json({ matches: await matches.list(req.user.id) })));
        api.get('/history/:id', wrap(async (req, res) => {
          const match = await matches.get(Number(req.params.id) || 0, req.user.id);
          if (!match) throw new PlayError('Match not found.', 404);
          res.json({ match });
        }));
      },

      events: (user) => ({
        'wwe:create': async ({ config }) => ({ code: await rooms.createRoom(user, config) }),
        'wwe:join': async ({ code }) => ({ code: await rooms.join(user, code) }),
        'wwe:leave': () => rooms.leave(user),
        'wwe:config': ({ config }) => rooms.updateSettings(user, config),
        'wwe:ready': ({ ready }) => rooms.setReady(user, ready),
        'wwe:kick': ({ userId }) => rooms.kick(user, userId),
        'wwe:start': () => rooms.start(user),
        'wwe:pick': ({ stat, turn }) => rooms.pick(user, { stat, turn }),
        'wwe:end': () => rooms.end(user),
        'wwe:again': () => rooms.again(user),
        'wwe:sync': () => rooms.sync(user.id),
      }),

      async summary(userId) {
        const t = await matches.totals(userId);
        const all = await matches.playerStats(userId);
        const sum = (key) => all.reduce((n, s) => n + (Number(s[key]) || 0), 0);
        const top = (key) => all.reduce((n, s) => Math.max(n, Number(s[key]) || 0), 0);
        const favourites = {};
        for (const s of all) if (s.favourite) favourites[s.favourite] = (favourites[s.favourite] ?? 0) + 1;
        const calls = sum('calls');
        return {
          played: t.played,
          wins: t.wins,
          winRate: t.winRate,
          details: [
            { label: 'Rounds won', value: sum('won') },
            { label: 'Calls won', value: calls ? `${Math.round((sum('callsWon') / calls) * 100)}%` : '–' },
            { label: 'Most cards held', value: top('peak') },
            { label: 'Biggest win', value: top('biggest') ? `${top('biggest')} cards` : '–' },
            { label: 'Favourite stat', value: Object.entries(favourites).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '–' },
          ],
        };
      },

      async sweep() {
        await rooms.sweep();
        await cards.sweepPhotos();
      },
    };
  },
};
