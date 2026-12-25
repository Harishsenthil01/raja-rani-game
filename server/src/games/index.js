// The games on Retro Game. To add one: put its rules, rooms and routes in a folder of its own and add
// it to GAMES. Accounts, sign-in, live connections, saved rooms and totals are shared, and no
// existing game has to change.
//
// A game module is { id, name, create(ctx) }, where create() returns:
//   rooms                 a GameRooms (platform/rooms.js)
//   meta                  whatever the app needs to know about the game's options
//   publicRoutes, routes  (api, wrap) => adds web requests under /api/<id>/
//   events                (user) => { 'id:event': (payload) => reply }
//   summary               (userId) => { played, wins, winRate, details: [{ label, value }] }
//   sweep                 () => regular clean-up
// Voice chat comes with the platform: app.js gives every game's rooms their own voice line.
//
// Raja Rani was here first: it keeps its own engine, rooms and routes exactly as they were
// (game/, rooms.js and app.js) and only shares accounts and the profile with the others.

import { ace } from './ace/index.js';
import { bingo } from './bingo/index.js';
import { cricket } from './cricket/index.js';
import { wwe } from './wwe/index.js';

export const GAMES = [wwe, bingo, ace, cricket];

export async function createGames(ctx, list = GAMES) {
  const games = [];
  for (const g of list) games.push({ id: g.id, name: g.name, ...(await g.create({ ...ctx, timing: ctx.timing?.[g.id] })) });
  return games;
}

/** Raja Rani's own statistics in the shape every other game reports. */
export async function rajaRaniSummary(totals, userId) {
  const s = await totals.profile(userId);
  const guesses = s.correct + s.wrong;
  const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  return {
    played: s.games,
    wins: s.wins,
    winRate: s.win_rate,
    details: [
      { label: 'Money earned', value: rupees(s.earned) },
      { label: 'Best game', value: rupees(s.best_game) },
      { label: 'Rounds played', value: s.rounds },
      { label: 'Right guesses', value: guesses ? `${Math.round((s.correct / guesses) * 100)}%` : '–' },
    ],
  };
}
