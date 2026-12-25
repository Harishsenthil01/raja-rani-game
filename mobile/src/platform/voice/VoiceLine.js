/**
 * One phone's voice connections to everybody else in a room. Each pair of players has a direct, encrypted
 * connection (WebRTC), and this class keeps every one of them alive by itself:
 *
 * - The player with the lower id calls, the other one answers. Whoever has no connection asks for a call.
 * - A call that isn't through after a few seconds is made again, and again, for as long as both are in the room.
 *   So a lost message or a short break in the internet never leaves two players silent.
 * - While somebody talks, it is checked that sound really leaves and arrives. If not, the connection is made anew.
 * - If two phones can't reach each other directly, as on many mobile networks, the voice takes the way over the game
 *   server (`relay`). WebRTC chooses between the two ways itself, and changes over without a gap.
 * - A voice uses less of the internet where it gets lost on the way, and more again when that is over (Quality.js).
 *
 * It knows nothing about React or the screen: see state/voice.js.
 */
import { Quality } from './Quality.js';
import { tune } from './tune.js';

const PATIENCE = [5000, 6000, 8000, 12000, 20000]; // how long each attempt may take, in ms
const GAP = 1200; // two attempts are never closer together
const LOST = 2500; // a connection that is broken for so long is made again
const STILL = 3500; // so long without a sound that should be there
const HOPELESS = 4; // so many attempts in a row that failed: people are told, and it goes on trying
const LOUD = 0.012; // from here on it counts as speaking (1 is the loudest there is)
const HOLD = 700; // a pause between two words is still speaking

/**
 * What only phones know; browsers leave it out. A phone that goes from Wi-Fi to mobile data finds its new ways by
 * itself, the ways in reserve are tried every 2 seconds, and a way that has been silent for 1.5 seconds is given up.
 */
const PHONE = { continualGatheringPolicy: 'gather_continually', iceBackupCandidatePairPingInterval: 2000, iceConnectionReceivingTimeout: 1500 };

const mark = () => Math.random().toString(36).slice(2, 10);

/** Puts the microphone on a connection, or takes it off and stops sending altogether. */
async function put(sender, track, rate) {
  const active = async (on) => {
    const p = sender.getParameters();
    if (!p?.encodings?.length || p.encodings.every((e) => (e.active ?? true) === on)) return;
    p.encodings.forEach((e) => { e.active = on; });
    await sender.setParameters(p);
  };
  if (track) {
    await active(true);
    await sender.replaceTrack(track);
    await limit(sender, rate);
  } else {
    await sender.replaceTrack(null);
    await active(false).catch(() => {});
  }
}

/** Sends no more than `rate` bits a second. */
async function limit(sender, rate) {
  const p = sender.getParameters();
  if (!p?.encodings?.length || p.encodings.every((e) => e.maxBitrate === rate)) return;
  p.encodings.forEach((e) => { e.maxBitrate = rate; });
  await sender.setParameters(p).catch(() => {}); // an older phone that can't: then it stays as it was
}

export class VoiceLine {
  /**
   * rtc      { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription }
   * send     (id, message) → a promise; messages travel over the game's connection
   * servers  () → where a phone can ask how it is reached from outside (STUN, TURN)
   * relay    { open(id) → a port on this phone, close(id) } or null: the way over the game server
   * onTrack  (id, track): a voice to play;  onGone  (id): it is over
   * onChange () : state() of somebody has changed
   */
  constructor({ rtc, send, servers, relay = null, onTrack = () => {}, onGone = () => {}, onChange = () => {} }) {
    Object.assign(this, { rtc, send, servers, relay, onTrack, onGone, onChange });
    this.links = new Map(); // id → { id, online, tries, began, a: the current attempt, … }
    this.me = null;
    this.track = null; // my microphone while it is on
    this.to = null; // who hears it: null for everyone, or one id
    this.talkers = new Set(); // whose voice should be arriving here
    this.loud = new Map(); // id → when they were last heard speaking (my own id too)
    this.beats = 0;
    this.timer = setInterval(() => this.beat(), 500);
  }

  /** Who is in the room now, besides me: [{ id, online }]. */
  meet(me, people) {
    this.me = me;
    const here = new Set(people.map((p) => p.id));
    for (const id of [...this.links.keys()]) if (!here.has(id)) this.forget(id);
    for (const { id, online } of people) {
      const link = this.links.get(id) ?? this.link(id);
      const back = online && !link.online;
      link.online = online;
      if (back && !this.open(link)) {
        link.tries = 0;
        this.call(link);
      }
    }
    this.onChange();
  }

  /** My microphone (or null when it is off), and who may hear it. */
  speak(track, to = null) {
    this.track = track;
    this.to = to;
    for (const link of this.links.values()) this.feed(link);
  }

  /** Whose voice should be arriving. */
  expect(ids) {
    this.talkers = new Set(ids);
  }

  /** The internet is back, or the app is: whatever is not connected is called at once. */
  wake() {
    for (const link of this.links.values()) {
      if (this.open(link)) continue;
      link.tries = 0;
      link.began = 0;
      if (link.online) this.call(link);
    }
  }

