// Fill a room with bot players for testing: node server/scripts/bots.js <ROOM_ID> [count] [url]
// Bots register (or sign in) as bot_1, bot_2, …, join the room, and play when it's their turn.
import { io } from 'socket.io-client';

const [code, count = '4', url = 'http://localhost:4000'] = process.argv.slice(2);
if (!code) {
  console.error('usage: node server/scripts/bots.js <ROOM_ID> [count] [url]');
  process.exit(1);
}

async function token(name) {
  const body = JSON.stringify({ username: name, password: 'botpass123' });
  const opts = { method: 'POST', headers: { 'content-type': 'application/json' }, body };
  let res = await fetch(`${url}/api/auth/login`, opts);
  if (res.status === 401) res = await fetch(`${url}/api/auth/register`, opts);
  const data = await res.json();
  if (!data.token) throw new Error(`${name}: ${data.error}`);
  return { token: data.token, id: data.user.id };
}

for (let i = 1; i <= Number(count); i++) {
  const name = `bot_${i}`;
  const { token: t, id } = await token(name);
  const s = io(url, { auth: { token: t }, transports: ['websocket'] });
  let pending = null;
  s.on('connect', () => s.emit('room:join', { code }, (r) => console.log(name, r.ok ? `joined ${code}` : r.error)));
  s.on('room:state', (st) => {
    const r = st.round;
    if (st.status === 'playing' && r?.phase === 'seeking' && r.seekerId === id && r.candidates.length > 1 && !pending) {
      pending = setTimeout(() => {
        const pick = r.candidates[Math.floor(Math.random() * r.candidates.length)];
        s.emit('game:guess', { accusedId: pick }, () => { pending = null; });
      }, 3200 + Math.random() * 2000);
    }
  });
}
console.log('bots running — Ctrl+C to stop');
