// What every game at this kind of table has in common: its live events and its totals for the
// profile. WWE Cards and Cricket Cards both use it; what differs is where their cards come from.

import { PlayError } from '../../platform/errors.js';

export const tableEvents = (id, rooms, user) => ({
  [`${id}:create`]: async ({ config }) => ({ code: await rooms.createRoom(user, config) }),
  [`${id}:join`]: async ({ code }) => ({ code: await rooms.join(user, code) }),
  [`${id}:leave`]: () => rooms.leave(user),
  [`${id}:config`]: ({ config }) => rooms.updateSettings(user, config),
  [`${id}:ready`]: ({ ready }) => rooms.setReady(user, ready),
  [`${id}:kick`]: ({ userId }) => rooms.kick(user, userId),
  [`${id}:start`]: () => rooms.start(user),
  [`${id}:pick`]: ({ stat, turn }) => rooms.pick(user, { stat, turn }),
  [`${id}:end`]: () => rooms.end(user),
  [`${id}:again`]: () => rooms.again(user),
  [`${id}:sync`]: () => rooms.sync(user.id),
});

export function tableRoutes(api, wrap, { rooms }) {
  api.get('/rooms/:code', wrap(async (req, res) => {
    const info = rooms.lookup(req.params.code, req.user.id);
    if (!info) throw new PlayError('No room with that code. Check it and try again.', 404);
    res.json(info);
  }));
  api.get('/history', (req, res) => res.json({ matches: [] })); // only app 2.0.0 asks; matches aren't kept any more
}

export async function tableSummary(saved, userId) {
  const { played, wins, winRate, stats } = await saved.totals(userId);
  const favourite = Object.entries(stats).filter(([k]) => k.startsWith('called:')).sort((a, b) => b[1] - a[1])[0]?.[0].slice(7);
  return {
    played,
    wins,
    winRate,
    details: [
      { label: 'Rounds won', value: stats.won ?? 0 },
      { label: 'Calls won', value: stats.calls ? `${Math.round((stats.callsWon / stats.calls) * 100)}%` : '–' },
      { label: 'Most cards held', value: stats['max:peak'] ?? 0 },
      { label: 'Biggest win', value: stats['max:biggest'] ? `${stats['max:biggest']} cards` : '–' },
      { label: 'Favourite stat', value: favourite ?? '–' },
    ],
  };
}

/** Photos open without signing in, because an image tag can't send a token. Their ids can't be guessed. */
export const photoRoute = (api, wrap, find) => api.get('/photos/:id', wrap(async (req, res) => {
  const photo = await find(req.params.id);
  if (!photo) throw new PlayError('Photo not found.', 404);
  res.set({ 'Content-Type': photo.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
  res.send(photo.bytes);
}));
