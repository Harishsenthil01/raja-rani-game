// Fill a Paper Bingo room with bot players for testing: node server/scripts/bingo-bots.js <ROOM_CODE> [count] [url]
// Bots sign in as bot_1, bot_2, …, join, take a random sheet, get ready, and on their turn call the number that
// helps their own sheet most.
import { io } from 'socket.io-client';
import { linesOn } from '../src/games/bingo/grid.js';

const [code, count = '3', url = 'http://localhost:4000'] = process.argv.slice(2);
if (!code) {
  console.error('usage: node server/scripts/bingo-bots.js <ROOM_CODE> [count] [url]');
  process.exit(1);
}
const FAST = Number(process.env.BOT_DELAY_MS) || 1800;

async function signIn(name) {
  const opts = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: name, password: 'botpass123' }) };
  let res = await fetch(`${url}/api/auth/login`, opts);
  if (res.status === 401) res = await fetch(`${url}/api/auth/register`, opts);
  const data = await res.json();
  if (!data.token) throw new Error(`${name}: ${data.error}`);
  return { token: data.token, id: data.user.id };
}

/** The free number on the lines that are closest to being done. */
function choose({ mine: { grid }, called, mode }) {
  const done = new Set(called);
  const free = grid.filter((n) => !done.has(n));
  const worth = (n) => linesOn(mode.size).filter((places) => places.some((i) => grid[i] === n)).reduce((sum, places) => sum + 4 ** places.filter((i) => done.has(grid[i])).length, Math.random());
  return free.map((n) => [worth(n), n]).sort((a, b) => b[0] - a[0])[0][1];
}

for (let i = 1; i <= Number(count); i++) {
  const name = `bot_${i}`;
  const { token, id } = await signIn(name);
  const s = io(url, { auth: { token }, transports: ['websocket'] });
  let played = null;
  s.on('connect', () => s.emit('bingo:join', { code }, (r) => console.log(name, r.ok ? `joined ${code}` : r.error)));
  s.on('bingo:state', (st) => {
    const m = st.match;
    const { mode } = st.config;
    if (st.status === 'lobby' && !st.sheet) s.emit('bingo:sheet', { mode, way: 'random' }, () => {});
    else if (st.status === 'lobby' && st.players.some((p) => p.userId === id && !p.ready)) setTimeout(() => s.emit('bingo:ready', { ready: true, mode }, () => {}), FAST * i / 2);
    if (st.status !== 'playing' || m?.phase !== 'choose' || m.callerId !== id || played === m.turn) return;
    played = m.turn;
    setTimeout(() => s.emit('bingo:call', { number: choose(m), turn: m.turn }, () => {}), FAST + Math.random() * 1400);
  });
}
console.log('bots running — Ctrl+C to stop');
