// COPY of server/src/games/cricket/formats.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// The two kinds of Cricket Cards. IPL is a T20 competition and an ODI is a 50-over international, so their figures
// are never mixed: a player who has both has two separate cards.
//
// ONE LINE FOR EACH STATISTIC. To add one, remove one, change the order or change which value wins, change it here,
// then run `npm run copy-rules`:
//   key     how the figure is called in players.js and in the database
//   name    what it says on the card (translated in the app: cricket.stat.<key>)
//   better  'high' or 'low': which value wins
//   format  number   1,234
//           decimal  45.30
//           score    200*  a score not out; it beats the same score out
//           bowling  5/32  wickets for runs: more wickets win, then fewer runs
// The app runs a copy of this file for Pass & Play and against computers.

const stat = (key, name, better, format = 'number') => ({ key, name, unit: '', better, format, none: 'N/A' });

const CAREER = [
  stat('matches', 'Matches', 'high'),
  stat('runs', 'Runs', 'high'),
  stat('top', 'Highest score', 'high', 'score'),
  stat('average', 'Batting average', 'high', 'decimal'),
  stat('strike', 'Strike rate', 'high', 'decimal'),
  stat('hundreds', 'Centuries', 'high'),
  stat('fifties', 'Half-centuries', 'high'),
  stat('wickets', 'Wickets', 'high'),
  stat('bowling', 'Bowling average', 'low', 'decimal'),
  stat('economy', 'Economy rate', 'low', 'decimal'),
  stat('best', 'Best bowling', 'high', 'bowling'),
  stat('catches', 'Catches', 'high'),
];

/** `id` is what a room's rules keep (config.setId), `key` is what the players' figures are filed under. */
export const FORMATS = [
  { id: 1, key: 'ipl', name: 'IPL', attributes: [...CAREER, stat('sixes', 'Sixes', 'high')] },
  { id: 2, key: 'odi', name: 'ODI / World Cup', attributes: CAREER },
];
export const formatOf = (id) => FORMATS.find((f) => f.id === Number(id) || f.key === id) ?? null;

export const ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper'];
export const COUNTRIES = ['Afghanistan', 'Australia', 'Bangladesh', 'England', 'India', 'Ireland', 'Namibia', 'Nepal', 'Netherlands', 'New Zealand', 'Pakistan', 'Scotland', 'South Africa', 'Sri Lanka', 'United Arab Emirates', 'United States', 'West Indies', 'Zimbabwe'];
/** The teams of the IPL, today's and those that no longer play. */
export const TEAMS = {
  CSK: 'Chennai Super Kings', DC: 'Delhi Capitals', GT: 'Gujarat Titans', KKR: 'Kolkata Knight Riders', LSG: 'Lucknow Super Giants',
  MI: 'Mumbai Indians', PBKS: 'Punjab Kings', RCB: 'Royal Challengers Bengaluru', RR: 'Rajasthan Royals', SRH: 'Sunrisers Hyderabad',
  DEC: 'Deccan Chargers', GL: 'Gujarat Lions', KTK: 'Kochi Tuskers Kerala', PWI: 'Pune Warriors India', RPS: 'Rising Pune Supergiant',
};

/** A figure as it is written ("200*", "5/32", "45.3") → the number it is compared by. Null: there is none. Undefined: it can't be read. */
export function readStat({ format }, written) {
  const text = String(written ?? '').replace(/[,\s]/g, '');
  if (!text || /^(n\/a|[–-])$/i.test(text)) return null;
  if (format === 'score') {
    const m = text.match(/^(\d{1,3})(\*?)$/);
    return m ? Number(m[1]) + (m[2] ? 0.5 : 0) : undefined;
  }
  if (format === 'bowling') {
    const m = text.match(/^(\d{1,2})\/(\d{1,3})$/);
    return m && Number(m[1]) <= 10 ? Number(m[1]) * 1000 - Number(m[2]) : undefined;
  }
  if (!/^\d{1,6}(\.\d+)?$/.test(text)) return undefined;
  const n = Number(text);
  return format === 'decimal' ? Math.floor(n * 100 + 1e-6) / 100 : Number.isInteger(n) ? n : undefined; // cricket cuts averages off, it doesn't round them
}

/** The other way round: the number a figure is compared by → how it is written. */
export function writeStat({ format }, value) {
  if (value === null || value === undefined) return '';
  if (format === 'score') return `${Math.floor(value)}${value % 1 ? '*' : ''}`;
  if (format === 'bowling') { const wickets = Math.max(0, Math.ceil(value / 1000)); return `${wickets}/${wickets * 1000 - value}`; }
  return format === 'decimal' ? value.toFixed(2) : String(value);
}

/**
 * The statistics a match is played with. One that fewer than half of the cards have can't be called: whoever has a
 * value would beat everybody without one. It comes back by itself when the figures have been filled in.
 */
export function played(attributes, cards) {
  const has = (key) => cards.filter((c) => typeof c.stats?.[key] === 'number').length;
  const enough = attributes.filter((a) => has(a.key) * 2 >= cards.length);
  return enough.length > 1 ? enough : attributes;
}
