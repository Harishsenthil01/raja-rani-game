// Many phones at once. Each one is its own headless browser window with its own sign-in, touched the way a finger
// would, on a throwaway server with nothing in it. `audit()` finds text that is cut off, covered or off the screen.
//
// 1. Build the app as a website once, into a temporary folder. The address is only a name; it leads to the throwaway server.
//      cd mobile && EXPO_PUBLIC_SERVER_URL=http://localhost:4000 npx expo export --platform web --output-dir <folder>
// 2. In the project folder, look at the dashboard and every game's first screen:
//      WEB=<folder> node .claude/skills/retro-game/scripts/many-phones.mjs
// 3. For whole matches, import this file in a script of your own (in a temporary folder):
//      const srv = await testServer(4101), b = await browser(srv);
//      const [a, c] = [await b.phone('a'), await b.phone('c')];
//      await signUp(a, 'Asha_1'); await signUp(c, 'Bala_2');
//      await a.tap('Play Ace in Cards'); await a.tap('Create room'); …
//      const room = [...srv.app.games.ace.rooms.rooms.values()][0];   // what the server knows
//      await c.code(room.code); await c.tap('Join'); await a.tap('Start'); await a.size(914, 411);
//      await a.audit('my turn'); await a.shot('a.jpg'); … report(srv); await b.close(); process.exit();
//
// Give every run its own port and a time limit. Two runs at a time are enough for this Mac.
import { spawn } from 'node:child_process';
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.env.ROOT ?? '.');
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const problems = new Map();
/** Notes something that is wrong. The same thing is listed once, with how often it was seen and a few examples. */
export function problem(what, detail) {
  const p = problems.get(what) ?? { times: 0, examples: new Map() };
  p.times++;
  if (p.examples.size < 8) p.examples.set(JSON.stringify(detail?.text ?? detail), detail);
  problems.set(what, p);
}

/** A game server of our own. It keeps everything in memory. */
export async function testServer(port, timing) {
  delete process.env.DATABASE_URL; // never a real database
  if (!process.env.WEB) throw new Error('Set WEB to the folder with the web build (see the top of this file).');
  const { createApp } = await import(path.join(ROOT, 'server/src/app.js'));
  const errors = [];
  console.error = (...a) => errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 400));
  const app = await createApp({ timing, clientDir: path.resolve(process.env.WEB) });
  await new Promise((done) => app.server.listen(port, '127.0.0.1', done));
  return { app, port, errors };
}

function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = path.join(os.homedir(), '.cache/puppeteer/chrome-headless-shell');
  const all = !fs.existsSync(cache) ? [] : fs.readdirSync(cache).sort()
    .flatMap((v) => fs.readdirSync(path.join(cache, v)).map((d) => path.join(cache, v, d, 'chrome-headless-shell')))
    .filter((f) => fs.existsSync(f));
  if (!all.length) throw new Error('No headless Chrome here. Ask the user before downloading one (npx @puppeteer/browsers install chrome-headless-shell@stable), or set CHROME to one.');
  return all.at(-1);
}

