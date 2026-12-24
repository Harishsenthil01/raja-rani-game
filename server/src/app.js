import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { openDatabase } from './db.js';
import { createAuth, HttpError, publicUser } from './auth.js';
import { RoomManager } from './rooms.js';
import { Voice } from './voice.js';
import { GameError } from './game/engine.js';
import { defaultConfig, sanitizeConfig, WRONG_GUESS_RULES, ICONS, COLORS, LIMITS } from './game/config.js';
import { createGames, rajaRaniSummary } from './games/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function createApp({ dataDir, databaseUrl, timing, clientDir = path.resolve(here, '../../client/dist') } = {}) {
  const store = await openDatabase({ url: databaseUrl, dataDir });
  const auth = await createAuth(store);

  // Auth is a bearer token (never a cookie), so letting other origins call in is safe; the mobile app and its web preview need it.
  const allowOrigin = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*';
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowOrigin === '*' || allowOrigin.includes(origin))) {
      res.set('Access-Control-Allow-Origin', allowOrigin === '*' ? '*' : origin);
      res.set('Access-Control-Allow-Headers', 'authorization, content-type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.set('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: allowOrigin } });

  const emitToUser = (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload);
  const rooms = new RoomManager({ store, timing, emitToUser });
  // Close the raw connection (not a polite disconnect): the app then reconnects, is refused, and shows sign-in.
  // A short wait lets the reply that explains why reach the phone first.
  const onAccountGone = (userId) => {
    setTimeout(() => {
      for (const id of [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])]) io.sockets.sockets.get(id)?.conn.close();
    }, 300).unref();
  };
  rooms.onAccountGone = onAccountGone;
  const restored = await rooms.restore();
  // The other games on Retro Game, each in its own folder (see games/index.js).
  const games = await createGames({ store, emitToUser, timing, onAccountGone });
  const voice = new Voice({ rooms, emitToUser });
  // Every game gets the same voice chat, kept to its own room.
  for (const g of games) {
    g.voice = new Voice({ rooms: g.rooms, emitToUser, channel: `${g.id}:` });
    g.rooms.onSeat = (userId) => g.voice.drop(userId);
    await g.rooms.restore();
  }
  // Voice connects phones directly. STUN finds a route on most networks; set TURN_URL (+ username/credential)
  // to relay audio for players behind strict mobile or office networks.
  const iceServers = [{ urls: (process.env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302').split(',') }];
  if (process.env.TURN_URL) iceServers.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });

  // ---------- REST API
  const api = express.Router();
  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
      if (e instanceof GameError) return res.status(400).json({ error: e.message });
      if (e.expose) return res.status(e.status ?? 400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    });

  api.get('/health', (req, res) => res.json({ ok: true, app: 'raja-rani', db: store.kind, rooms: rooms.rooms.size }));

  api.post('/auth/register', wrap(async (req, res) => {
    if (auth.limited(`reg:${req.ip}`)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.status(201).json(await auth.register(req.body?.username, req.body?.password));
  }));
  api.post('/auth/login', wrap(async (req, res) => {
    if (auth.limited(`login:${req.ip}`)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.json(await auth.login(req.body?.username, req.body?.password));
  }));

  api.get('/meta', (req, res) => res.json({
    defaultConfig: defaultConfig(), rules: WRONG_GUESS_RULES, icons: ICONS, colors: COLORS, limits: LIMITS, iceServers,
    games: Object.fromEntries(games.map((g) => [g.id, { name: g.name, ...g.meta }])),
  }));
  const routerFor = (g, add) => { const r = express.Router(); add.call(g, r, wrap); api.use(`/${g.id}`, r); };
  for (const g of games) routerFor(g, g.publicRoutes);

  api.use(auth.middleware);
  for (const g of games) routerFor(g, g.routes);

  // One code box for every game: say which game a room code belongs to.
  api.get('/lobby/:code', wrap(async (req, res) => {
    const own = rooms.lookup(req.params.code, req.user.id);
    const info = own ? { game: 'raja-rani', ...own } : games.map((g) => g.rooms.lookup(req.params.code, req.user.id)).find(Boolean);
    if (!info) throw new HttpError(404, 'No room with that code. Check it and try again.');
    res.json(info);
  }));
  // Results in every game, for the Retro Game profile.
  api.get('/stats', wrap(async (req, res) => {
    const stats = { 'raja-rani': await rajaRaniSummary(store, req.user.id) };
    for (const g of games) stats[g.id] = await g.summary(req.user.id);
    res.json({ games: stats });
  }));

  api.get('/me', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    if (!user) throw new HttpError(401, 'Please sign in again.');
    res.json({ user: publicUser(user), savedConfig: user.saved_config ?? null, activeRoom: rooms.roomOf(user.id)?.code ?? null,
      rooms: Object.fromEntries([['raja-rani', rooms.roomOf(user.id)?.code ?? null], ...games.map((g) => [g.id, g.rooms.roomOf(user.id)?.code ?? null])]) });
  }));
  api.put('/me', wrap(async (req, res) => {
    const result = await auth.rename(req.user.id, req.body?.username);
    await rooms.renameUser(req.user.id, result.user.username);
    for (const g of games) await g.rooms.renameUser(req.user.id, result.user.username);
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
  // A body that is too big or isn't valid never reaches a route: answer in the same shape.
  app.use('/api', (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 413 ? 'That is too large to send.' : status === 500 ? 'Something went wrong. Please try again.' : 'That request could not be read.' });
  });

  // ---------- static client (production build)
  if (fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { maxAge: '1h', index: false }));
    app.get(/^(?!\/socket\.io).*/, (req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  }

  // ---------- realtime
  io.use(async (socket, next) => {
    let user;
    try {
      user = await auth.authenticate(socket.handshake.auth?.token);
    } catch (e) {
      console.error('sign-in check failed', e);
      return next(new Error('busy')); // the app keeps its sign-in and tries again
    }
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    rooms.connect(user.id);
    for (const g of games) g.rooms.connect(user.id);

    const handle = (event, fn) =>
      socket.on(event, async (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          reply({ ok: true, ...((await fn(payload ?? {})) ?? {}) });
        } catch (e) {
          const known = e instanceof GameError || e.expose;
          if (!known) console.error(`${event} failed`, e);
          reply({ ok: false, error: known ? e.message : 'Something went wrong. Please try again.' });
        }
      });

    handle('room:create', async ({ config }) => { voice.drop(user.id); const code = await rooms.createRoom(user, config); voice.drop(user.id); return { code }; });
    handle('room:join', async ({ code }) => { voice.drop(user.id); const joined = await rooms.join(user, code); voice.drop(user.id); return { code: joined }; });
    handle('room:leave', async () => { voice.drop(user.id); await rooms.leave(user); });
    handle('room:config', async ({ config }) => ({ config: await rooms.updateConfig(user, config) }));
    handle('room:kick', async ({ userId }) => { await rooms.kick(user, userId); voice.drop(Number(userId)); });
    handle('game:start', () => rooms.start(user));
    handle('game:guess', ({ accusedId, turn }) => rooms.guess(user, accusedId, turn));
    handle('game:next', () => rooms.nextRound(user));
    handle('game:end', () => rooms.endGame(user));
    handle('game:again', () => rooms.playAgain(user));

    handle('voice:signal', (payload) => voice.signal(user.id, payload));
    handle('voice:status', (payload) => voice.status(user.id, payload));
    voice.sync(user.id);

    for (const g of games) {
      for (const [event, fn] of Object.entries(g.events(user))) handle(event, fn);
      handle(`${g.id}:voice:signal`, (payload) => g.voice.signal(user.id, payload));
      handle(`${g.id}:voice:status`, (payload) => g.voice.status(user.id, payload));
      g.voice.sync(user.id);
    }

    socket.on('disconnect', () => {
      rooms.disconnect(user.id);
      for (const g of games) g.rooms.disconnect(user.id);
      if (rooms.isOnline(user.id)) return;
      voice.drop(user.id);
      for (const g of games) g.voice.drop(user.id);
    });
  });

  const sweeper = setInterval(() => {
    rooms.sweep().catch(console.error);
    for (const g of games) g.sweep().catch(console.error);
  }, 10 * 60_000);
  sweeper.unref();

  return {
    app,
    server,
    io,
    store,
    rooms,
    games: Object.fromEntries(games.map((g) => [g.id, g])),
    restored,
    async close() {
      clearInterval(sweeper);
      io.close();
      await new Promise((r) => server.close(() => r()));
      for (const g of games) await g.rooms.settled();
      await store.close();
    },
  };
}
