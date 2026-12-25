/**
 * WWE Cards against the computer: how the shared match host (platform/computer/soloMatch.js) plays it. Cricket Cards
 * is played by the same rules and gets a host of its own (games/cricket/phone.js).
 */
import { createSoloMatch } from '../../../platform/computer/soloMatch.js';
import { LIMITS, PACE, sanitizeConfig } from '../local/config.js';
import { advance, begin, callStat, createMatch, endMatch, timeUp, viewMatch } from '../local/engine.js';
import { PlayError } from '../local/host.js';
import { strengths, WWEAIAdapter } from './WWEAIAdapter.js';

const KEEP_LOG = 30;

export const createSolo = (id) => createSoloMatch({
  id,
  minPlayers: LIMITS.minPlayers,
  maxPlayers: LIMITS.maxPlayers,
  adapter: new WWEAIAdapter(),
  grace: PACE.graceMs,
  /** `deck`: { id, name, attributes, cards } (see local/cards.js). */
  create({ ids, rules, deck }) {
    const clock = rules.turnSeconds;
    const { config, errors } = sanitizeConfig({ ...rules, maxPlayers: undefined, turnSeconds: clock || undefined });
    if (errors.length) throw new PlayError(errors[0]);
    if (clock === 0) config.turnSeconds = 0;
    const match = createMatch({ playerIds: ids, cards: deck.cards, attributes: deck.attributes, config });
    const set = { id: deck.id, name: deck.name };
    return { match, config, extra: { ...strengths(deck), set } };
  },
  step: (m) => (m.phase === 'deal' ? PACE.dealMs : m.phase === 'reveal' ? PACE.revealMs + m.showdown.plays.length * PACE.cardMs : null),
  go: (m) => (m.phase === 'deal' ? begin(m) : advance(m)),
  turnOf: (m) => (m.phase === 'choose' ? m.callerId : null),
  play: (m, id, move) => callStat(m, { userId: id, turn: m.turn, ...(typeof move === 'string' ? { stat: move } : move) }),
  timeUp: (m) => timeUp(m),
  seconds: (config) => config.turnSeconds,
  view: viewMatch,
  done: (m) => m.phase === 'done',
  out: (m, id) => m.out.some((o) => o.userId === id),
  end(m) {
    if (!m.log.length) return false;
    endMatch(m, 'host');
    return true;
  },
  won: (m, id) => m.result.winnerIds.includes(id),
  tidy(m) { if (m.log.length > KEEP_LOG * 2) m.log.splice(0, m.log.length - KEEP_LOG); },
  table: ({ me, view, players, config, level, extra, held, thinking, startedAt, finishedAt, match }) => ({
    game: id,
    solo: true,
    code: null,
    me,
    hostId: me,
    status: match.phase === 'done' ? 'finished' : 'playing',
    config,
    level,
    set: { ...extra.set, attributes: match.attributes },
    paused: held,
    thinking,
    minPlayers: LIMITS.minPlayers,
    players: players.map((p) => ({ userId: p.id, username: p.name, computer: !!p.computer, hue: p.hue, ready: true, online: true })),
    waiting: null,
    match: { ...view, names: Object.fromEntries(players.map((p) => [p.id, p.name])), startedAt, finishedAt },
  }),
});

export const solo = createSolo('wwe');