/** Runs inside the page: what can be touched, what is written, and what is wrong with the screen as it is now. */
function helpers() {
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    if (!e.isConnected || r.width < 1 || r.height < 1) return false;
    for (let x = e; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05) return false;
      if (x.getAttribute('aria-hidden') === 'true') return false;
    }
    return true;
  };
  const label = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim();
  const off = (e) => e.getAttribute('aria-disabled') === 'true';
  const buttons = () => [...document.querySelectorAll('[role=button],[role=tab],[role=switch],[role=radio],a[href],button,[tabindex="0"]')].filter(visible);
  const labels = () => buttons().map((b) => label(b) + (off(b) ? ' [off]' : ''));
  const words = () => [...document.querySelectorAll('div,span,h1,h2,h3')].filter((d) => !d.childElementCount && d.textContent.trim() && visible(d));
  const text = () => words().map((d) => d.textContent).join('|');

  /** "/…/" is a pattern, anything else the start of a label. The last one wins, because pop-ups come last. */
  const find = (what) => {
    const re = /^\/.+\/$/.test(what) ? new RegExp(what.slice(1, -1), 'i') : null;
    const all = buttons().filter((b) => !off(b) && (re ? re.test(label(b)) : label(b).toLowerCase().startsWith(what.toLowerCase())));
    return all.filter((b) => label(b) === what).at(-1) ?? all.at(-1); // "Call 1" is not "Call 19"
  };

  /** Where a finger can touch it: the middle, or else the nearest spot that shows, like the strip of a card in a fan. */
  const at = (what, isText) => {
    const e = isText ? words().filter((d) => d.textContent.trim() === what).at(-1) : find(what);
    if (!e) return null;
    const hit = (x, y) => {
      if (x <= 0 || y <= 0 || x >= innerWidth || y >= innerHeight) return false;
      const top = document.elementFromPoint(x, y);
      return !!top && (e.contains(top) || top.contains(e));
    };
    const spot = () => {
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (hit(cx, cy)) return { x: cx, y: cy, wide: r.width };
      let best = null;
      for (let i = 1; i < 24; i++) {
        for (let j = 1; j < 8; j++) {
          const x = r.left + (r.width * i) / 24, y = r.top + (r.height * j) / 8, far = Math.hypot(x - cx, y - cy);
          if (hit(x, y) && (!best || far < best.far)) best = { x, y, far };
        }
      }
      if (!best) return null;
      let a = best.x, b = best.x;
      while (a > r.left && hit(a - 1, best.y)) a--;
      while (b < r.right && hit(b + 1, best.y)) b++;
      return { x: (a + b) / 2, y: best.y, wide: b - a };
    };
    let s = spot();
    const r = e.getBoundingClientRect();
    if (!s || r.top < 0 || r.bottom > innerHeight) {
      e.scrollIntoView({ block: 'center' });
      s = spot();
    }
    if (s) return { ...s, label: label(e) };
    const q = e.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    return { label: label(e), covered: top ? label(top).slice(0, 60) || top.tagName : 'nothing' };
  };

  const inputs = () => [...document.querySelectorAll('input,textarea')].filter(visible);
  const fields = () => inputs().map((x) => x.getAttribute('aria-label') || x.placeholder);
  const type = (field, value) => {
    const i = inputs().filter((x) => x.placeholder === field || x.getAttribute('aria-label') === field).at(-1);
    if (!i) return null;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), 'value').set.call(i, value);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    return i.value;
  };

  /** What is wrong with the screen as it is now: pairs of [what, text]. */
  const audit = () => {
    const out = [], boxes = [], W = innerWidth, H = innerHeight;
    const seen = (r) => r.bottom > 1 && r.top < H - 1 && r.right > 1 && r.left < W - 1;
    // The part that its surroundings let through, and whether it can be scrolled into view.
    const clip = (e) => {
      const r = e.getBoundingClientRect(), box = { l: r.left, t: r.top, r: r.right, b: r.bottom, scrolls: false };
      for (let x = e.parentElement; x; x = x.parentElement) {
        const s = getComputedStyle(x), how = s.overflowX + s.overflowY;
        if (!/hidden|auto|scroll/.test(how)) continue;
        const q = x.getBoundingClientRect();
        box.l = Math.max(box.l, q.left);
        box.t = Math.max(box.t, q.top);
        box.r = Math.min(box.r, q.right);
        box.b = Math.min(box.b, q.bottom);
        box.scrolls ||= /auto|scroll/.test(how);
      }
      return box;
    };
    const turned = (e) => {
      for (let x = e; x && x !== document.body; x = x.parentElement) {
        const m = getComputedStyle(x).transform;
        if (m && m !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(m)) return true;
      }
      return false;
    };
    const solid = (e) => {
      const s = getComputedStyle(e), m = s.backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1].split(',').map(Number) ?? [];
      return s.backgroundImage !== 'none' || (m.length > 0 && (m[3] ?? 1) > 0.8);
    };

    for (const e of words()) {
      const t = e.textContent.trim(), r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if (!seen(r)) continue;
      if (/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(t)) out.push(['odd text', t]);
      const range = document.createRange();
      range.selectNodeContents(e);
      const q = range.getBoundingClientRect(), c = clip(e);
      if (s.overflowX !== 'visible' && !turned(e) && (e.scrollWidth > e.clientWidth + 1 || (s.whiteSpace.startsWith('nowrap') || s.whiteSpace === 'pre') && q.width > r.width + 0.3)) out.push(['text is cut off', t]);
      const own = s.overflowX !== 'visible' ? r : q;
      if (!c.scrolls && (own.left < -1 || own.right > W + 1)) out.push(['text past the side', t]);
      if (!c.scrolls && (q.top < -1 || q.bottom > H + 1)) out.push(['text past the top or bottom', t]);
      if (!turned(e) && c.r > c.l && c.b > c.t) boxes.push({ e, t, l: Math.max(q.left, c.l), r: Math.min(q.right, c.r), a: Math.max(q.top, c.t) + 2, b: Math.min(q.bottom, c.b) - 2 });
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i], q = boxes[j], l = Math.max(p.l, q.l), a = Math.max(p.a, q.a);
        const w = Math.min(p.r, q.r) - l, h = Math.min(p.b, q.b) - a;
        if (w <= 3 || h <= 3) continue;
        const stack = document.elementsFromPoint(l + w / 2, a + h / 2), ip = stack.indexOf(p.e), iq = stack.indexOf(q.e);
        if (ip < 0 && iq < 0 && getComputedStyle(p.e).pointerEvents !== 'none') continue;
        const between = stack.slice(Math.min(Math.max(ip, 0), Math.max(iq, 0)), Math.max(ip, iq));
        if (between.some((e) => e !== p.e && e !== q.e && solid(e))) continue; // one of them is behind a panel
        out.push(['text on text', `${p.t.slice(0, 28)} / ${q.t.slice(0, 28)}`]);
      }
    }
    for (const b of buttons()) {
      const r = b.getBoundingClientRect();
      if (seen(r) && !off(b) && (r.left < -2 || r.right > W + 2) && !clip(b).scrolls) out.push(['button past the side', label(b).slice(0, 40)]);
    }
    return out;
  };

  window.RIG = { buttons, labels, words, text, find, at, fields, type, audit };
}

