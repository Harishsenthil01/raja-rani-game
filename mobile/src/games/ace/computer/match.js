/** Ace in Cards against the computer: how the shared match host (platform/computer/soloMatch.js) plays it. */
import { createSoloMatch } from '../../../platform/computer/soloMatch.js';
import { LIMITS, PACE, sanitizeConfig } from '../local/config.js';
import { advance, begin, createMatch, endMatch, nextRound, playCard, stepMs, timeUp, viewMatch } from '../local/engine.js';
import { PlayError } from '../local/host.js';
import { AceInCardsAIAdapter } from './AceInCardsAIAdapter.js';

export const solo = createSoloMatch({
  id: 'ace',
  minPlayers: LIMITS.minPlayers,
  maxPlayers: LIMITS.maxPlayers,
  adapter: new AceInCardsAIAdapter(),
  pace: 0.6, // 60 to 110 cards are played in a round
  grace: PACE.graceMs,
  create({ ids, rules }) {
    const clock = rules.turnSeconds;
    const { config, errors } = sanitizeConfig({ ...rules, maxPlayers: undefined, turnSeconds: clock || undefined });
    if (errors.length) throw new PlayError(errors[0]);
    if (clock === 0) config.turnSeconds = 0;
    const match = createMatch({ playerIds: ids, config });
    return { match, config };
  },
  step: (m) => stepMs(m, PACE),
  go: (m) => (m.phase === 'deal' ? begin(m) : advance(m)),
  turnOf: (m) => (m.phase === 'play' ? m.turnId : null),
  play: (m, id, move) => playCard(m, { userId: id, turn: m.turn, ...(typeof move === 'string' ? { card: move } : move) }),
  next: (m, { turn } = {}) => nextRound(m, { turn }),
  timeUp: (m) => timeUp(m),
  seconds: (config) => config.turnSeconds,
  view: viewMatch,
  done: (m) => m.phase === 'done',
  // Safe in this round, or out of the match: only watching now.
  out: (m, id) => m.phase === 'play' && !m.hands[id].length,
  pause: (m) => m.phase === 'result',
  end(m) {
    if (!m.log.length) return false;
    endMatch(m);
    return true;
  },
  won: (m, id) => m.result.winnerIds.includes(id),
  table: ({ me, view, players, config, level, held, thinking, startedAt, finishedAt, match }) => ({
    game: 'ace',
    solo: true,
    code: null,
    me,
    hostId: me,
    status: match.phase === 'done' ? 'finished' : 'playing',
    config,
    level,
    paused: held,
    thinking,
    minPlayers: LIMITS.minPlayers,
    players: players.map((p) => ({ userId: p.id, username: p.name, computer: !!p.computer, hue: p.hue, ready: true, online: true })),
    waiting: null,
    match: { ...view, names: Object.fromEntries(players.map((p) => [p.id, p.name])), startedAt, finishedAt },
  }),
});
