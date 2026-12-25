// Voice chat: who may hear whom, short breaks of the connection, and the way over the server for phones that can't
// reach each other directly.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { createIce } from '../src/ice.js';
import { Voice } from '../src/voice.js';
import { Quality, RATES } from '../../mobile/src/platform/voice/Quality.js';
import { VoiceLine } from '../../mobile/src/platform/voice/VoiceLine.js';
import { tune } from '../../mobile/src/platform/voice/tune.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(ok, ms = 4000) {
  for (const end = Date.now() + ms; ; await wait(15)) {
    if (ok()) return;
    if (Date.now() > end) assert.fail(`waited in vain for ${ok}`);
  }
}

let app;
let url;
test.before(async () => {
  app = await createApp({ clientDir: '/nowhere' });
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${app.server.address().port}`;
});
test.after(() => { closeSockets(); return app.close(); });

async function player(username) {
  const res = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'secret123' }) }).then((r) => r.json());
  const p = { id: res.user.id, token: res.token, states: [], signals: [] };
  p.connect = async () => {
    p.socket = connect(url, { auth: { token: p.token }, transports: ['websocket'], reconnection: false });
    for (const line of ['', 'ace:']) {
      p.socket.on(`${line}voice:state`, (s) => p.states.push({ line, ...s }));
      p.socket.on(`${line}voice:signal`, (s) => p.signals.push({ line, ...s }));
    }
    await new Promise((done) => { p.socket.on('connect', done); });
  };
  p.ask = (event, payload = {}) => new Promise((yes, no) => { p.socket.emit(event, payload, (r) => (r.ok ? yes(r) : no(new Error(r.error)))); });
  p.talks = (id, line = '') => p.states.filter((s) => s.line === line).at(-1)?.speakers.find((s) => s.userId === id);
  /** The phone's way over the server. */
  p.relay = async (token = p.token) => {
    p.way = new WebSocket(`${url.replace('http', 'ws')}/voice`, { headers: { authorization: `Bearer ${token}` } });
    p.got = [];
    p.way.on('message', (data) => p.got.push({ from: data.readUInt32BE(0), line: data[4], text: data.subarray(5).toString() }));
    await new Promise((yes, no) => { p.way.on('open', yes); p.way.on('error', no); });
  };
  p.send = (to, text, line = 7) => {
    const head = Buffer.alloc(5);
    head.writeUInt32BE(to, 0);
    head[4] = line;
    p.way.send(Buffer.concat([head, Buffer.from(text)]));
  };
  await p.connect();
  return p;
}

test('a short break leaves the mic on, for everyone and in a private talk; a long one switches it off', async () => {
  const [a, b, c] = [await player('Asha_v'), await player('Bala_v'), await player('Chitra_v')];
  const { code } = await a.ask('room:create', {});
  await b.ask('room:join', { code });
  await c.ask('room:join', { code });
  app.voice.awayMs = 400;

  await a.ask('voice:status', { live: true, to: null });
  await until(() => b.talks(a.id));
  a.socket.disconnect();
  await wait(150);
  assert.ok(b.talks(a.id), 'still shown as talking while they are gone for a moment');
  await a.connect();
  await until(() => a.talks(a.id)); // the first thing the phone hears: your mic is on
  await wait(500);
  assert.ok(b.talks(a.id), 'the break is forgotten');

  // Talking to one player only, and it is that player who is gone for a moment.
  await a.ask('voice:status', { live: true, to: b.id });
  await until(() => b.talks(a.id)?.toMe);
  assert.deepEqual(c.talks(a.id), { userId: a.id, private: true, toMe: false });
  b.socket.disconnect();
  await wait(150);
  await b.connect();
  await wait(500);
  assert.ok(a.talks(a.id), 'the private talk goes on');
  assert.equal(b.talks(a.id).toMe, true);

  // Gone for good: the mic goes off, and a private talk never turns into a public one.
  b.socket.disconnect();
  await until(() => !a.talks(a.id));
  assert.equal(c.talks(a.id), undefined);
  await a.ask('voice:status', { live: true, to: null });
  await until(() => c.talks(a.id));
  a.socket.disconnect();
  await until(() => !c.talks(a.id));
  app.voice.awayMs = 20_000;
  c.socket.disconnect();
});

test('set-up messages only go to players of the same room, and say whether they can arrive', async () => {
  const [a, b, x] = [await player('Asha_s'), await player('Bala_s'), await player('Xavier_s')];
  const { code } = await a.ask('ace:create', {});
  await b.ask('ace:join', { code });
  assert.equal((await a.ask('ace:voice:signal', { to: b.id, data: { type: 'hello' } })).there, true);
  await until(() => b.signals.length);
  assert.deepEqual(b.signals[0], { line: 'ace:', from: a.id, data: { type: 'hello' } });
  await assert.rejects(x.ask('ace:voice:signal', { to: a.id, data: { type: 'hello' } }));
  await assert.rejects(a.ask('voice:signal', { to: b.id, data: { type: 'hello' } }), 'they are not in a Raja Rani room together');
  b.socket.disconnect();
  await until(() => !app.games.ace.rooms.isOnline(b.id));
  assert.equal((await a.ask('ace:voice:signal', { to: b.id, data: { type: 'hello' } })).there, false);
  a.socket.disconnect();
  x.socket.disconnect();
});

test('the way over the server: from phone to phone, only inside a room, only for people who are signed in', async () => {
  const [a, b, x] = [await player('Asha_r'), await player('Bala_r'), await player('Xavier_r')];
  const { code } = await a.ask('ace:create', {});
  await b.ask('ace:join', { code });
  for (const p of [a, b, x]) await p.relay();
  a.send(b.id, 'sound', 9);
  await until(() => b.got.length);
  assert.deepEqual(b.got, [{ from: a.id, line: 9, text: 'sound' }], 'with the sender’s own id, whatever the phone claims');
  b.send(a.id, 'and back');
  await until(() => a.got.length);

  x.send(b.id, 'let me in');
  a.send(x.id, 'nobody of ours');
  a.way.send('text is not a packet');
  a.way.send(Buffer.from([1, 2]));
  await wait(120);
  assert.equal(b.got.length, 1);
  assert.equal(x.got.length, 0);

  await b.ask('ace:leave');
  a.send(b.id, 'are you still there');
  await wait(120);
  assert.equal(b.got.length, 1, 'nothing after leaving the room');

  x.way.close();
  await assert.rejects(x.relay('not a token'), /401/);
  const big = new Promise((done) => { a.way.on('close', done); });
  a.send(b.id, 'x'.repeat(4000)); // no voice packet is that large
  await big;
  for (const p of [a, b, x]) { p.way.close(); p.socket.disconnect(); }
  await until(() => !app.relay.phones.size);
});

test('no phone can flood another one', async () => {
  const [a, b] = [await player('Asha_f'), await player('Bala_f')];
  const { code } = await a.ask('room:create', {});
  await b.ask('room:join', { code });
  await a.relay();
  await b.relay();
  await wait(1000 - (Date.now() % 1000) + 20); // the start of a second
  for (let i = 0; i < 3000; i++) a.send(b.id, 'x');
  await wait(300);
  assert.ok(b.got.length <= 2400 && b.got.length >= 1000, `${b.got.length} packets`);
  for (const p of [a, b]) { p.way.close(); p.socket.disconnect(); }
});

test('a voice line for each game, and a timer for each phone that is away', () => {
  const said = [];
  const room = { code: 'ABCDEF', players: [{ userId: 1 }, { userId: 2 }] };
  const v = new Voice({ channel: 'x:', awayMs: 50, emitToUser: (to, event) => said.push(`${to} ${event}`), rooms: { rooms: new Map([[room.code, room]]), roomOf: () => room, requireRoom: () => room, isOnline: () => true } });
  v.status(1, { live: true });
  assert.deepEqual(said, ['1 x:voice:state', '2 x:voice:state']);
  v.away(1);
  v.away(1);
  assert.equal(v.gone.size, 1);
  v.back(1);
  assert.equal(v.gone.size, 0);
  v.away(1);
  v.status(1, { live: false });
  v.drop(1);
  assert.equal(v.gone.size, 0, 'somebody who has left is not waited for');
});

test('how voices are asked for: speech, with a spare copy of every packet for small rooms', () => {
  const sdp = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63 9 0 8', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111', ''].join('\r\n');
  const few = tune(sdp, { listeners: 2 });
  assert.match(few, /m=audio 9 UDP\/TLS\/RTP\/SAVPF 63 111 9 0 8\r\n/);
  assert.match(few, /a=fmtp:111 minptime=10;useinbandfec=1;usedtx=0;stereo=0;maxaveragebitrate=32000\r\n/);
  assert.match(few, /a=fmtp:63 111\/111/);
  const many = tune(sdp, { listeners: 7 });
  assert.match(many, /SAVPF 111 63 9 0 8/);
  assert.match(many, /maxaveragebitrate=24000/);
  assert.match(tune(sdp.replace(/a=fmtp:111[^\r]*\r\n/, ''), {}), /a=rtpmap:111 opus\/48000\/2\r\na=fmtp:111 minptime=10;useinbandfec=1/);
  assert.equal(tune('v=0\r\n'), 'v=0\r\n');
});

test('ways for a voice: STUN for everybody, TURN with a password for one player and a day', async () => {
  const now = () => 1_800_000_000_000;
  const plain = createIce({}, { now });
  assert.equal(plain.open.length, 1);
  assert.ok(plain.open[0].urls.every((u) => u.startsWith('stun:')));
  assert.deepEqual(await plain.servers(7), plain.open);

  const own = createIce({ TURN_URL: 'turn:turn.example.org:3478, turns:turn.example.org:443', TURN_SECRET: 'top' }, { now });
  assert.equal(own.open.length, 1, 'nobody gets a password without signing in');
  const [, turn] = await own.servers(7);
  assert.deepEqual(turn.urls, ['turn:turn.example.org:3478', 'turns:turn.example.org:443']);
  assert.equal(turn.username, '1800086400:7');
  assert.equal(turn.credential.length, 28);
  assert.notEqual(turn.credential, (await own.servers(8))[1].credential);

  const calls = [];
  const cloud = createIce({ CLOUDFLARE_TURN_KEY_ID: 'key', CLOUDFLARE_TURN_API_TOKEN: 'secret' }, { now, fetch: async (url, options) => {
    calls.push([url, options.headers.authorization, options.body]);
    await wait(10);
    return { ok: true, json: async () => ({ iceServers: [{ urls: ['stun:x'] }, { urls: ['turn:x'], username: 'u', credential: 'c' }] }) };
  } });
  const all = await Promise.all([1, 2, 3].map((id) => cloud.servers(id)));
  assert.equal(calls.length, 1, 'asked once for everybody');
  assert.deepEqual(calls[0], ['https://rtc.live.cloudflare.com/v1/turn/keys/key/credentials/generate-ice-servers', 'Bearer secret', '{"ttl":86400}']);
  assert.deepEqual(all[2][1], { urls: ['turn:x'], username: 'u', credential: 'c' });

  const { error } = console;
  console.error = () => {};
  const down = createIce({ CLOUDFLARE_TURN_KEY_ID: 'key', CLOUDFLARE_TURN_API_TOKEN: 'secret' }, { fetch: async () => { throw new Error('away'); } });
  assert.equal((await down.servers(1)).length, 1, 'without Cloudflare the other ways are still there');
  console.error = error;
});

test('a player asks for the ways of their voice, and nobody else can', async () => {
  const p = await player('Asha_w');
  const ask = (token) => fetch(`${url}/api/voice/ways`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  assert.equal((await ask()).status, 401);
  assert.ok((await (await ask(p.token)).json()).iceServers[0].urls.length);
  p.socket.disconnect();
});

test('a voice gets smaller where it gets lost, and larger again when that is over', () => {
  const q = new Quality();
  assert.equal(q.rate, RATES[0]);
  assert.equal(q.report({ lost: 0.2 }), false, 'one bad second is no reason yet');
  assert.equal(q.report({ lost: 0.2 }), true);
  assert.equal(q.rate, RATES[1]);
  for (let i = 0; i < 20; i++) q.report({ delay: 1.2 });
  assert.equal(q.rate, RATES.at(-1), 'and never silent');
  for (let i = 0; i < 9; i++) assert.equal(q.report({ lost: 0, delay: 0.1 }), false);
  assert.equal(q.report({ lost: 0, delay: 0.1 }), true);
  assert.equal(q.rate, RATES.at(-2), 'one step at a time');
  for (let i = 0; i < 100; i++) q.report({});
  assert.equal(q.rate, RATES[0]);
  const many = new Quality(1);
  for (let i = 0; i < 100; i++) many.report({});
  assert.equal(many.rate, RATES[1], 'in a large room every voice is a little smaller from the start');
});

test('every player has a status: connecting, connected, speaking, reconnecting, failed', async () => {
  // A WebRTC that does what the test says.
  const pcs = [];
  class PC extends EventTarget {
    constructor() { super(); this.connectionState = 'new'; this.level = 0; this.got = 0; this.sender = { getParameters: () => ({ encodings: [{ active: true }] }), setParameters: async (p) => { this.set = p; }, replaceTrack: async () => {} }; pcs.push(this); }
    become(s) { this.connectionState = s; this.dispatchEvent(new Event('connectionstatechange')); }
    addTransceiver() { return { sender: this.sender }; }
    getTransceivers() { return [{ mid: '0', sender: this.sender }]; }
    async createOffer() { return { sdp: 'v=0' }; }
    async setLocalDescription() {} async setRemoteDescription() {} async addIceCandidate() {}
    async getStats() { this.got += 25; return new Map([['a', { type: 'inbound-rtp', kind: 'audio', packetsReceived: this.got, audioLevel: this.level }], ['b', { type: 'outbound-rtp', kind: 'audio', packetsSent: this.got }], ['c', { type: 'remote-inbound-rtp', kind: 'audio', timestamp: this.got, fractionLost: this.lost ?? 0, roundTripTime: 0.1 }]]); }
    close() { this.connectionState = 'closed'; }
  }
  const line = new VoiceLine({ rtc: { RTCPeerConnection: PC, RTCIceCandidate: Object, RTCSessionDescription: Object }, send: async () => {}, servers: () => [] });
  try {
    assert.equal(line.state(2), 'away');
    line.meet(1, [{ id: 2, online: true }, { id: 3, online: false }]);
    assert.deepEqual([line.state(2), line.state(3)], ['connecting', 'away']);
    line.signal(2, { type: 'answer', sdp: 'v=0', call: line.links.get(2).a.call });
    pcs[0].become('connected');
    assert.equal(line.state(2), 'open');
    assert.equal(line.speaks(2), false);
    line.expect([2]);
    pcs[0].level = 0.3;
    await until(() => line.speaks(2));
    pcs[0].level = 0;
    await until(() => !line.speaks(2));

    // My own voice gets lost on the way to them: it is sent smaller.
    pcs[0].lost = 0.3;
    line.speak({}, null);
    await until(() => pcs[0].set?.encodings[0].maxBitrate < 32000, 6000);

    pcs[0].become('disconnected');
    assert.equal(line.state(2), 'again', 'it has worked before, so it is being restored');
    line.links.get(2).tries = 9;
    assert.equal(line.state(2), 'failed');
    pcs.at(-1).become('connected');
    assert.equal(line.state(2), 'open', 'it goes on trying, and then it is fine');
  } finally { line.end(); }
});
