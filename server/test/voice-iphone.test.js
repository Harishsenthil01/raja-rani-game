// The iPhone's way over the server (mobile/modules/voice-relay/ios). Its core needs nothing that only an iPhone has, so
// on a Mac it is compiled and used here as two iPhones would: each has a port that leads to the other one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

const opts = { skip: process.platform !== 'darwin' || spawnSync('which', ['swiftc']).status !== 0 ? 'needs a Mac with the Swift compiler' : false };
const relay = fileURLToPath(new URL('../../mobile/modules/voice-relay/ios/Relay.swift', import.meta.url));
const MAIN = `import Foundation
let a = CommandLine.arguments
print(try Relay.shared.open(url: a[1], token: a[2], peer: Int(a[3])!, line: Int(a[4])!)); fflush(stdout)
while let word = readLine() { if word == "close" { Relay.shared.close(peer: Int(a[3])!, line: Int(a[4])!); print("closed"); fflush(stdout) } }
`;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
let dir;
let app;
let url;
const phones = [];
before(async () => {
  if (opts.skip) return;
  dir = mkdtempSync(join(tmpdir(), 'iphone-voice-'));
  writeFileSync(join(dir, 'main.swift'), MAIN);
  execFileSync('swiftc', ['-swift-version', '5', '-O', relay, join(dir, 'main.swift'), '-o', join(dir, 'phone')], { stdio: 'pipe' });
  app = await createApp({ clientDir: '/nowhere' });
  await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
  url = `http://127.0.0.1:${app.server.address().port}`;
}, { timeout: 60_000 });
after(async () => {
  for (const p of phones) { p.run?.kill(); p.udp?.close(); }
  await app?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function account(username) {
  const { token, user } = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'secret123' }) }).then((r) => r.json());
  return { user: { id: user.id, username }, token, got: [] };
}
/** An iPhone: the relay in Swift, and a socket that stands for its WebRTC. */
async function iphone(p, peer, line = 9) {
  p.run = spawn(join(dir, 'phone'), [`${url.replace('http', 'ws')}/voice`, p.token, String(peer.user.id), String(line)]);
  p.lines = createInterface({ input: p.run.stdout })[Symbol.asyncIterator]();
  p.port = Number((await p.lines.next()).value);
  p.udp = dgram.createSocket('udp4');
  p.udp.on('message', (m, from) => p.got.push({ text: m.toString(), port: from.port }));
  await new Promise((done) => { p.udp.bind(0, '127.0.0.1', done); });
  p.say = (text) => p.udp.send(text, p.port, '127.0.0.1');
  phones.push(p);
}
/** Says it again until it arrives, as WebRTC does while it looks for a way. */
async function reaches(from, to, text, ms = 9000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(60)) {
    from.say(text);
    if (to.got.some((x) => x.text === text)) return;
  }
  assert.fail(`"${text}" never arrived`);
}

test('two iPhones hear each other over the server, also after the connection broke', opts, async () => {
  const [a, b] = [await account('Asha_ios'), await account('Bala_ios')];
  const code = await app.rooms.createRoom(a.user, undefined);
  await app.rooms.join(b.user, code);
  await iphone(a, b);
  await iphone(b, a);
  assert.ok(a.port > 1024 && b.port > 1024 && a.port !== b.port);
  b.say('here I am'); // a port only answers whoever has spoken to it
  await reaches(a, b, 'hello from Asha');
  await reaches(b, a, 'hello from Bala');
  assert.ok(a.got.every((x) => x.port === a.port), 'it comes from the port that leads to them');

  // A second of speech, both ways: 50 packets each, nothing lost, nothing out of order.
  [a.got, b.got] = [[], []];
  for (let i = 0; i < 50; i++) {
    a.say(`a${i}`.padEnd(160, '.'));
    b.say(`b${i}`.padEnd(160, '.'));
    await wait(20);
  }
  await wait(150);
  assert.deepEqual(b.got.filter((x) => x.text[0] === 'a').map((x) => parseInt(x.text.slice(1), 10)), Array.from({ length: 50 }, (_, i) => i));
  assert.equal(a.got.filter((x) => x.text[0] === 'b').length, 50);

  // The internet breaks. The phones come back by themselves.
  for (const set of app.relay.phones.values()) for (const ws of set) ws.terminate();
  await wait(100);
  await reaches(a, b, 'can you hear me again');
  await reaches(b, a, 'yes I can');

  // Another network of the same phone only takes over once the first one has been silent.
  const other = dgram.createSocket('udp4');
  await new Promise((done) => { other.bind(0, '127.0.0.1', done); });
  b.got = [];
  a.say('first');
  await wait(60);
  other.send('from the other network', a.port, '127.0.0.1');
  await wait(200);
  assert.ok(!b.got.some((x) => x.text === 'from the other network'));
  await wait(2000);
  other.send('from the other network', a.port, '127.0.0.1');
  await wait(200);
  assert.ok(b.got.some((x) => x.text === 'from the other network'));
  other.close();

  // Hanging up closes the way.
  a.run.stdin.write('close\n');
  assert.equal((await a.lines.next()).value, 'closed');
  await wait(200);
  assert.ok(!app.relay.phones.has(a.user.id), 'and the connection to the server with it');
});