  /**
   * 'open': you can hear each other. 'connecting': it is being connected for the first time. 'again': it broke and is
   * being restored. 'failed': it didn't work several times, and goes on trying. 'away': that player is offline.
   */
  state(id) {
    const link = this.links.get(id);
    if (!link || (!link.online && !this.open(link))) return 'away';
    if (this.open(link)) return 'open';
    if (link.tries > HOPELESS) return 'failed';
    return link.met ? 'again' : 'connecting';
  }

  /** Is this player (or am I) saying something right now? */
  speaks = (id) => Date.now() - (this.loud.get(id) ?? 0) < HOLD;

  end() {
    clearInterval(this.timer);
    for (const id of [...this.links.keys()]) this.forget(id);
  }

  /** A message from another player's phone. */
  signal(from, data) {
    // Their call can come before the room list that has them in it.
    const link = this.links.get(from) ?? this.link(from, true);
    if (data.type === 'hello') {
      if (this.me < from) this.dial(link);
    } else if (data.type === 'offer') {
      const a = this.attempt(link, data.call);
      this.step(a, async () => {
        await a.pc.setRemoteDescription(new this.rtc.RTCSessionDescription({ type: 'offer', sdp: data.sdp }));
        const [way] = a.pc.getTransceivers();
        if (way) {
          way.direction = 'sendrecv';
          a.sender = way.sender;
        }
        const answer = await a.pc.createAnswer();
        await a.pc.setLocalDescription(answer);
        this.tell(a, { type: 'answer', sdp: tune(answer.sdp, { listeners: this.links.size }) });
        await this.settle(a);
      });
    } else if (link.a && (data.call === undefined || data.call === link.a.call)) { // else it is meant for a call that has been replaced
      const { a } = link;
      if (data.type === 'answer') {
        this.step(a, async () => {
          if (a.ready) return;
          await a.pc.setRemoteDescription(new this.rtc.RTCSessionDescription({ type: 'answer', sdp: data.sdp }));
          await this.settle(a);
        });
      } else if (data.type === 'ice') {
        a.ice.push(data.candidate);
        if (a.ready) this.step(a, () => this.ways(a));
      }
    }
  }

  /* ---------- one connection */

  link(id, online = false) {
    const link = { id, online, tries: 0, began: 0, lostAt: 0, a: null, got: 0, out: 0, heardAt: 0, spokeAt: 0, stalls: 0, level: 0, met: false, quality: new Quality(this.links.size > 4 ? 1 : 0) };
    this.links.set(id, link);
    return link;
  }

  open = (link) => link.a?.pc.connectionState === 'connected';
  alive = (a) => a.link.a === a && this.links.get(a.link.id) === a.link;

  /** The next attempt: the lower id calls, the other one asks to be called. */
  call(link) {
    const t = Date.now();
    if (t - link.began < GAP) return; // the clock comes round again
    link.tries += 1;
    link.lostAt = 0;
    if (this.me < link.id) this.dial(link);
    else {
      link.began = t;
      this.send(link.id, { type: 'hello' })?.catch?.(() => {});
    }
    this.onChange();
  }

  dial(link) {
    const a = this.attempt(link, mark());
    this.step(a, async () => {
      a.sender = a.pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      const offer = await a.pc.createOffer({});
      await a.pc.setLocalDescription(offer);
      this.tell(a, { type: 'offer', sdp: tune(offer.sdp, { listeners: this.links.size }) });
    });
  }

