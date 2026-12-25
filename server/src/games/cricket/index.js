// Cricket Cards, as Retro Game sees it. It is played at the table of WWE Cards: the same rules, clocks and rooms
// (games/wwe/), with cricketers and their real figures. See docs/cricket-cards-plan.md.

import express from 'express';
import { createGameStore } from '../../platform/gameStore.js';
import { LIMITS, RULES, defaultConfig } from '../wwe/config.js';
import { WweRooms } from '../wwe/rooms.js';
import { numbers } from '../wwe/record.js';
import { photoRoute, tableEvents, tableRoutes, tableSummary } from '../wwe/table.js';
import { COUNTRIES, FORMATS, ROLES, TEAMS } from './formats.js';
import { PLAYER_LIMITS, createPlayerStore } from './store.js';

export const cricket = {
  id: 'cricket',
  name: 'Cricket Cards',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const admins = (process.env.ADMIN_USERS ?? '').split(',').map((n) => n.trim()).filter(Boolean);
    const players = await createPlayerStore(store, { admins });
    const saved = createGameStore(store.sql, 'cricket');
    await saved.takeOver(saved.oldMatches(numbers));
    const rooms = new WweRooms({ game: 'cricket', store, saved, cards: players, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    return {
      rooms,
      players,
      meta: {
        minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, rules: RULES, limits: LIMITS, defaultConfig: { ...defaultConfig(), setId: FORMATS[0].id },
        formats: FORMATS, cardLimits: PLAYER_LIMITS, roles: ROLES, countries: COUNTRIES, teams: TEAMS,
      },

      publicRoutes: (api, wrap) => photoRoute(api, wrap, players.photo),

      routes(api, wrap) {
        api.get('/formats', wrap(async (req, res) => res.json({ sets: await players.formats() })));
        api.get('/players', wrap(async (req, res) => res.json({ players: await players.list(), admin: players.isAdmin(req.user.id), most: PLAYER_LIMITS.players })));
        api.post('/players', wrap(async (req, res) => res.status(201).json({ player: await players.add(req.user.id, req.body) })));
        api.get('/players/:id', wrap(async (req, res) => res.json({ player: await players.read(req.params.id), admin: players.isAdmin(req.user.id) })));
        api.put('/players/:id', wrap(async (req, res) => res.json({ player: await players.update(req.params.id, req.user.id, req.body) })));
        api.delete('/players/:id', wrap(async (req, res) => { await players.remove(req.params.id, req.user.id); res.json({ ok: true }); }));
        api.put('/players/:id/photo', express.raw({ type: 'image/*', limit: PLAYER_LIMITS.photoBytes }), wrap(async (req, res) => res.json({ player: await players.setPhoto(req.params.id, req.user.id, req.body) })));
        api.delete('/players/:id/photo', wrap(async (req, res) => res.json({ player: await players.removePhoto(req.params.id, req.user.id) })));
        tableRoutes(api, wrap, { rooms });
      },

      events: (user) => tableEvents('cricket', rooms, user),
      summary: (userId) => tableSummary(saved, userId),
      sweep: () => rooms.sweep(),
    };
  },
};
