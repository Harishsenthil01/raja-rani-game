import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export async function createAuth(store) {
  // Use JWT_SECRET when given; otherwise keep a generated one in the database so
  // sessions survive restarts without any setup.
  const secret = process.env.JWT_SECRET || (await store.setMetaIfMissing('jwt_secret', crypto.randomBytes(48).toString('hex')));

  const sign = (user) => jwt.sign({ sub: user.id, name: user.username }, secret, { expiresIn: '30d' });
  const verify = (token) => {
    try {
      const p = jwt.verify(token, secret);
      return { id: Number(p.sub), username: p.name, issuedAt: (p.iat ?? 0) * 1000 };
    } catch {
      return null;
    }
  };

  /**
   * The signed-in user, or null. A token outlives its account when the account is deleted, so look
   * the account up too (and refuse a token older than the account: the id belongs to someone new).
   */
  async function authenticate(token) {
    const claim = token ? verify(token) : null;
    if (!claim) return null;
    const user = await store.getUser(claim.id);
    if (!user || new Date(user.created_at).getTime() - claim.issuedAt > 5 * 60_000) return null;
    return { id: user.id, username: user.username };
  }

  // Tiny in-memory limiter for login/register attempts.
  const attempts = new Map();
  const limited = (key) => {
    const now = Date.now();
    const list = (attempts.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
    list.push(now);
    attempts.set(key, list);
    return list.length > 30;
  };

  async function register(username, password) {
    username = String(username ?? '').trim();
    password = String(password ?? '');
    if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Username must be 3–20 letters, numbers or underscores.');
    if (password.length < 6 || password.length > 100) throw new HttpError(400, 'Password must be at least 6 characters.');
    if (await store.findUserByName(username)) throw new HttpError(409, 'That username is taken.');
    const hash = await bcrypt.hash(password, 10);
    try {
      const user = await store.createUser(username, hash);
      return { token: sign(user), user: publicUser(user) };
    } catch (e) {
      if (String(e.message).includes('unique') || e.code === '23505') throw new HttpError(409, 'That username is taken.');
      throw e;
    }
  }

  async function rename(userId, username) {
    username = String(username ?? '').trim();
    if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Name must be 3–20 letters, numbers or underscores.');
    const taken = await store.findUserByName(username);
    if (taken && taken.id !== userId) throw new HttpError(409, 'That name is taken.');
    try {
      const user = await store.renameUser(userId, username);
      return { token: sign(user), user: publicUser(user) };
    } catch (e) {
      if (e.code === '23505' || String(e.message).includes('unique')) throw new HttpError(409, 'That name is taken.');
      throw e;
    }
  }

  async function login(username, password) {
    const user = await store.findUserByName(String(username ?? '').trim());
    const ok = user && (await bcrypt.compare(String(password ?? ''), user.password_hash));
    if (!ok) throw new HttpError(401, 'Wrong username or password.');
    return { token: sign(user), user: publicUser(user) };
  }

  const middleware = async (req, res, next) => {
    let user;
    try {
      user = await authenticate((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    } catch (e) {
      console.error('sign-in check failed', e);
      return res.status(503).json({ error: 'The game server is busy. Please try again.' });
    }
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    req.user = user;
    next();
  };

  return { register, login, rename, authenticate, middleware, limited };
}

export const publicUser = (u) => ({ id: u.id, username: u.username, createdAt: u.created_at });

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