/**
 * The way between two phones for their voices: a wire inside this computer (nothing goes to the local network, which
 * macOS would ask about). `wire.loss` 0–1 loses that share of the packets, `wire.delay` holds them back (ms), and
 * `wire.cut(name, name)` says whether two phones can't reach each other directly, as behind a strict mobile network.
 * `wire.server = false` closes the way over the game server as well. `packets` and `over` count what went either way.
 */
export const wire = { loss: 0, delay: 0, cut: () => false, packets: 0, server: true, over: 0 };
const ends = new Map(); // the two names of one connection → its two ends
async function plug(me, them, name) {
  const key = [me, them].sort().join(' ');
  if (!ends.has(key)) ends.set(key, new Map());
  const pair = ends.get(key);
  if (!pair.has(me)) {
    const end = { name, socket: dgram.createSocket('udp4'), at: null };
    pair.set(me, end);
    end.socket.on('error', () => {});
    end.socket.on('message', (packet, from) => {
      end.at = from.port;
      const other = pair.get(them);
      if (!other?.at || wire.cut(end.name, other.name) || Math.random() < wire.loss) return;
      wire.packets++;
      const go = () => other.socket.send(packet, other.at, '127.0.0.1');
      if (wire.delay) setTimeout(go, wire.delay * (0.7 + Math.random() * 0.6)); else go();
    });
    await new Promise((done) => { end.socket.bind(0, '127.0.0.1', done); });
  }
  return pair.get(me).socket.address().port;
}
let plugs = null;
async function plugServer() {
  plugs ??= new Promise((done) => {
    const server = http.createServer(async (req, res) => {
      const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      const at = q.peer ? await relay(q.name, { ...q, peer: Number(q.peer), line: Number(q.line) }) : await plug(q.me, q.them, q.name);
      res.writeHead(200, { 'access-control-allow-origin': '*' }).end(String(at));
    }).listen(0, '127.0.0.1', () => { server.unref(); done(server.address().port); });
  });
  return plugs;
}
/**
 * The way over the game server, as modules/voice-relay does it on Android: a port for each other player, whose packets
 * travel over the server's /voice. Pages ask for it like the app does (lib/rtc.web.js).
 */
