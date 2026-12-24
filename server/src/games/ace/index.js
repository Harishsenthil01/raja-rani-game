// Ace in Cards, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import { createMatchStore } from '../../platform/matches.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, RULES, defaultConfig } from './config.js';
import { penaltyCards } from './penalty.js';
import { AceRooms } from './rooms.js';

export const ace = {
  id: 'ace',
  name: 'Ace in Cards',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const matches = createMatchStore(store.sql, 'ace');
    const rooms = new AceRooms({ store, matches, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    /** Everything a player has done in finished matches. */
    const statsOf = async (userId) => {
      const { played, wins, winRate } = await matches.totals(userId);
      const all = await matches.playerStats(userId);
      const sum = (key) => all.reduce((n, s) => n + (Number(s[key]) || 0), 0);
      const collected = {}; // how often they have been given each penalty card
      for (const card of all.flatMap((s) => penaltyCards(s.penalties ?? []))) collected[card] = (collected[card] ?? 0) + 1;
      return {
        played,
        wins,
        winRate,
        rounds: sum('rounds'),
        roundsWon: sum('won'),
        roundsLost: sum('lost'),
        clean: all.filter((s) => !s.penalties?.length).length,
        cuts: sum('cuts'),
        piles: sum('piles'),
        taken: sum('taken'),
        most: Math.max(0, ...all.map((s) => Number(s.most) || 0)),
        collected,
      };
    };

    return {
      rooms,
      meta: { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, defaultConfig: defaultConfig(), rules: RULES, limits: LIMITS },
      publicRoutes() {},

      routes(api, wrap) {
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
        api.get('/stats', wrap(async (req, res) => res.json({ stats: await statsOf(req.user.id) })));
      },

      events: (user) => ({
        'ace:create': async ({ config }) => ({ code: await rooms.createRoom(user, config) }),
        'ace:join': async ({ code }) => ({ code: await rooms.join(user, code) }),
        'ace:leave': () => rooms.leave(user),
        'ace:config': ({ config }) => rooms.updateSettings(user, config),
        'ace:ready': ({ ready }) => rooms.setReady(user, ready),
        'ace:kick': ({ userId }) => rooms.kick(user, userId),
        'ace:start': () => rooms.start(user),
        'ace:play': ({ card, turn }) => rooms.play(user, { card, turn }),
        'ace:next': ({ turn }) => rooms.next(user, { turn }),
        'ace:end': () => rooms.end(user),
        'ace:again': () => rooms.again(user),
        'ace:sync': () => rooms.sync(user.id),
      }),

      async summary(userId) {
        const t = await statsOf(userId);
        return {
          played: t.played,
          wins: t.wins,
          winRate: t.winRate,
          details: [
            { label: 'Rounds won', value: t.roundsWon },
            { label: 'Penalty cards', value: t.roundsLost },
            { label: 'Matches without one', value: t.clean },
            { label: 'Cuts', value: t.cuts },
            { label: 'Piles picked up', value: t.piles },
          ],
        };
      },

      sweep: () => rooms.sweep(),
    };
  },
};