  /**
   * A new connection in place of the old one. `call` is its mark: two calls may follow each other closely, and
   * then an answer to the first must not be taken for the second's.
   */
  attempt(link, call) {
    this.hangUp(link);
    const pc = new this.rtc.RTCPeerConnection({ ...PHONE, iceServers: this.servers() });
    const a = { link, call, pc, sender: null, ready: false, ice: [], chain: Promise.resolve(), fed: undefined, again: false };
    link.a = a;
    Object.assign(link, { began: Date.now(), lostAt: 0, got: 0, out: 0, heardAt: 0, spokeAt: 0, level: 0 });
    pc.addEventListener('icecandidate', ({ candidate: c }) => {
      if (c?.candidate) this.tell(a, { type: 'ice', candidate: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex } });
    });
    pc.addEventListener('track', (e) => { if (this.alive(a)) this.onTrack(link.id, e.track); });
    pc.addEventListener('connectionstatechange', () => {
      if (!this.alive(a)) return;
      const s = pc.connectionState;
      if (s === 'connected') Object.assign(link, { tries: 0, lostAt: 0, met: true });
      else if (s === 'disconnected' || s === 'failed') link.lostAt ||= Date.now();
      if (s === 'failed') this.call(link);
      this.onChange();
    });
    return a;
  }

  /** Steps of one call happen one after the other, and stop when another call has taken its place. */
  step(a, job) {
    a.chain = a.chain.then(() => (this.alive(a) ? job() : undefined)).catch((e) => {
      console.log('[voice]', e?.message ?? e);
      if (this.alive(a)) a.link.lostAt ||= Date.now(); // it is tried again
    });
  }

  tell(a, message) {
    if (this.alive(a)) this.send(a.link.id, { ...message, call: a.call })?.catch?.(() => {}); // what gets lost is asked for again
  }

  /** Both sides know each other now: put the microphone on, and try every way there is. */
  async settle(a) {
    a.ready = true;
    this.feed(a.link);
    await this.ways(a);
    if (!this.relay) return;
    const port = await this.relay.open(a.link.id).catch(() => null);
    if (!port || !this.alive(a)) return;
    // To WebRTC the way over the game server is a neighbour on this very phone. It comes last, after every direct way.
    const sdpMid = a.pc.getTransceivers()[0]?.mid ?? '0';
    for (const [host, any] of [['127.0.0.1', '0.0.0.0'], ['::1', '::']]) {
      const candidate = `candidate:77 1 udp 255 ${host} ${port} typ relay raddr ${any} rport 9`;
      await a.pc.addIceCandidate(new this.rtc.RTCIceCandidate({ candidate, sdpMid, sdpMLineIndex: 0 })).catch(() => {});
    }
  }

  async ways(a) {
    for (const c of a.ice.splice(0)) await a.pc.addIceCandidate(new this.rtc.RTCIceCandidate(c)).catch(() => {});
  }

  heard = (id) => (this.track && (this.to === null || this.to === id) ? this.track : null);

  feed(link) {
    const { a } = link;
    if (!a?.ready || !a.sender) return;
    this.step(a, async () => {
      const track = this.heard(link.id);
      if (a.fed === track) return;
      a.fed = track;
      link.spokeAt = 0;
      await put(a.sender, track, link.quality.rate);
    });
  }

  hangUp(link) {
    const { a } = link;
    link.a = null;
    if (!a) return;
    try { a.pc.close(); } catch { /* it was closed already */ }
    this.onGone(link.id);
  }

  forget(id) {
    const link = this.links.get(id);
    this.hangUp(link);
    this.links.delete(id);
    this.relay?.close(id);
  }

  /* ---------- twice a second: what is heard. Once a second: is every connection all right? */

  beat() {
    if (this.beats++ % 2 === 0) this.tick();
    else for (const link of this.links.values()) if (this.open(link)) this.check(link);
    // Who is speaking may have changed without anything else happening.
    const now = [...this.loud.keys()].filter(this.speaks).join();
    if (now !== this.wasLoud) {
      this.wasLoud = now;
      this.onChange();
    }
  }

  tick() {
    const t = Date.now();
    for (const link of this.links.values()) {
      if (this.open(link)) this.check(link);
      else if (link.online) {
        const late = t - link.began > PATIENCE[Math.min(Math.max(link.tries, 1), PATIENCE.length) - 1];
        if (late || (link.lostAt && t - link.lostAt > LOST)) this.call(link);
      }
    }
  }

  /** Does the sound that should be flowing really flow? */
  async check(link) {
    const { a } = link;
    const hears = this.talkers.has(link.id);
    const speaks = !!this.heard(link.id);
    if (link.checking || !(hears || speaks)) {
      if (!link.checking) Object.assign(link, { heardAt: 0, spokeAt: 0, level: 0 });
      return;
    }
    link.checking = true;
    try {
      const stats = await a.pc.getStats();
      if (!this.alive(a)) return;
      let got = 0;
      let out = 0;
      let level = 0;
      let mine = 0;
      let report = null;
      stats.forEach((r) => {
        if ((r.kind ?? r.mediaType) !== 'audio') return;
        if (r.type === 'inbound-rtp') {
          got += r.packetsReceived ?? 0;
          level = Math.max(level, r.audioLevel ?? 0);
        } else if (r.type === 'outbound-rtp') out += r.packetsSent ?? 0;
        else if (r.type === 'media-source') mine = Math.max(mine, r.audioLevel ?? 0);
        else if (r.type === 'remote-inbound-rtp') report = { id: r.timestamp, lost: r.fractionLost ?? 0, delay: r.roundTripTime ?? 0 };
      });
      const t = Date.now();
      if (hears && level > LOUD) this.loud.set(link.id, t);
      if (speaks && mine > LOUD) this.loud.set(this.me, t);
      if (speaks && report && report.id !== link.reported) {
        link.reported = report.id;
        if (link.quality.report(report)) await limit(a.sender, link.quality.rate);
        if (!this.alive(a)) return;
      }
      if (got > link.got) link.stalls = 0;
      if (!hears || got > link.got || !link.heardAt) link.heardAt = t;
      if (!speaks || out > link.out || !link.spokeAt) link.spokeAt = t;
      Object.assign(link, { got, out, level });
      const patience = STILL * 2 ** Math.min(link.stalls, 3);
      if (t - link.spokeAt > STILL && !a.again) {
        // The microphone didn't get through to this connection. Once more; if that doesn't help, a new connection.
        a.again = true;
        a.fed = undefined;
        this.feed(link);
      } else if (t - link.spokeAt > patience || t - link.heardAt > patience) {
        link.stalls += 1;
        this.call(link);
      }
    } catch { /* it has just been closed */ } finally {
      link.checking = false;
    }
  }
}
