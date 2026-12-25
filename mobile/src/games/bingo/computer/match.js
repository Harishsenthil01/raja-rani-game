/** Paper Bingo against the computer: how the shared match host (platform/computer/soloMatch.js) plays it. */
import { createSoloMatch } from '../../../platform/computer/soloMatch.js';
import { LIMITS, PACE, modeOf, sanitizeConfig } from '../local/config.js';
import { advance, begin, callNumber, createMatch, endMatch, stepMs, timeUp, viewMatch } from '../local/engine.js';
import { makeOther } from '../local/grid.js';
import { PlayError } from '../local/host.js';
import { PaperBingoAIAdapter } from './PaperBingoAIAdapter.js';

export const solo = createSoloMatch({
  id: 'bingo',
  minPlayers: LIMITS.minPlayers,
  maxPlayers: LIMITS.maxPlayers,
  adapter: new PaperBingoAIAdapter(),
  grace: PACE.graceMs,
  /** `sheet`: the one the person filled in, { way, grid }. The computers always get a random one. */
  create({ ids, rules, sheet }) {
    const clock = rules.turnSeconds;
    const { config, errors } = sanitizeConfig({ ...rules, maxPlayers: undefined, turnSeconds: clock || undefined });
    if (errors.length) throw new PlayError(errors[0]);
    if (clock === 0) config.turnSeconds = 0;
    const sheets = {};
    for (const [i, id] of ids.entries()) sheets[id] = i === 0 && sheet ? sheet.grid : makeOther(Object.values(sheets), modeOf(config));
    const match = createMatch({ playerIds: ids, config, sheets });
    return { match, config };
  },
  again: () => ({}), // new sheets for everybody
  step: (m) => stepMs(m, PACE),
  go: (m) => (m.phase === 'start' ? begin(m) : advance(m)),
  turnOf: (m) => (m.phase === 'choose' ? m.callerId : null),
  play: (m, id, move) => callNumber(m, { userId: id, turn: m.turn, ...(typeof move === 'number' ? { number: move } : move) }),
  timeUp: (m) => timeUp(m),
  seconds: (config) => config.turnSeconds,
  view: viewMatch,
  done: (m) => m.phase === 'done',
  end(m) {
    if (!m.called.length) return false;
    endMatch(m);
    return true;
  },
  won: (m, id) => m.result.winnerIds.includes(id),
  table: ({ me, view, players, config, level, held, thinking, startedAt, finishedAt, match, more }) => ({
    game: 'bingo',
    solo: true,
    own: more?.sheet?.way === 'own', // they filled in their sheet themselves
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
    missed: null,
    match: { ...view, names: Object.fromEntries(players.map((p) => [p.id, p.name])), startedAt, finishedAt },
  }),
});
