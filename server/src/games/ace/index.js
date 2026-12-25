// Ace in Cards, as Retro Game sees it: what it's called, its web requests and its live events.
// See games/index.js for what a game module provides.

import { createGameStore } from '../../platform/gameStore.js';
import { PlayError } from '../../platform/errors.js';
import { LIMITS, RULES, defaultConfig } from './config.js';
import { numbers } from './record.js';
import { AceRooms } from './rooms.js';

export const ace = {
  id: 'ace',
  name: 'Ace in Cards',

  async create({ store, emitToUser, timing, onAccountGone }) {
    const saved = createGameStore(store.sql, 'ace');
    await saved.takeOver(saved.oldMatches(numbers));
    const rooms = new AceRooms({ store, saved, emitToUser, timing });
    rooms.onAccountGone = onAccountGone;

    /** Everything a player has done in finished matches. */
    const statsOf = async (userId) => {
      const { played, wins, winRate, stats } = await saved.totals(userId);
      const n = (key) => stats[key] ?? 0;
      return { played, wins, winRate, rounds: n('rounds'), roundsWon: n('won'), roundsLost: n('lost'), clean: n('clean'), cuts: n('cuts'), piles: n('piles'), taken: n('taken'), most: n('max:most') };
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
        // Only app 2.0.0 asks for these two; matches aren't kept any more.
        api.get('/history', (req, res) => res.json({ matches: [] }));
        api.get('/stats', wrap(async (req, res) => res.json({ stats: { ...(await statsOf(req.user.id)), collected: {} } })));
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
