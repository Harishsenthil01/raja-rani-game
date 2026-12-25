// Fill a WWE Cards room with bot players for testing: node server/scripts/wwe-bots.js <ROOM_CODE> [count] [url]
// or one of Cricket Cards, which is played at the same table:                    … <ROOM_CODE> 3 http://localhost:4000 cricket
// Bots sign in as bot_1, bot_2, …, join, get ready, and call one of their card's better stats on their turn.
import { io } from 'socket.io-client';

const [code, count = '3', url = 'http://localhost:4000', game = 'wwe'] = process.argv.slice(2);
if (!code) {
  console.error('usage: node server/scripts/wwe-bots.js <ROOM_CODE> [count] [url] [wwe|cricket]');
  process.exit(1);
}
const FAST = Number(process.env.BOT_DELAY_MS) || 2600;

async function signIn(name) {
  const opts = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: name, password: 'botpass123' }) };
  let res = await fetch(`${url}/api/auth/login`, opts);
  if (res.status === 401) res = await fetch(`${url}/api/auth/register`, opts);
  const data = await res.json();
  if (!data.token) throw new Error(`${name}: ${data.error}`);
  return { token: data.token, id: data.user.id };
}

// Roughly what counts as a strong value, so bots don't call their worst stat.
const TYPICAL = { rank: 90, fights: 1350, chest: 50, biceps: 18.5, height: 74.5, weight: 260, matches: 180, runs: 4000, top: 120, average: 33, strike: 135, hundreds: 6, fifties: 24, wickets: 90, bowling: 30, economy: 6, best: 4000, catches: 70, sixes: 90 };
const strength = (attr, v) => (attr.better === 'low' ? (TYPICAL[attr.key] ?? 10) / Math.max(v, 1) : v / (TYPICAL[attr.key] ?? 50));

for (let i = 1; i <= Number(count); i++) {
  const name = `bot_${i}`;
  const { token, id } = await signIn(name);
  const s = io(url, { auth: { token }, transports: ['websocket'] });
  let played = null;
  s.on('connect', () => s.emit(`${game}:join`, { code }, (r) => {
    console.log(name, r.ok ? `joined ${code}` : r.error);
    if (r.ok) s.emit(`${game}:ready`, { ready: true }, () => {});
  }));
  s.on(`${game}:state`, (st) => {
    const m = st.match;
    if (st.status === 'lobby' && st.players.some((p) => p.userId === id && !p.ready)) s.emit(`${game}:ready`, { ready: true }, () => {});
    if (st.status !== 'playing' || m?.phase !== 'choose' || m.callerId !== id || played === m.turn) return;
    played = m.turn;
    const card = m.cards[id];
    const options = m.attributes.filter((a) => m.callable.includes(a.key)).sort((a, b) => strength(b, card.stats[b.key]) - strength(a, card.stats[a.key]));
    const pick = Math.random() < 0.75 ? options[0] : options[Math.floor(Math.random() * options.length)];
    setTimeout(() => s.emit(`${game}:pick`, { stat: pick.key, turn: m.turn }, () => {}), FAST + Math.random() * 1500);
  });
}
console.log('bots running — Ctrl+C to stop');
