import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { openDatabase } from './db.js';
import { createAuth, HttpError, ownUser, publicUser } from './auth.js';
import { RoomManager } from './rooms.js';
import { Voice } from './voice.js';
import { createIce } from './ice.js';
import { voiceRelay } from './voiceRelay.js';
import { GameError } from './game/engine.js';
import { defaultConfig, sanitizeConfig, WRONG_GUESS_RULES, ICONS, COLORS, LIMITS } from './game/config.js';
import { createGames, rajaRaniSummary } from './games/index.js';
import { pages } from './platform/pages.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** `google` and `mail`: stand-ins for the services outside, for the tests (see google.js and mail.js). */
export async function createApp({ dataDir, databaseUrl, timing, google, firebase, clientDir = path.resolve(here, '../../client/dist') } = {}) {
  const store = await openDatabase({ url: databaseUrl, dataDir });
  const auth = await createAuth(store, { google, firebase });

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
  // Phones change between Wi-Fi and mobile data without a word, so a dead connection should be noticed soon.
  const io = new Server(server, { cors: { origin: allowOrigin }, pingInterval: 12_000, pingTimeout: 12_000 });

  const emitToUser = (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload);
  const rooms = new RoomManager({ store, timing, emitToUser });
  // Close the raw connection (not a polite disconnect): the app then reconnects, is refused, and shows sign-in.
  // A short wait lets the reply that explains why reach the phone first.
  const closeSockets = (userId, which = () => true) => {
    for (const id of [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])]) {
      const socket = io.sockets.sockets.get(id);
      if (socket && which(socket)) socket.conn.close();
    }
  };
  const onAccountGone = (userId) => { setTimeout(() => closeSockets(userId), 300).unref(); };
  // A new password: every phone that signed in before it has to sign in again. The phone that changed it has a new token by then.
  const onNewPassword = ({ user, token }) => {
    const now = auth.sessionOf(token);
    setTimeout(() => closeSockets(user.id, (socket) => auth.sessionOf(socket.handshake.auth?.token) < now), 3000).unref();
  };
  rooms.onAccountGone = onAccountGone;
  await rooms.totals.takeOver();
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
  // Voices go straight from phone to phone where they can. Where they can't, the app sends them over this server
  // (voiceRelay.js), or over a TURN server if there is one (ice.js).
  const ice = createIce();
  /** Every phone says which game is in front of its player: its id, or null in the background or on another page. */
  const whereIs = (userId) => {
    const all = [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id)?.data.at);
    // An older app doesn't say it. It counts as being there, as long as it is connected.
    for (const [id, manager] of [['raja-rani', rooms], ...games.map((g) => [g.id, g.rooms])]) manager.setAway(userId, all.length > 0 && !all.some((at) => at === undefined || at === id));
  };
  const relay = voiceRelay({
    server,
    authenticate: auth.authenticate,
    mates: (a, b) => [rooms, ...games.map((g) => g.rooms)].some((r) => r.roomOf(a)?.players.some((p) => p.userId === b && !p.left)),
  });

  // ---------- REST API
  const api = express.Router();
  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => {
      if (e instanceof HttpError) return res.status(e.status).json({ ...e.more, error: e.message });
      if (e instanceof GameError) return res.status(400).json({ error: e.message });
      if (e.expose) return res.status(e.status ?? 400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    });

  api.get('/health', (req, res) => res.json({ ok: true, app: 'raja-rani', db: store.kind, rooms: rooms.rooms.size }));

  /** Signing in: `most` tries in ten minutes from one address. */
  const signIn = (path, most, run, status = 200) => api.post(`/auth/${path}`, wrap(async (req, res) => {
    if (auth.limited(`${path}:${req.ip}`, most)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.status(status).json(await run(req.body ?? {}));
  }));
  signIn('register', 30, (b) => auth.register(b.username, b.password, b), 201);
  signIn('login', 30, (b) => auth.login(b.username, b.password));
  signIn('google/start', 60, () => auth.startGoogle());
  signIn('google', 30, (b) => auth.withGoogle(b.idToken, b));
  signIn('forgot', 10, (b) => auth.forgot(b.email, b.language));
  // The page behind a link from an email (platform/pages.js) asks what the link is for, and then uses it.
  signIn('link', 60, (b) => auth.link(b.code));
  signIn('link/use', 30, async (b) => {
    const { result, ...answer } = await auth.useLink(b);
    if (result) onNewPassword(result);
    return answer; // nobody is signed in by it: that happens in the app
  });

  api.get('/meta', (req, res) => res.json({
    contact: process.env.CONTACT_EMAIL || null, defaultConfig: defaultConfig(), rules: WRONG_GUESS_RULES, icons: ICONS, colors: COLORS, limits: LIMITS, iceServers: ice.open, signIn: auth.can,
    games: Object.fromEntries(games.map((g) => [g.id, { name: g.name, ...g.meta }])),
  }));
  // What went wrong on a phone (mobile/src/lib/crashes.js). It says nothing about who was holding it.
  api.post('/crash', wrap(async (req, res) => {
    if (auth.limited(`crash:${req.ip}`, 20)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    const text = (key, most) => String(req.body?.[key] ?? '').slice(0, most);
    const report = { app: text('app', 20), system: text('system', 40), screen: text('screen', 60), message: text('message', 300), stack: text('stack', 3000) };
    if (report.message) {
      await store.saveCrash(report);
      console.error(`crash on a phone: ${report.message.replace(/\s+/g, ' ')} (${report.app}, ${report.system}, ${report.screen})`);
    }
    res.json({ ok: true });
  }));
  const routerFor = (g, add) => { const r = express.Router(); add.call(g, r, wrap); api.use(`/${g.id}`, r); };
  for (const g of games) routerFor(g, g.publicRoutes);

  api.use(auth.middleware);
  for (const g of games) routerFor(g, g.routes);

  // How this player's voice finds its way, with a password of their own for the servers that need one.
  api.get('/voice/ways', wrap(async (req, res) => res.json({ iceServers: await ice.servers(req.user.id) })));

  // One code box for every game: say which game a room code belongs to.
  api.get('/lobby/:code', wrap(async (req, res) => {
    const own = rooms.lookup(req.params.code, req.user.id);
    const info = own ? { game: 'raja-rani', ...own } : games.map((g) => g.rooms.lookup(req.params.code, req.user.id)).find(Boolean);
    if (!info) throw new HttpError(404, 'No room with that code. Check it and try again.');
    res.json(info);
  }));
  // Results in every game, for the Retro Game profile.
  api.get('/stats', wrap(async (req, res) => {
    const stats = { 'raja-rani': await rajaRaniSummary(rooms.totals, req.user.id) };
    for (const g of games) stats[g.id] = await g.summary(req.user.id);
    res.json({ games: stats });
  }));

  api.get('/me', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    if (!user) throw new HttpError(401, 'Please sign in again.');
    res.json({ user: ownUser(user), preferences: user.preferences ?? {}, savedConfig: user.saved_config ?? null, activeRoom: rooms.roomOf(user.id)?.code ?? null,
      rooms: Object.fromEntries([['raja-rani', rooms.roomOf(user.id)?.code ?? null], ...games.map((g) => [g.id, g.rooms.roomOf(user.id)?.code ?? null])]) });
  }));
  api.put('/me', wrap(async (req, res) => {
    const result = await auth.rename(req.user.id, req.body?.username);
    await rooms.renameUser(req.user.id, result.user.username);
    for (const g of games) await g.rooms.renameUser(req.user.id, result.user.username);
    // Reconnecting sockets pick up the new name from the fresh token.
    res.json(result);
  }));
  // The rest of an account: every phone that is signed in may change it, some of it only with the password or a code.
  const mine = (method, path, run) => api[method](`/me/${path}`, wrap(async (req, res) => {
    if (path !== 'preferences' && auth.limited(`me:${req.user.id}`, 40)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.json(await run(req.user.id, req.body ?? {}));
  }));
  mine('put', 'preferences', (id, b) => auth.setPreferences(id, b));
  mine('put', 'password', async (id, b) => {
    const result = await auth.changePassword(id, b.current, b.password);
    onNewPassword(result);
    return result;
  });
  // For good. First out of every room, so that no table waits for them.
  mine('post', 'delete', async (id, b) => {
    const user = await auth.deleteAccount(id, b);
    for (const line of [voice, ...games.map((g) => g.voice)]) line.drop(id);
    for (const r of [rooms, ...games.map((g) => g.rooms)]) await r.leave(user);
    for (const g of games) await g.forget?.(id);
    await store.closeUser(id);
    auth.forgetEmail(user.email).catch((e) => console.error('Firebase still has a deleted address:', e.message));
    onAccountGone(id);
    return { ok: true };
  });
  mine('post', 'email', (id, b) => auth.setEmail(id, b.email, b.language));
  mine('post', 'google', (id, b) => auth.connectGoogle(id, b.idToken));
  mine('delete', 'google', (id) => auth.disconnectGoogle(id));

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
      const s = await rooms.totals.profile(id);
      players.push({ userId: id, username: user.username, games: s.games, finished: s.finished, wins: s.wins, winRate: s.win_rate, earned: s.earned });
    }
    res.json({ players });
  }));

  api.get('/history', (req, res) => res.json({ games: [] })); // only app 2.0.0 asks; games aren't kept any more
  api.get('/profile', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    res.json({ user: publicUser(user), stats: await rooms.totals.profile(req.user.id) });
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

  // The pages the app stores ask for: what is kept, and how to delete an account without the app.
  app.use(pages());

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

    handle('presence', ({ at = null }) => {
      socket.data.at = typeof at === 'string' ? at : null;
      whereIs(user.id);
    });

    handle('voice:signal', (payload) => voice.signal(user.id, payload));
    handle('voice:status', (payload) => voice.status(user.id, payload));
    voice.back(user.id);
    voice.sync(user.id);

    for (const g of games) {
      for (const [event, fn] of Object.entries(g.events(user))) handle(event, fn);
      handle(`${g.id}:voice:signal`, (payload) => g.voice.signal(user.id, payload));
      handle(`${g.id}:voice:status`, (payload) => g.voice.status(user.id, payload));
      g.voice.back(user.id);
      g.voice.sync(user.id);
    }

    socket.on('disconnect', () => {
      rooms.disconnect(user.id);
      for (const g of games) g.rooms.disconnect(user.id);
      whereIs(user.id);
      if (rooms.isOnline(user.id)) return;
      for (const line of [voice, ...games.map((g) => g.voice)]) line.away(user.id);
    });
  });

  const sweeper = setInterval(() => {
    rooms.sweep().catch(console.error);
    for (const g of games) g.sweep().catch(console.error);
  }, 10 * 60_000);
  sweeper.unref();

  return {
    auth,
    app,
    server,
    io,
    store,
    rooms,
    games: Object.fromEntries(games.map((g) => [g.id, g])),
    restored,
    voice,
    relay,
    async close() {
      clearInterval(sweeper);
      relay.close();
      io.close();
      await new Promise((r) => server.close(() => r()));
      for (const g of games) await g.rooms.settled();
      await store.close();
    },
  };
}