const relays = new Map(); // name → { ws, ports }
async function relay(name, { server, token, peer, line }) {
  let r = relays.get(name);
  if (!r) relays.set(name, r = { ports: new Map(), ws: null, queue: null });
  if (!r.ws || r.ws.readyState > 1) {
    const { default: Socket } = await import(createRequire(path.join(ROOT, 'server/package.json')).resolve('ws'));
    r.ws = new Socket(`${server.replace(/^http/, 'ws')}/voice`, { headers: { authorization: `Bearer ${token}` } });
    r.ws.on('error', () => {});
    r.ws.on('message', (data) => {
      const end = r.ports.get(`${data.readUInt32BE(0)}.${data[4]}`);
      if (end?.at) end.socket.send(data.subarray(5), end.at, '127.0.0.1');
    });
  }
  const key = `${peer}.${line}`;
  if (!r.ports.has(key)) {
    const end = { socket: dgram.createSocket('udp4'), at: null };
    r.ports.set(key, end);
    end.socket.on('error', () => {});
    end.socket.on('message', (packet, from) => {
      end.at = from.port;
      const head = Buffer.alloc(5);
      head.writeUInt32BE(peer, 0);
      head[4] = line;
      if (r.ws.readyState === 1 && wire.server) { wire.over++; r.ws.send(Buffer.concat([head, packet])); }
    });
    await new Promise((done) => { end.socket.bind(0, '127.0.0.1', done); });
  }
  return r.ports.get(key).socket.address().port;
}
/** Runs in every page: whatever way to another phone is found, the wire takes its place. */
function useWire(port, name, server) {
  const ask = (q) => fetch(`http://127.0.0.1:${port}/?${new URLSearchParams({ ...q, name })}`).then((r) => r.text());
  if (server) window.retroVoiceRelay = { open: (q) => ask({ ...q, server }).then(Number), close: () => {} };
  const add = RTCPeerConnection.prototype.addIceCandidate;
  RTCPeerConnection.prototype.addIceCandidate = async function plugIn(c, ...rest) {
    if (!c?.candidate || / 127\.0\.0\.1 /.test(c.candidate)) return add.call(this, c, ...rest);
    if (this.plugged) return undefined;
    this.plugged = true;
    const id = (d) => d.sdp.match(/a=ice-ufrag:(\S+)/)[1];
    const at = await ask({ me: id(this.localDescription), them: id(this.remoteDescription) });
    return add.call(this, { candidate: `candidate:1 1 udp 2113937151 127.0.0.1 ${at} typ host`, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex });
  };
}

