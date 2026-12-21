import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { openDatabase } from './db.js';
import { createAuth, HttpError, publicUser } from './auth.js';
import { RoomManager } from './rooms.js';
import { GameError } from './game/engine.js';
import { defaultConfig, sanitizeConfig, WRONG_GUESS_RULES, ICONS, COLORS, LIMITS } from './game/config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function createApp({ dataDir, databaseUrl, timing, clientDir = path.resolve(here, '../../client/dist') } = {}) {
  const store = await openDatabase({ url: databaseUrl, dataDir });
  const auth = await createAuth(store);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  const server = http.createServer(app);
  const io = new Server(server, { cors: process.env.CORS_ORIGIN ? { origin: process.env.CORS_ORIGIN.split(',') } : undefined });

  const rooms = new RoomManager({
    store,
    timing,
    emitToUser: (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload),
  });
  const restored = await rooms.restore();

  // ---------- REST API
  const api = express.Router();
  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
      if (e instanceof GameError) return res.status(400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    });

  api.get('/health', (req, res) => res.json({ ok: true, db: store.kind, rooms: rooms.rooms.size }));

  api.post('/auth/register', wrap(async (req, res) => {
    if (auth.limited(`reg:${req.ip}`)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.status(201).json(await auth.register(req.body?.username, req.body?.password));
  }));
  api.post('/auth/login', wrap(async (req, res) => {
    if (auth.limited(`login:${req.ip}`)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.json(await auth.login(req.body?.username, req.body?.password));
  }));

  api.get('/meta', (req, res) => res.json({ defaultConfig: defaultConfig(), rules: WRONG_GUESS_RULES, icons: ICONS, colors: COLORS, limits: LIMITS }));

  api.use(auth.middleware);

  api.get('/me', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    if (!user) throw new HttpError(401, 'Please sign in again.');
    res.json({ user: publicUser(user), savedConfig: user.saved_config ?? null, activeRoom: rooms.roomOf(user.id)?.code ?? null });
  }));
  api.put('/me', wrap(async (req, res) => {
    const result = await auth.rename(req.user.id, req.body?.username);
    await rooms.renameUser(req.user.id, result.user.username);
    // Reconnecting sockets pick up the new name from the fresh token.
    res.json(result);
  }));
  api.put('/me/config', wrap(async (req, res) => {
    const { config, errors } = sanitizeConfig(req.body?.config);
    if (errors.length) throw new HttpError(400, errors[0]);
    await store.saveUserConfig(req.user.id, config);
    res.json({ config });
  }));
  api.delete('/me/config', wrap(async (req, res) => {
    await store.saveUserConfig(req.user.id, null);
    res.json({ config: defaultConfig() });
  }));

  api.get('/rooms/:code', wrap(async (req, res) => {
    const info = rooms.lookup(req.params.code, req.user.id);
    if (!info) throw new HttpError(404, 'No room with that ID. Check the code and try again.');
    res.json(info);
  }));

  api.get('/rooms/:code/players', wrap(async (req, res) => {
    const ids = rooms.memberIds(req.params.code, req.user.id);
    if (!ids) throw new HttpError(404, 'Room not found.');
    const players = [];
    for (const id of ids) {
      const user = await store.getUser(id);
      if (!user) continue;
      const s = await store.profile(id);
      players.push({ userId: id, username: user.username, games: s.games, finished: s.finished, wins: s.wins, winRate: s.win_rate, earned: s.earned });
    }
    res.json({ players });
  }));

  api.get('/history', wrap(async (req, res) => res.json({ games: await store.listGames(req.user.id) })));
  api.get('/history/:id', wrap(async (req, res) => {
    const game = await store.getGame(Number(req.params.id) || 0, req.user.id);
    if (!game) throw new HttpError(404, 'Game not found.');
    res.json({ game });
  }));
  api.get('/profile', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    res.json({ user: publicUser(user), stats: await store.profile(req.user.id) });
  }));

  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // ---------- static client (production build)
  if (fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { maxAge: '1h', index: false }));
    app.get(/^(?!\/socket\.io).*/, (req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  }

  // ---------- realtime
  io.use((socket, next) => {
    const user = auth.verify(socket.handshake.auth?.token);
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    rooms.connect(user.id);

    const handle = (event, fn) =>
      socket.on(event, async (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          reply({ ok: true, ...((await fn(payload ?? {})) ?? {}) });
        } catch (e) {
          if (!(e instanceof GameError)) console.error(`${event} failed`, e);
          reply({ ok: false, error: e instanceof GameError ? e.message : 'Something went wrong. Please try again.' });
        }
      });

    handle('room:create', async ({ config }) => ({ code: await rooms.createRoom(user, config) }));
    handle('room:join', async ({ code }) => ({ code: await rooms.join(user, code) }));
    handle('room:leave', () => rooms.leave(user));
    handle('room:config', async ({ config }) => ({ config: await rooms.updateConfig(user, config) }));
    handle('room:kick', ({ userId }) => rooms.kick(user, userId));
    handle('game:start', () => rooms.start(user));
    handle('game:guess', ({ accusedId }) => rooms.guess(user, accusedId));
    handle('game:next', () => rooms.nextRound(user));
    handle('game:end', () => rooms.endGame(user));
    handle('game:again', () => rooms.playAgain(user));

    socket.on('disconnect', () => rooms.disconnect(user.id));
  });

  const sweeper = setInterval(() => rooms.sweep().catch(console.error), 10 * 60_000);
  sweeper.unref();

  return {
    app,
    server,
    io,
    store,
    rooms,
    restored,
    async close() {
      clearInterval(sweeper);
      io.close();
      await new Promise((r) => server.close(() => r()));
      await store.close();
    },
  };
}
