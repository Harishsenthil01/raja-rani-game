// COPY of server/src/game/config.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Game configuration: defaults, presets and strict validation.
// The server never trusts a config from a client: everything goes through sanitizeConfig().

export const ICONS = ['crown', 'tiara', 'scroll', 'shield', 'mask', 'gem', 'sword', 'lotus', 'star', 'coin', 'key', 'castle'];
export const COLORS = ['gold', 'rose', 'teal', 'blue', 'slate', 'violet', 'orange', 'green', 'red', 'cyan'];

export const WRONG_GUESS_RULES = {
  swap: {
    label: 'Classic swap',
    description: 'A wrong guess swaps cards: the accused takes your card and becomes the seeker. You take their hidden card.',
  },
  reshuffle: {
    label: 'Turn reset',
    description: 'A wrong guess secretly reshuffles every hidden card. You keep your role and guess again.',
  },
  penalty: {
    label: 'Penalty & retry',
    description: 'No swap. You lose the penalty amount for this round, the accused is cleared, and you guess again.',
  },
};

export const DEFAULT_ROLES = [
  { id: 'raja', name: 'Raja', amount: 1000, enabled: true, icon: 'crown', color: 'gold' },
  { id: 'rani', name: 'Rani', amount: 500, enabled: true, icon: 'tiara', color: 'rose' },
  { id: 'mandri', name: 'Mandri', amount: 300, enabled: true, icon: 'scroll', color: 'teal' },
  { id: 'police', name: 'Police', amount: 100, enabled: true, icon: 'shield', color: 'blue' },
  { id: 'thief', name: 'Thief', amount: 0, enabled: true, icon: 'mask', color: 'slate' },
];

export const LIMITS = {
  minRoles: 3,
  maxRoles: 10,
  minPlayers: 3,
  maxRounds: 20,
  maxAmount: 1_000_000,
  maxNameLength: 16,
  maxTurnSeconds: 180,
  maxMisses: 10,
};

export function defaultConfig() {
  return {
    roles: DEFAULT_ROLES.map((r) => ({ ...r })),
    maxPlayers: 5,
    rounds: 5,
    wrongGuessRule: 'swap',
    penaltyAmount: 100,
    maxMissesPerTurn: 3,
    turnSeconds: 45,
    allowLateJoin: false,
  };
}

const int = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

/**
 * Validate and normalise a config. Returns { config, errors }.
 * `errors` lists problems that make the config unusable (e.g. duplicate names);
 * out-of-range numbers are clamped silently.
 */
export function sanitizeConfig(input) {
  const base = defaultConfig();
  const errors = [];
  const src = input && typeof input === 'object' ? input : {};

  let roles = Array.isArray(src.roles) ? src.roles.slice(0, LIMITS.maxRoles) : base.roles;
  const seenIds = new Set();
  roles = roles.map((r, i) => {
    let id = String(r?.id ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || `role${i}`;
    while (seenIds.has(id)) id = `${id}_${i}`;
    seenIds.add(id);
    return {
      id,
      name: String(r?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.maxNameLength),
      amount: int(r?.amount, 0, LIMITS.maxAmount, 0),
      enabled: r?.enabled !== false,
      icon: ICONS.includes(r?.icon) ? r.icon : ICONS[i % ICONS.length],
      color: COLORS.includes(r?.color) ? r.color : COLORS[i % COLORS.length],
    };
  });

  if (roles.some((r) => !r.name)) errors.push('Every role needs a name.');
  const names = roles.map((r) => r.name.toLowerCase());
  if (new Set(names).size !== names.length) errors.push('Role names must be unique.');
  const enabledCount = roles.filter((r) => r.enabled).length;
  if (enabledCount < LIMITS.minRoles) errors.push(`Enable at least ${LIMITS.minRoles} roles.`);

  const wrongGuessRule = Object.hasOwn(WRONG_GUESS_RULES, src.wrongGuessRule) ? src.wrongGuessRule : base.wrongGuessRule;
  const maxPlayers = int(src.maxPlayers, LIMITS.minPlayers, Math.max(LIMITS.minPlayers, enabledCount), Math.min(enabledCount, base.maxPlayers));

  const config = {
    roles,
    maxPlayers,
    rounds: int(src.rounds, 1, LIMITS.maxRounds, base.rounds),
    wrongGuessRule,
    penaltyAmount: int(src.penaltyAmount, 0, LIMITS.maxAmount, base.penaltyAmount),
    maxMissesPerTurn: int(src.maxMissesPerTurn, 0, LIMITS.maxMisses, base.maxMissesPerTurn),
    turnSeconds: int(src.turnSeconds, 0, LIMITS.maxTurnSeconds, base.turnSeconds),
    allowLateJoin: Boolean(src.allowLateJoin),
  };
  // A turn timer under 10s is unplayable; 0 means "off".
  if (config.turnSeconds > 0 && config.turnSeconds < 10) config.turnSeconds = 10;
  return { config, errors };
}

/**
 * The deck for a round with `playerCount` players: the top (N-1) enabled roles by priority
 * plus the lowest-priority role, so the chain always ends on the Thief.
 */
export function buildDeck(config, playerCount) {
  const enabled = config.roles.filter((r) => r.enabled);
  if (playerCount < LIMITS.minPlayers) throw new Error(`Need at least ${LIMITS.minPlayers} players.`);
  if (playerCount > enabled.length) throw new Error(`Only ${enabled.length} roles are enabled for ${playerCount} players.`);
  return [...enabled.slice(0, playerCount - 1), enabled[enabled.length - 1]];
}