/** One browser for as many phones as you like. */
export async function browser(srv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-game-phones-'));
  // DEV=1: the pages come from the live preview (npx expo start --web), which is much slower than a finished app
  const names = (process.env.DEV ? ['localhost:4000'] : ['localhost:4000', 'localhost:8081']).map((n) => `MAP ${n} 127.0.0.1:${srv.port}`).join(',');
  const proc = spawn(chrome(), ['--headless', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--host-resolver-rules=${names}`, '--no-first-run', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    // Made-up microphones that beep. Voices take the wire above.
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--disable-features=MediaRouter,WebRtcHideLocalIpsWithMdns',
    'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((yes, no) => {
    let said = '';
    proc.stderr.on('data', (d) => { said += d; const m = said.match(/ws:\/\/\S+/); if (m) yes(m[0]); });
    proc.on('exit', () => no(new Error(`The browser ended: ${said.slice(-400)}`)));
  });
  const ws = new WebSocket(url);
  await new Promise((done) => { ws.onopen = done; });
  let last = 0;
  const waiting = new Map(), sessions = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return sessions.get(m.sessionId)?.(m.method, m.params);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.no(new Error(m.error.message)); else w?.yes(m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => {
    waiting.set(++last, { yes, no });
    ws.send(JSON.stringify({ id: last, method, params, sessionId }));
  });
  const close = async () => {
    await Promise.race([send('Browser.close').catch(() => {}), sleep(1500)]);
    proc.kill();
    await sleep(150);
    fs.rmSync(dir, { recursive: true, force: true });
  };

  async function phone(name, { w = 411, h = 914 } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width: w, height: h });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const c = (method, params) => send(method, params, sessionId);
    const p = { name, w, h };
    sessions.set(sessionId, (method, q) => {
      if (method === 'Runtime.exceptionThrown') problem('page error', { name, text: (q.exceptionDetails.exception?.description ?? q.exceptionDetails.text).slice(0, 400) });
      if (method === 'Runtime.consoleAPICalled' && q.type === 'error') problem('console error', { name, text: q.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300) });
    });
    for (const d of ['Page', 'Runtime', 'Network']) await c(`${d}.enable`);
    await c('Page.addScriptToEvaluateOnNewDocument', { source: `(${helpers})()` });
    await c('Page.addScriptToEvaluateOnNewDocument', { source: `(${useWire})(${await plugServer()}, ${JSON.stringify(name)}, 'http://127.0.0.1:${srv.port}')` });
    await c('Emulation.setTouchEmulationEnabled', { enabled: true });

    /** 411 × 914 upright, 914 × 411 sideways; small phones: 360 × 740 and 640 × 320. */
    p.size = async (W, H, scale = 1) => { p.w = W; p.h = H; await c('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: scale, mobile: true }); };
    /** The browser's own remote control, for what isn't here: p.cdp('Page.captureScreenshot', { format: 'png' }) */
    p.cdp = c;
    await p.size(w, h);
    /** Runs in every page from now on, before the app starts: for a look inside, such as at its voice connections. */
    p.before = (source) => c('Page.addScriptToEvaluateOnNewDocument', { source });
    p.go = (to = '/') => c('Page.navigate', { url: new URL(to, 'http://localhost:8081/').href });
    p.eval = async (expression) => {
      const r = await c('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`${name}: ${(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).slice(0, 300)}`);
      return r.result.value;
    };
    p.text = () => p.eval('window.RIG ? RIG.text() : ""').catch(() => '');
    p.labels = () => p.eval('RIG.labels()');
    p.has = (what) => p.eval(`!!RIG.find(${JSON.stringify(what)})`);
    p.wait = async (re, ms = 15000) => {
      for (const t = Date.now(); ;) {
        const x = await p.text(), m = x.match(re);
        if (m) return m;
        if (Date.now() - t > ms) throw new Error(`${name}: waited for ${re}, sees: ${x.slice(0, 500)}`);
        await sleep(60);
      }
    };
    p.touch = async (x, y) => {
      await c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await sleep(20);
      await c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    /** Moves a finger from one place to another. */
    p.drag = async (x1, y1, x2, y2, ms = 300) => {
      const n = Math.max(4, Math.round(ms / 16));
      await c('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
      for (let i = 1; i <= n; i++) { await sleep(ms / n); await c('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n }] }); }
      await c('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    /** Taps a button the way a finger does. Notes it when something else is on top of it. */
    p.tap = async (what, { ms = 8000, text = false } = {}) => {
      let a;
      for (const t = Date.now(); ; await sleep(70)) {
        a = await p.eval(`RIG.at(${JSON.stringify(what)}, ${text})`);
        if (a && !a.covered) break;
        if (Date.now() - t < ms) continue;
        if (a) problem('a button is covered', { name, what, by: a.covered, size: [p.w, p.h] });
        throw new Error(`${name}: ${a ? `"${what}" is covered by "${a.covered}"` : `no button "${what}"`}. Sees: ${JSON.stringify(await p.labels()).slice(0, 600)}`);
      }
      if (a.wide < 18) problem('very little of a button can be touched', { name, what, wide: a.wide, size: [p.w, p.h] });
      await p.touch(a.x, a.y);
      return a.label;
    };
    p.type = async (field, value) => {
      if ((await p.eval(`RIG.type(${JSON.stringify(field)}, ${JSON.stringify(value)})`)) === null) throw new Error(`${name}: no field "${field}", has ${JSON.stringify(await p.eval('RIG.fields()'))}`);
    };
    /** Types a room code. */
    p.code = async (code) => {
      const there = await p.eval(`(() => { const i = [...document.querySelectorAll('input')].filter((x) => x.maxLength > 0 && x.maxLength <= 12 && x.getBoundingClientRect().width > 0).at(-1); i?.scrollIntoView({ block: 'center' }); i?.focus(); return !!i; })()`);
      if (!there) throw new Error(`${name}: no field for a code`);
      await c('Input.insertText', { text: code });
    };
    p.shot = async (file, quality = 78) => {
      const { data } = await c('Page.captureScreenshot', { format: 'jpeg', quality });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    };
    /** No internet. An open live connection only notices when the server ends it too: srv.app.io.sockets… .conn.close(). */
    /** Makes this phone so many times slower than the Mac, to see what an older one does. */
    p.slow = (times) => c('Emulation.setCPUThrottlingRate', { rate: times });
    p.net = (on) => c('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    /** Looks twice, a moment apart, and notes what is wrong both times, so that things in motion don't count. */
    p.audit = async (where) => {
      const one = await p.eval('RIG.audit()');
      if (!one.length) return [];
      await sleep(350);
      const two = new Set((await p.eval('RIG.audit()')).map(String));
      const both = one.filter((x) => two.has(String(x)));
      for (const [what, t] of both) problem(`${what} (${where})`, { name, text: t, size: [p.w, p.h] });
      return both;
    };
    return p;
  }
  return { phone, close };
}

/** Creates an account through the real form. */
export async function signUp(p, username) {
  await p.go('/');
  await p.wait(/Create account/, 40000);
  await p.tap('Create account', { text: true });
  await sleep(120);
  await p.type('e.g. ravi_27', username);
  await p.type('At least 6 characters', 'secret123');
  await p.tap('Create account');
  await p.wait(/what are we playing/);
}

export function report(srv) {
  console.log(problems.size ? 'PROBLEMS' : 'no problems');
  for (const [what, p] of problems) {
    console.log(`- ${p.times}x ${what}`);
    for (const detail of p.examples.values()) console.log(`    ${JSON.stringify(detail).slice(0, 420)}`);
  }
  if (srv?.errors.length) console.log('SERVER ERRORS', JSON.stringify([...new Set(srv.errors)]).slice(0, 1500));
}

// Started by itself: the dashboard and every game's first screen, with a long name, on a normal and a small phone.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  setTimeout(() => { console.log('TIME LIMIT'); process.exit(1); }, 90_000).unref();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-game-screens-'));
  const srv = await testServer(Number(process.env.PORT ?? 4100)), b = await browser(srv);
  try {
    const p = await b.phone('one');
    await signUp(p, 'Lakshmi_Narayanan_20');
    for (const [w, h] of [[411, 914], [360, 740]]) {
      await p.size(w, h);
      await p.go('/hub');
      await p.wait(/what are we playing/);
      await sleep(900);
      await p.audit('dashboard');
      await p.shot(`${out}/dashboard-${w}.jpg`);
      const games = [...new Set((await p.labels()).map((l) => l.match(/^Play ([^.]+)/)?.[1]).filter((g) => g && g !== 'now'))];
      for (const g of games) {
        await p.tap(`Play ${g}`);
        await sleep(2000);
        await p.audit(`${g}, first screen`);
        await p.shot(`${out}/${g.toLowerCase().replaceAll(' ', '-')}-${w}.jpg`);
        await p.go('/hub');
        await p.wait(/what are we playing/);
        await sleep(400);
      }
      console.log(`${w} × ${h}: dashboard, ${games.join(', ')}`);
    }
    console.log('pictures in', out);
  } catch (e) {
    problem('stopped', e.message);
  }
  report(srv);
  await b.close();
  process.exit(problems.size ? 1 : 0);
}
