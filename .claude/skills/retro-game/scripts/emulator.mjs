// The real app on the Android emulator, used the way a finger would, through adb.
//
// By itself it says what is on the screen and saves a picture of it:
//      node .claude/skills/retro-game/scripts/emulator.mjs
// For a check, import it in a script of your own (in a temporary folder) and run that from the project folder:
//      import { check, done, friend, open, sideways, tap, until, wait } from '…/emulator.mjs';
//      await check('a room with a friend', async () => { … await friend('Karthik') … await tap(/^Start/); await until(sideways, 9000, 'sideways'); });
//      done();
// Start with forget(), so that old crashes don't count.
//
// The app has to be a test build that talks to a throwaway server on this Mac (see "The real app" in
// references/checks.md), or `friend` puts made-up people on the live server.
//
// Good to know
// - One script at a time. Two of them crash Android's own test tool, and that looks like a crash of the app.
// - While a clock runs on the screen, Android can't say what is on it and nodes() stays empty. Take the places from a
//   phone of the same size in many-phones.mjs, with the same account in the same room.
// - After a swipe wait 1.5 seconds: a tap on a list that still moves only stops it.
// - The phone's own buttons lie over the lowest 130 points. Bring things up first, or the tap goes to Back or Home.
// - key('KEYCODE_BACK') closes the keyboard if it is open, and leaves the screen if it isn't: ask keyboard() first.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP = 'com.rajarani.game';
const ROOT = path.resolve(process.env.ROOT ?? '.');
const SERVER = process.env.SERVER ?? 'http://127.0.0.1:4600'; // the throwaway server; the app itself calls this Mac 10.0.2.2
const SHOTS = process.env.SHOTS ?? path.join(os.tmpdir(), 'retro-game-device');
const ADB = path.join(process.env.ANDROID_HOME ?? path.join(os.homedir(), 'Library/Android/sdk'), 'platform-tools/adb');
export const sleep = (ms) => new Promise((yes) => setTimeout(yes, ms));

// ---------- the phone
export const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 1e8 });
const bytes = (...a) => execFileSync(ADB, a, { maxBuffer: 1e8 });
export const sh = (command) => adb('shell', command);
export const key = (code) => sh(`input keyevent ${code}`);
export const touch = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
export const swipe = (x1, y1, x2, y2, ms = 300) => sh(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`);
export const type = (text) => sh(`input text ${text}`); // into the field that has the cursor; no spaces
export const keyboard = () => /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown'));
export const airplane = (on) => sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`); // always switch it off again
/** Opens a page of the app, for example open('/wwe/room/ABC123'). */
export const open = (page) => sh(`am start -a android.intent.action.VIEW -d "rajarani://${page}" ${APP}`);
/** Closes the app for good, like swiping it away. */
export const kill = () => sh(`am force-stop ${APP}`);
/** What has gone wrong in the app since forget(): a crash, or a screen that gave up ("This screen had a problem"). */
export const crashed = () => {
  if (adb('logcat', '-d', '-b', 'crash').includes(`Process: ${APP}`)) return 'the app crashed';
  return adb('logcat', '-d', 'ReactNativeJS:W', '*:S').match(/'screen failed:',.{0,200}/)?.[0];
};
export const forget = () => { adb('logcat', '-c'); adb('logcat', '-b', 'crash', '-c'); };
/** How smoothly the last `ms` milliseconds ran: { frames, late }. */
export async function smooth(ms = 10000) {
  sh(`dumpsys gfxinfo ${APP} reset`);
  await sleep(ms);
  const x = sh(`dumpsys gfxinfo ${APP}`);
  return { frames: Number(x.match(/Total frames rendered: (\d+)/)?.[1]), late: x.match(/Janky frames: \d+ \(([\d.]+%)\)/)?.[1] };
}

export function shot(name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const file = path.join(SHOTS, `${name}.png`);
  fs.writeFileSync(file, bytes('exec-out', 'screencap', '-p'));
  return file;
}
export const sideways = () => {
  const png = bytes('exec-out', 'screencap', '-p');
  return png.readUInt32BE(16) > png.readUInt32BE(20);
};

