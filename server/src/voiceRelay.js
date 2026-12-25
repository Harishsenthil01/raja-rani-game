import { WebSocketServer } from 'ws';

/**
 * The way of a voice when two phones can't reach each other directly, as on many mobile networks: over this server.
 * The phone passes WebRTC's own packets on, so they stay encrypted from phone to phone, and nothing is stored or
 * even readable here. It uses the same address and port as the game, so it works wherever the game does.
 *
 * GET /voice (WebSocket, `Authorization: Bearer <token>`), then binary messages in both directions:
 *   4 bytes  the other player's id: whom it is for, or on arrival whom it is from
 *   1 byte   the line (the game they are talking in), which only the phones look at
 *   the rest the packet, at most 1500 bytes
 */
export const RELAY_PATH = '/voice';
const HEAD = 5;
const PER_SECOND = 1200; // one voice is 50 packets a second to each listener
const FULL = 48_000; // bytes still waiting for a phone: old sound is worth less than new, so it is left out

export function voiceRelay({ server, authenticate, mates }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1500 + HEAD, perMessageDeflate: false });
  const phones = new Map(); // userId → its open connections

  server.on('upgrade', async (req, socket, head) => {
    if (req.url?.split('?')[0] !== RELAY_PATH) return; // the game's own connection is Socket.IO's business
    socket.on('error', () => {});
    const user = await authenticate((req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')).catch(() => null);
    if (socket.destroyed) return;
    if (!user) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => join(user.id, ws));
  });

  function join(id, ws) {
    if (!phones.has(id)) phones.set(id, new Set());
    phones.get(id).add(ws);
    let second = 0;
    let count = 0;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});
    ws.on('close', () => {
      const mine = phones.get(id);
      mine?.delete(ws);
      if (!mine?.size) phones.delete(id);
    });
    ws.on('message', (data, binary) => {
      if (!binary || data.length <= HEAD) return;
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) [second, count] = [now, 0];
      if (++count > PER_SECOND) return;
      const to = data.readUInt32BE(0);
      const theirs = phones.get(to);
      if (!theirs || !mates(id, to)) return;
      data.writeUInt32BE(id, 0);
      for (const phone of theirs) if (phone.readyState === phone.OPEN && phone.bufferedAmount < FULL) phone.send(data);
    });
  }

  // Hosts and mobile networks drop connections that are quiet for long, and a phone can vanish without a word.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25_000);
  heartbeat.unref();

  return {
    phones,
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
