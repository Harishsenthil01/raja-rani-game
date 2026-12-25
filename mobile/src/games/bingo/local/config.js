// COPY of server/src/games/bingo/config.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Paper Bingo's options: limits, the choices a host can make, and the cleaner that every incoming
// config passes through. Nothing here knows about sockets or the database.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

/**
 * The sizes of sheet. The host picks one for the whole room, because everyone plays with the same numbers.
 * It never depends on how many players there are. Every completed line crosses out one of the letters, and
 * the last letter wins: a sheet with 6 boxes in a row needs 6 lines, so its word has one O more.
 */
export const MODES = [
  { id: 'standard', name: '5 × 5', size: 5, numbers: 25, letters: 'BINGO' },
  { id: 'six', name: '6 × 6', size: 6, numbers: 36, letters: 'BINGOO' },
  { id: 'seven', name: '7 × 7', size: 7, numbers: 49, letters: 'BINGOOO' },
  { id: 'eight', name: '8 × 8', size: 8, numbers: 64, letters: 'BINGOOOO' },
];

export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 8,
  roomName: 24, // letters
  turnSeconds: { min: 10, max: 120 },
};

/** How long each step is shown, in ms. */
export const PACE = {
  startMs: 6600, // everyone gets a sheet, the numbers are written in, and the pencil picks who starts
  callMs: 2300, // the number goes to the top and is crossed out on every sheet
  lineMs: 1100, // more when somebody completes a line
  winMs: 3200, // and more when that is the last one
  graceMs: 800, // after the clock reaches zero: online, a tap made just in time may still be on its way
};

/** Every rule the host can choose, with the words the app shows. The first option is the default. */
export const RULES = {
  tieRule: [
    { id: 'shared', name: 'Shared win', desc: 'Everyone who gets the last letter on the same number wins together.' },
    { id: 'lines', name: 'Most lines', desc: 'Whoever has more lines after that number wins. If that’s equal too, they share it.' },
    { id: 'caller', name: 'Whoever called it', desc: 'The player who called the number wins. If it wasn’t one of them, the next one in turn does.' },
  ],
  starter: [
    { id: 'random', name: 'Picked at random', desc: 'A pencil spins and stops at one of the players.' },
    { id: 'first', name: 'First in the list', desc: 'The turns go down the player list from the top.' },
  ],
};

export function defaultConfig() {
  return { name: '', mode: MODES[0].id, maxPlayers: 5, turnSeconds: 30, tieRule: 'shared', starter: 'random' };
}

export const modeOf = (config) => MODES.find((m) => m.id === config.mode) ?? MODES[0];

/** Control characters and marks that turn text around. (The two joiners stay: Tamil, Hindi and others need them.) */
const invisible = (c) => c < 32 || (c > 126 && c < 160) || c === 0x200b || c === 0x200e || c === 0x200f || (c > 0x2027 && c < 0x202f) || (c > 0x205f && c < 0x2070) || c === 0xfeff;

/** A room name as it is shown: one line, no odd spaces or invisible characters. */
export function cleanName(raw) {
  const text = [...String(raw ?? '')].map((ch) => (invisible(ch.codePointAt(0)) ? ' ' : ch)).join('').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, LIMITS.roomName).join('').trim();
}

export function sanitizeConfig(raw) {
  const errors = [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const config = defaultConfig();

  if (src.name !== undefined) config.name = typeof src.name === 'string' ? cleanName(src.name) : '';
  const number = (key, { min, max }, message) => {
    if (src[key] === undefined) return;
    const n = Math.round(Number(src[key]));
    if (n >= min && n <= max) config[key] = n;
    else errors.push(message);
  };
  number('maxPlayers', { min: LIMITS.minPlayers, max: LIMITS.maxPlayers }, `Players must be between ${LIMITS.minPlayers} and ${LIMITS.maxPlayers}.`);
  number('turnSeconds', LIMITS.turnSeconds, `The turn timer must be ${LIMITS.turnSeconds.min} to ${LIMITS.turnSeconds.max} seconds.`);

  for (const [key, options] of [['mode', MODES], ...Object.entries(RULES)]) {
    if (src[key] === undefined) continue;
    if (options.some((o) => o.id === src[key])) config[key] = src[key];
    else errors.push('That rule is not available.');
  }
  return { config, errors };
}