// ---------- what is on the screen
const plain = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Everything on the screen: { text, desc, box: [left, top, right, bottom], x, y }. Empty while a clock is running. */
export async function nodes() {
  for (let i = 0; i < 4; i++) {
    let xml = '';
    try { xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty'); } catch { /* it wasn't still long enough */ }
    if (xml.includes('<node')) {
      return [...xml.matchAll(/<node [^>]*>/g)].map(([n]) => {
        const get = (k) => plain(n.match(new RegExp(` ${k}="([^"]*)"`))?.[1] ?? '');
        const box = get('bounds').match(/\d+/g).map(Number);
        return { text: get('text'), desc: get('content-desc'), app: get('package'), box, x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 };
      });
    }
    await sleep(400);
  }
  return [];
}
export const find = async (re) => (await nodes()).filter((n) => re.test(n.text) || re.test(n.desc));
export const words = async () => (await nodes()).map((n) => n.desc || n.text).filter(Boolean);
export async function wait(re, ms = 15000) {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) {
    const found = await find(re);
    if (found.length) return found;
    if (crashed()) throw new Error(`${crashed()}, while waiting for ${re}`);
  }
  throw new Error(`waited for ${re}; on the screen: ${(await words()).slice(0, 26).join(' | ')}`);
}
/** Taps what matches. `which`: 0 for the first, -1 for the last, which is on top. */
export async function tap(re, { ms = 15000, which = -1 } = {}) {
  const n = (await wait(re, ms)).at(which);
  touch(n.x, n.y);
  await sleep(700);
  return n;
}
export async function until(test, ms, what) {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(250)) if (await test()) return;
  throw new Error(`waited too long: ${what}`);
}

// ---------- other people
async function api(url, { token, body } = {}) {
  const headers = { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) };
  return (await fetch(`${SERVER}/api${url}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) })).json();
}
/** Somebody else on the throwaway server: friend.emit('ace:join', { code }). `onState(friend, game, state)` hears every change. */
export async function friend(username, onState) {
  if (!/\/\/(127\.0\.0\.1|localhost)[:/]/.test(`${SERVER}/`)) throw new Error('No made-up people on a real server.');
  const { io } = createRequire(path.join(ROOT, 'server/package.json'))('socket.io-client');
  const me = { username, password: 'secret123' };
  let r = await api('/auth/login', { body: me });
  if (!r.token) r = await api('/auth/register', { body: me });
  if (!r.token) throw new Error(r.error);
  const socket = io(SERVER, { auth: { token: r.token }, transports: ['websocket'], forceNew: true });
  const f = { username, id: r.user.id, token: r.token, socket, state: {} };
  for (const [game, event] of Object.entries({ raja: 'room:state', wwe: 'wwe:state', bingo: 'bingo:state', ace: 'ace:state', cricket: 'cricket:state' })) socket.on(event, (s) => { f.state[game] = s; onState?.(f, game, s); });
  f.emit = (event, data = {}) => new Promise((yes) => { socket.timeout(5000).emit(event, data, (late, answer) => yes(late ? { ok: false, error: 'no answer' } : answer)); });
  await new Promise((yes) => { socket.once('connect', yes); });
  return f;
}

// ---------- the list of checks
let passed = 0, failed = 0;
export async function check(name, run) {
  const t = Date.now();
  try {
    const said = await run();
    if (crashed()) throw new Error(crashed());
    passed++;
    console.log('PASS', name, typeof said === 'string' ? `(${said})` : '', `${((Date.now() - t) / 1000).toFixed(1)} s`);
  } catch (e) {
    failed++;
    console.log('FAIL', name, '-', e.message.slice(0, 600));
    console.log('     ', shot(`failed-${name.replace(/\W+/g, '-').slice(0, 40)}`));
  }
}
export function done() {
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  console.log((await words()).join(' | ') || 'nothing to read: either a clock is running, or no phone is connected');
  console.log(shot('now'));
}
