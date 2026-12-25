import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

/**
 * Google sign-in. The phone shows Google's own window; what comes back is a token that Google has signed. It is
 * checked here, never on the phone: Google's signature, that it was made for this app, that it is fresh, that it
 * answers a question this server has asked (the nonce), and that Google has verified the email in it.
 * No Google password ever comes near this app.
 *
 * It is switched on with GOOGLE_CLIENT_ID, the id of the "Web application" client in the Google Cloud console
 * (several ids: with commas between them). The phone app gets the id from here, so it doesn't have to be built again.
 */
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const FRESH = 10 * 60_000; // how long somebody can take in Google's window

/** Google's public keys, fetched when needed and kept for as long as Google says. */
function googleKeys() {
  let kept = { until: 0, keys: [] };
  return async (kid) => {
    if (Date.now() > kept.until || !kept.keys.some((k) => k.kid === kid)) {
      const res = await fetch(KEYS, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Google's keys: ${res.status}`);
      const seconds = Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]) || 3600;
      kept = { until: Date.now() + seconds * 1000, keys: (await res.json()).keys };
    }
    return kept.keys.find((k) => k.kid === kid) ?? null;
  };
}

/** `clientIds` and `keyFor(kid)` are given by the tests. */
export function createGoogle({ secret, clientIds = (process.env.GOOGLE_CLIENT_ID ?? '').split(',').map((x) => x.trim()).filter(Boolean), keyFor = googleKeys() }) {
  const seal = (text) => crypto.createHmac('sha256', secret).update(`google:${text}`).digest('base64url');
  const used = new Map(); // nonces that have done their work → when they can be forgotten

  return {
    on: clientIds.length > 0,

    /** What the phone needs to open Google's window. The nonce is sealed, so it still counts after the server has restarted. */
    start() {
      const text = `${Date.now() + FRESH}.${crypto.randomBytes(16).toString('base64url')}`;
      return { clientId: clientIds[0], nonce: `${text}.${seal(text)}` };
    },

    /** Who it is: { sub, email, name, photo, done } or null. Call done() once the token has been used. */
    async verify(idToken) {
      try {
        const { kid } = jwt.decode(idToken, { complete: true }).header;
        const key = await keyFor(kid);
        if (!key) return null;
        const p = jwt.verify(idToken, crypto.createPublicKey({ key, format: 'jwk' }), { algorithms: ['RS256'], audience: clientIds, issuer: ISSUERS });
        const nonce = String(p.nonce ?? '');
        const [until, random, sealed] = nonce.split('.');
        const right = Buffer.from(seal(`${until}.${random}`));
        const given = Buffer.from(sealed ?? '');
        if (right.length !== given.length || !crypto.timingSafeEqual(right, given) || Number(until) < Date.now() || used.has(nonce)) return null;
        if (!p.sub || !p.email || p.email_verified !== true) return null;
        return {
          sub: String(p.sub),
          email: String(p.email).toLowerCase(),
          name: String(p.name ?? p.given_name ?? '').slice(0, 80) || null,
          photo: /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(p.picture ?? '') ? p.picture.slice(0, 400) : null,
          done() {
            for (const [n, t] of used) if (t < Date.now()) used.delete(n);
            used.set(nonce, Number(until));
          },
        };
      } catch (e) {
        if (!(e instanceof jwt.JsonWebTokenError) && !(e instanceof TypeError)) console.error('Google sign-in check failed:', e.message);
        return null;
      }
    },
  };
}
