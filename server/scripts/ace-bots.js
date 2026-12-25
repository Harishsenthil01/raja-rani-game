// Fill an Ace in Cards room with bot players for testing: node server/scripts/ace-bots.js <ROOM_CODE> [count] [url]
// Bots sign in as bot_1, bot_2, …, join, get ready and play sensibly: they stay under the highest card if
// they can, get rid of high cards when they cut, and don't lead a suit that somebody has just cut.
import { io } from 'socket.io-client';
import { highest, playable, strength, suitOf } from '../src/games/ace/deck.js';

const [code, count = '3', url = 'http://localhost:4000'] = process.argv.slice(2);
if (!code) {
  console.error('usage: node server/scripts/ace-bots.js <ROOM_CODE> [count] [url]');
  process.exit(1);
}
const FAST = Number(process.env.BOT_DELAY_MS) || 1600;

async function signIn(name) {
  const opts = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: name, password: 'botpass123' }) };
  let res = await fetch(`${url}/api/auth/login`, opts);
  if (res.status === 401) res = await fetch(`${url}/api/auth/register`, opts);
  const data = await res.json();
  if (!data.token) throw new Error(`${name}: ${data.error}`);
  return { token: data.token, id: data.user.id };
}

/** `empty`: the suits each of the others has run out of, as far as the bot has seen. */
function choose({ hand, pile, table, counts, turnId }, empty) {
  const lead = table.length ? suitOf(table[0].card) : null;
  const cards = [...playable(hand, lead, pile)].sort((a, b) => strength(a) - strength(b));
  if (!lead) {
    const cutters = (suit) => Object.keys(counts).filter((id) => counts[id] && Number(id) !== turnId && empty[id]?.has(suit)).length;
    return cards.sort((a, b) => cutters(suitOf(a)) - cutters(suitOf(b)) || strength(a) - strength(b))[0];
  }
  if (suitOf(cards[0]) !== lead) return cards.at(-1);
  const top = strength(highest(table).card);
  return cards.filter((x) => strength(x) < top).at(-1) ?? cards.at(-1);
}

for (let i = 1; i <= Number(count); i++) {
  const name = `bot_${i}`;
  const { token, id } = await signIn(name);
  const s = io(url, { auth: { token }, transports: ['websocket'] });
  let played = null;
  let empty = {};
  let seen = null;
  s.on('connect', () => s.emit('ace:join', { code }, (r) => {
    console.log(name, r.ok ? `joined ${code}` : r.error);
    if (r.ok) s.emit('ace:ready', { ready: true }, () => {});
  }));
  s.on('ace:state', (st) => {
    const m = st.match;
    if (st.status === 'lobby') {
      played = null;
      if (!st.players.find((p) => p.userId === id)?.ready) s.emit('ace:ready', { ready: true }, () => {});
    }
    if (m?.phase === 'deal') empty = {};
    if (m?.last && seen !== m.turn) {
      seen = m.turn;
      const { kind, cutId, highId } = m.last;
      if (kind === 'cut') {
        (empty[cutId] ??= new Set()).add(suitOf(m.table[0].card));
        empty[highId] = new Set(); // has just taken cards of several suits
      }
    }
    if (st.status !== 'playing' || m.phase !== 'play' || m.turnId !== id || played === m.turn) return;
    played = m.turn;
    setTimeout(() => s.emit('ace:play', { card: choose(m, empty), turn: m.turn }, () => {}), FAST * (0.6 + Math.random() * 0.8));
  });
}
console.log('bots running — Ctrl+C to stop');
