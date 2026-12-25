// How two phones find a way to each other for voice chat (WebRTC calls this ICE).
//
//   STUN   tells a phone how it is reached from outside. It is free, and always there.
//   TURN   passes voices on for phones that no direct way leads to. Android and iPhone don't need it: the app has its
//          own way over the game server (voiceRelay.js). Browsers do, and it helps where even that is slow. Any of:
//            CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_API_TOKEN    Cloudflare Realtime TURN
//            TURN_URL + TURN_SECRET                                a server of your own (coturn, use-auth-secret)
//            TURN_URL + TURN_USERNAME + TURN_CREDENTIAL            any other
//
// Passwords for TURN are made for one player and a day, and only given to people who are signed in.
import crypto from 'node:crypto';

const DAY = 86_400;
const list = (text) => text.split(',').map((x) => x.trim()).filter(Boolean);

export function createIce(env = process.env, { fetch: ask = fetch, now = Date.now } = {}) {
  const stun = { urls: list(env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun.cloudflare.com:3478') };
  const own = env.TURN_URL ? list(env.TURN_URL) : null;
  let cloud = null; // { servers, until }
  let asking = null;

  /** Cloudflare's servers with a password that lasts a day; asked for again after half of it. */
  async function cloudflare() {
    if (cloud && now() < cloud.until) return cloud.servers;
    asking ??= (async () => {
      const res = await ask(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.CLOUDFLARE_TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.CLOUDFLARE_TURN_API_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: DAY }),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`Cloudflare answered ${res.status}`);
      const { iceServers } = await res.json();
      cloud = { servers: [iceServers].flat().filter((s) => s?.username), until: now() + DAY * 500 };
      return cloud.servers;
    })().finally(() => { asking = null; });
    return asking;
  }

  return {
    /** What anybody may know, also before signing in (app 2.0.0 reads it there). */
    open: [stun, ...(own && !env.TURN_SECRET ? [{ urls: own, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL }] : [])],

    async servers(userId) {
      const all = [stun];
      if (own && env.TURN_SECRET) {
        const username = `${Math.floor(now() / 1000) + DAY}:${userId}`;
        all.push({ urls: own, username, credential: crypto.createHmac('sha1', env.TURN_SECRET).update(username).digest('base64') });
      } else if (own) all.push({ urls: own, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
      if (env.CLOUDFLARE_TURN_KEY_ID && env.CLOUDFLARE_TURN_API_TOKEN) {
        // Without it voices still have their other ways, so nobody waits for it or hears of it.
        try { all.push(...await cloudflare()); } catch (e) { console.error('No TURN servers from Cloudflare:', e.message); }
      }
      return all;
    },
  };
}
