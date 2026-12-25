// Paper Bingo, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import { createGameStore } from '../../platform/gameStore.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, MODES, RULES, defaultConfig } from './config.js';
import { numbers } from './record.js';
import { BingoRooms } from './rooms.js';

export const bingo = {
  id: 'bingo',
  name: 'Paper Bingo',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const saved = createGameStore(store.sql, 'bingo');
    await saved.takeOver(saved.oldMatches(numbers));
    const rooms = new BingoRooms({ store, saved, emitToUser, timing });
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
        api.get('/history', (req, res) => res.json({ matches: [] })); // only app 2.0.0 asks; matches aren't kept any more
      },

      events: (user) => ({
        'bingo:create': async ({ config }) => ({ code: await rooms.createRoom(user, config) }),
        'bingo:join': async ({ code }) => ({ code: await rooms.join(user, code) }),
        'bingo:leave': () => rooms.leave(user),
        'bingo:config': ({ config }) => rooms.updateSettings(user, config),
        'bingo:sheet': ({ way, grid, mode }) => rooms.fill(user, { way, grid, mode }),
        'bingo:ready': ({ ready, mode }) => rooms.setReady(user, ready, mode),
        'bingo:kick': ({ userId }) => rooms.kick(user, userId),
        'bingo:start': ({ mode }) => rooms.start(user, mode),
        'bingo:call': ({ number, turn }) => rooms.call(user, { number, turn }),
        'bingo:end': () => rooms.end(user),
        'bingo:again': () => rooms.again(user),
        'bingo:sync': () => rooms.sync(user.id),
      }),

      async summary(userId) {
        const { played, wins, winRate, best, stats } = await saved.totals(userId);
        return {
          played,
          wins,
          winRate,
          details: [
            { label: 'Lines completed', value: stats.lines ?? 0 },
            { label: 'Most lines in a match', value: best },
            { label: 'Fastest BINGO', value: stats['min:wonIn'] ? `${stats['min:wonIn']} numbers` : '–' },
            { label: 'Numbers you called', value: stats.own ?? 0 },
          ],
        };
      },

      sweep: () => rooms.sweep(),
    };
  },
};
