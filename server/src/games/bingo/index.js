// Paper Bingo, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import { createMatchStore } from '../../platform/matches.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, MODES, RULES, defaultConfig } from './config.js';
import { seenBy } from './record.js';
import { BingoRooms } from './rooms.js';

export const bingo = {
  id: 'bingo',
  name: 'Paper Bingo',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const matches = createMatchStore(store.sql, 'bingo');
    const rooms = new BingoRooms({ store, matches, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    return {
      rooms,
      meta: { minPlayers: LIMITS.minPlayers, maxPlayers: LIMITS.maxPlayers, defaultConfig: defaultConfig(), rules: RULES, limits: LIMITS, modes: MODES },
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
          res.json({ match: seenBy(match, req.user.id) }); // the other players' sheets stay private
        }));
      },

      events: (user) => ({
        'bingo:create': async ({ config }) => ({ code: await rooms.createRoom(user, config) }),
        'bingo:join': async ({ code }) => ({ code: await rooms.join(user, code) }),
        'bingo:leave': () => rooms.leave(user),
        'bingo:config': ({ config }) => rooms.updateSettings(user, config),
        'bingo:ready': ({ ready }) => rooms.setReady(user, ready),
        'bingo:kick': ({ userId }) => rooms.kick(user, userId),
        'bingo:start': () => rooms.start(user),
        'bingo:call': ({ number, turn }) => rooms.call(user, { number, turn }),
        'bingo:end': () => rooms.end(user),
        'bingo:again': () => rooms.again(user),
        'bingo:sync': () => rooms.sync(user.id),
      }),

      async summary(userId) {
        const t = await matches.totals(userId);
        const all = await matches.playerStats(userId);
        const fastest = Math.min(...all.map((s) => Number(s.wonIn) || Infinity));
        return {
          played: t.played,
          wins: t.wins,
          winRate: t.winRate,
          details: [
            { label: 'Lines completed', value: all.reduce((n, s) => n + (s.lines?.length ?? 0), 0) },
            { label: 'Most lines in a match', value: t.best },
            { label: 'Fastest BINGO', value: Number.isFinite(fastest) ? `${fastest} numbers` : '–' },
            { label: 'Numbers you called', value: all.reduce((n, s) => n + (Number(s.own) || 0), 0) },
          ],
        };
      },

      sweep: () => rooms.sweep(),
    };
  },
};
