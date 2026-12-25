/**
 * Raja Rani against the computer: how the shared match host (platform/computer/soloMatch.js) plays it. The
 * rules are the server's (a copy in src/game), and the table gets the same `room` as an online game has.
 *
 * The match here is a whole game of several rounds:
 *   round    the round on the table (see game/engine.js)
 *   status   'playing', 'round_end' (the results are up until the player goes on) or 'finished'
 *   turn     goes up with every move, over all rounds
 */
import { createSoloMatch } from '../../../platform/computer/soloMatch.js';
import { defaultConfig, LIMITS, buildDeck, sanitizeConfig } from '../../../game/config.js';
import { applyGuess, applyTimeout, dealRound, roundResults, viewRound } from '../../../game/engine.js';
import { showing } from '../moves.js';
import { RajaRaniAIAdapter } from './RajaRaniAIAdapter.js';

const REVEAL_MS = 5000; // the same as online

/**
 * Everybody needs a role of their own, and there are five. With more than five players these join the
 * court, between the Mandri and the Police, so the five that everybody knows are always there.
 */
export const COURT = [
  { id: 'senapati', name: 'Senapati', amount: 250, enabled: true, icon: 'sword', color: 'orange' },
  { id: 'guru', name: 'Guru', amount: 220, enabled: true, icon: 'lotus', color: 'violet' },
  { id: 'poet', name: 'Poet', amount: 190, enabled: true, icon: 'star', color: 'red' },
  { id: 'merchant', name: 'Merchant', amount: 160, enabled: true, icon: 'coin', color: 'cyan' },
  { id: 'soldier', name: 'Soldier', amount: 130, enabled: true, icon: 'castle', color: 'green' },
];

/** The rules with a role for everyone. Roles the player has set up are kept, and only what is missing is added. */
export function rulesFor(raw, players) {
  const { config, errors } = sanitizeConfig({ ...defaultConfig(), ...raw });
  if (errors.length) throw new Error(errors[0]);
  const on = config.roles.filter((r) => r.enabled);
  const free = COURT.filter((r) => !config.roles.some((x) => x.id === r.id || x.name.toLowerCase() === r.name.toLowerCase()));
  const more = free.slice(0, Math.max(0, players - on.length));
  const at = Math.max(1, on.length - 2);
  const roles = more.length ? [...on.slice(0, at), ...more, ...on.slice(at)] : on;
  return { ...config, roles, maxPlayers: players };
}

function deal(m) {
  m.round = dealRound({ number: m.history.length + 1, playerIds: m.players.map((p) => p.userId), config: m.config });
  m.status = 'playing';
  m.turn += 1;
}

function afterMove(m) {
  m.turn += 1;
  const { round } = m;
  if (round.phase !== 'done') return;
  const results = roundResults(round).map((r) => ({ ...r, username: m.players.find((p) => p.userId === r.userId).username }));
  for (const r of results) m.totals[r.userId] += r.earned;
  m.history.push({ number: round.number, results, finishedAt: Date.now() });
  if (m.history.length >= m.config.rounds) finish(m, null);
  else m.status = 'round_end';
}

function finish(m, reason) {
  const rows = m.players.map((p) => ({ userId: p.userId, username: p.username, total: m.totals[p.userId] })).sort((a, b) => b.total - a.total);
  let rank = 0;
  m.standings = rows.map((r, i) => {
    if (i === 0 || r.total < rows[i - 1].total) rank = i + 1;
    return { ...r, rank };
  });
  m.endReason = reason;
  m.finishedAt = Date.now();
  m.status = 'finished';
}

export const solo = createSoloMatch({
  id: 'raja-rani',
  minPlayers: LIMITS.minPlayers,
  maxPlayers: 5 + COURT.length,
  adapter: new RajaRaniAIAdapter(),
  pace: 1.35, // there is more to think about than in a card game, and an arrow has to land first
  grace: 0,
  create({ ids, players, rules }) {
    const config = rulesFor(rules, ids.length);
    buildDeck(config, ids.length); // throws if the roles don't fit
    const match = {
      config,
      players: players.map((p) => ({ userId: p.id, username: p.name })),
      round: null,
      turn: 0,
      status: 'playing',
      totals: Object.fromEntries(ids.map((id) => [id, 0])),
      history: [],
      standings: null,
      endReason: null,
      startedAt: Date.now(),
      finishedAt: null,
    };
    deal(match);
    return { match, config };
  },
  step: (m) => (m.status === 'playing' && m.round.phase === 'reveal' ? REVEAL_MS : null),
  go(m) {
    const { round } = m;
    round.phase = 'seeking';
    round.log.push({ kind: 'start', seekerId: round.seekerId, at: Date.now() });
    m.turn += 1;
  },
  turnOf: (m) => (m.status === 'playing' && m.round.phase === 'seeking' ? m.round.seekerId : null),
  play(m, id, move) {
    const { accusedId, turn } = typeof move === 'object' ? move : { accusedId: move };
    applyGuess(m.round, { seekerId: id, accusedId: Number(accusedId), config: m.config, turn });
    afterMove(m);
  },
  next(m) {
    if (m.status === 'round_end') deal(m);
  },
  timeUp(m) {
    applyTimeout(m.round);
    afterMove(m);
  },
  seconds: (config) => config.turnSeconds,
  view: (m, id) => viewRound(m.round, id),
  done: (m) => m.status === 'finished',
  // Found already: the rest of the round goes on without you.
  out: (m, id) => m.status === 'playing' && m.round.phase === 'seeking' && id in m.round.revealed && m.round.seekerId !== id,
  shown: (m) => showing(m.round.log), // an arrow has to land before the next one flies
  pause: (m) => m.status === 'round_end',
  end(m) {
    if (!m.history.length) return false;
    finish(m, 'Ended early.');
    return true;
  },
  won: (m, id) => m.standings.some((s) => s.userId === id && s.rank === 1),
  table({ me, view, players, level, held, thinking, match: m }) {
    const clock = { turnDeadline: m.deadline && m.round.phase === 'seeking' && m.round.seekerId === me ? m.deadline : null };
    return {
      code: null,
      solo: true,
      me,
      hostId: me,
      status: m.status,
      config: m.config,
      level,
      paused: held,
      thinking: view.secret ? null : thinking, // it would show who has the secret turn
      players: players.map((p) => ({ userId: p.id, username: p.name, computer: !!p.computer, hue: p.hue, online: true, left: false, seated: true, total: m.totals[p.id] })),
      game: { config: m.config, totalRounds: m.config.rounds, roundsPlayed: m.history.length, totals: m.totals, history: m.history, standings: m.standings, endReason: m.endReason, startedAt: m.startedAt, finishedAt: m.finishedAt },
      round: { ...view, ...clock },
      serverNow: Date.now(),
    };
  },
});
