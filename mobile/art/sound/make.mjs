/**
 * Makes every sound and tune of the app from nothing but numbers, so there is nothing to license:
 *
 *   node mobile/art/sound/make.mjs        writes mobile/assets/sound/*.wav (sounds) and *.m4a (tunes; needs macOS's afconvert)
 *
 * Tunes are loops: whatever still rings at the end is laid over the beginning, so they go round without a seam.
 * Notes are MIDI numbers (60 = middle C), times are beats.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const TAU = Math.PI * 2;
const OUT = fileURLToPath(new URL('../../assets/sound/', import.meta.url));
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
let seed = 7;
const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 31 - 1; }; // the same files every time

/* ---------- instruments: each gives the samples of one note */
const make = (seconds, f) => {
  const n = Math.round(seconds * SR);
  const end = Math.min(n, Math.round(0.012 * SR));
  return Float64Array.from({ length: n }, (_, i) => f(i / SR) * Math.min(1, (n - i) / end));
};
const rise = (t, a = 0.003) => Math.min(1, t / a);
const marimba = (note, seconds = 1.1) => { const f = hz(note); return make(seconds, (t) => rise(t, 0.002) * (Math.sin(TAU * f * t) * Math.exp(-t * 5.5) + 0.25 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 20) + 0.06 * Math.sin(TAU * f * 9.4 * t) * Math.exp(-t * 48))); };
const chip = (note, seconds, partials = 6) => { const f = hz(note); return make(seconds + 0.09, (t) => { let v = 0; for (let k = 1; k <= partials && k * f < 9000; k++) v += (Math.sin(k * Math.PI * 0.25) / (k * (1 + k * 0.22))) * Math.cos(TAU * k * f * t); return rise(t, 0.006) * (0.45 + 0.55 * Math.exp(-t * 7)) * (t > seconds ? Math.exp(-(t - seconds) * 45) : 1) * v; }); };
const bass = (note, seconds) => { const f = hz(note); return make(seconds + 0.06, (t) => rise(t, 0.006) * Math.exp(-t * 2.4) * (Math.sin(TAU * f * t) + 0.38 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 4) + 0.14 * Math.sin(TAU * 3 * f * t) * Math.exp(-t * 8))); };
const epiano = (note, seconds) => { const f = hz(note); return make(seconds + 0.25, (t) => rise(t, 0.004) * (t > seconds ? Math.exp(-(t - seconds) * 14) : 1) * (Math.exp(-t * 1.7) * Math.sin(TAU * f * t + 1.1 * Math.exp(-t * 3.2) * Math.sin(TAU * f * t)) + 0.05 * Math.sin(TAU * f * 14 * t) * Math.exp(-t * 16))); };
/** A string plucked near its end; the high partials die first. */
const pluck = (note, seconds, { soft = 2.1, ring = 1 } = {}) => { const f = hz(note); const parts = Array.from({ length: 14 }, (_, i) => i + 1).filter((k) => k * f < 10000).map((k) => [k, Math.sin(k * Math.PI * 0.18) / k ** (soft - 0.6)]); return make(seconds, (t) => rise(t, 0.0025) * parts.reduce((v, [k, a]) => v + a * Math.sin(TAU * k * f * (1 + 0.00006 * k * k) * t) * Math.exp((-t * (1.5 + 0.75 * k)) / ring), 0)); };
const power = (note, seconds) => { const f = hz(note); let low = 0; return make(seconds, (t) => { const saw = (x) => 2 * ((x * t) % 1) - 1; const raw = Math.tanh(1.5 * (saw(f) + 0.75 * saw(f * 1.498) + 0.4 * saw(f * 2.003))); low += (raw - low) * 0.13; return rise(t, 0.004) * Math.exp(-t * 3.2) * low; }); };
const kick = () => make(0.32, (t) => Math.sin(TAU * (46 * t + 5.2 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11) + 0.1 * noise() * Math.exp(-t * 300));
const high = (seconds, decay, cut) => { let last = 0; let out = 0; return make(seconds, (t) => { const x = noise(); out = cut * (out + x - last); last = x; return out * Math.exp(-t * decay); }); };
const hat = (open = false) => high(open ? 0.22 : 0.05, open ? 20 : 95, 0.55);
const snare = () => { const n = high(0.2, 24, 0.75); const b = make(0.2, (t) => Math.sin(TAU * 185 * t) * Math.exp(-t * 26)); return n.map((v, i) => 0.6 * v + 0.6 * b[i]); };
const clap = () => { const n = high(0.16, 1, 0.7); return n.map((v, i) => { const t = i / SR; return v * (Math.exp(-t * 170) + (t > 0.011 ? Math.exp(-(t - 0.011) * 170) : 0) + (t > 0.022 ? Math.exp(-(t - 0.022) * 34) : 0)) * 0.7; }); };
const na = () => make(0.3, (t) => rise(t, 0.001) * (Math.sin(TAU * 392 * t) * Math.exp(-t * 17) + 0.5 * Math.sin(TAU * 784 * t) * Math.exp(-t * 26) + 0.12 * noise() * Math.exp(-t * 260)));
const ge = () => make(0.42, (t) => rise(t, 0.003) * Math.sin(TAU * (98 * t - 3.1 * (1 - Math.exp(-t * 7)) * 0.4)) * Math.exp(-t * 8.5));

/* ---------- a tune: notes on a loop, a little room around them, and an even loudness */
class Tune {
  constructor(bpm, beats) {
    this.beat = 60 / bpm;
    this.n = Math.round(beats * this.beat * SR);
    this.data = new Float64Array(this.n);
  }

  add(at, wave, gain) {
    const from = Math.round(at * this.beat * SR);
    for (let i = 0; i < wave.length; i++) this.data[(from + i) % this.n] += wave[i] * gain;
  }

  /** `line`: [note or null for a rest, length in beats, …] */
  line(at, notes, play, gain) {
    let t = at;
    for (let i = 0; i < notes.length; i += 2) {
      if (notes[i] !== null) this.add(t, play(notes[i], notes[i + 1] * this.beat), gain);
      t += notes[i + 1];
    }
  }

  finish({ wet = 0.14, top = 0.55, loud = 0.085 } = {}) {
    let x = this.data;
    const combs = [1557, 1617, 1491, 1422].map((d) => ({ d, buf: new Float64Array(d), i: 0, low: 0 }));
    const room = new Float64Array(this.n);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < this.n; i++) { // the second time round the room already rings
      let sum = 0;
      for (const c of combs) { const y = c.buf[c.i]; c.low += (y - c.low) * 0.45; c.buf[c.i] = x[i] + c.low * 0.76; c.i = (c.i + 1) % c.d; sum += y; }
      room[i] = sum / 4;
    }
    let low = 0;
    x = x.map((v, i) => v * (1 - wet) + room[i] * wet);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < this.n; i++) { low += (x[i] - low) * top; if (pass) room[i] = low; }
    const rms = Math.sqrt(room.reduce((a, v) => a + v * v, 0) / this.n);
    return room.map((v) => Math.tanh((v * loud) / rms * 1.15) / 1.15);
  }
}
const chords = (tune, list, play) => list.forEach((chord, bar) => play(bar * 4, chord, bar));

const TUNES = {
  // The dashboard: an old game console in a good mood. C, A minor, F, G
  retro() {
    const t = new Tune(104, 32);
    chords(t, [[60, 64, 67, 72], [57, 60, 64, 69], [57, 60, 65, 69], [59, 62, 67, 71], [60, 64, 67, 72], [59, 64, 67, 71], [57, 60, 65, 69], [59, 62, 67, 71]], (at, c, bar) => {
      [0, 1, 2, 3, 2, 1, 2, 1].forEach((i, k) => t.add(at + k / 2, chip(c[i], 0.17, 4), k % 2 ? 0.13 : 0.17));
      const root = [36, 33, 41, 43, 36, 40, 41, 43][bar];
      [[0, root], [1.5, root], [2, root + 7 > 48 ? root - 5 : root + 7], [3, root]].forEach(([b, n]) => t.add(at + b, bass(n + 12, 0.32), 0.42));
      [0, 2].forEach((b) => t.add(at + b, kick(), 0.5));
      [1, 3].forEach((b) => t.add(at + b, snare(), 0.12));
      for (let k = 0; k < 8; k++) t.add(at + k / 2, hat(), k % 2 ? 0.05 : 0.08);
    });
    t.line(16, [76, 1.5, 74, 0.5, 72, 1, 67, 1, 71, 1.5, 72, 0.5, 74, 2, 72, 1, 69, 1, 72, 1, 77, 1, 74, 1.5, 71, 0.5, 67, 2], (n, s) => chip(n, s * 0.86, 5), 0.3);
    return t.finish({ wet: 0.12, top: 0.42 });
  },
  // Raja Rani: a plucked string in raga Mohanam over a drone, with a tabla. Sa = D
  'raja-rani'() {
    const t = new Tune(84, 32);
    for (let b = 0; b < 32; b += 8) [57, 62, 62, 50].forEach((n, i) => t.add(b + i * 2, pluck(n, 5.5, { soft: 1.9, ring: 3.4 }), n === 50 ? 0.2 : 0.13));
    t.line(0, [
      62, 1, 64, 0.5, 66, 0.5, 69, 1, 66, 1, 64, 1, 62, 1, 59, 1, 62, 1, 66, 0.5, 69, 0.5, 71, 1, 69, 1, 66, 1, 64, 0.5, 66, 0.5, 64, 1, 62, 2,
      69, 1, 71, 0.5, 74, 0.5, 76, 1, 74, 1, 71, 1, 69, 1, 71, 0.5, 74, 0.5, 71, 1, 69, 0.5, 66, 0.5, 69, 1, 66, 0.5, 64, 0.5, 66, 1, 64, 0.5, 62, 0.5, 59, 0.5, 64, 0.5, 62, 2,
    ], (n) => pluck(n + 12, 1.9, { soft: 2, ring: 1.35 }), 0.36);
    for (let bar = 0; bar < 8; bar++) {
      [[0, ge, 0.34], [0, na, 0.12], [0.5, na, 0.07], [1, na, 0.1], [1.5, ge, 0.16], [2, na, 0.13], [2.5, ge, 0.26], [3, na, 0.1], [3.5, na, 0.07], ...(bar % 4 === 3 ? [[3.25, na, 0.06], [3.75, na, 0.08]] : [])].forEach(([b, play, g]) => t.add(bar * 4 + b, play(), g));
    }
    return t.finish({ wet: 0.2, top: 0.5 });
  },
  // WWE Cards: the walk to the ring. Heavy strings in E minor and big drums
  wwe() {
    const t = new Tune(116, 32);
    [40, 40, 43, 45, 40, 40, 36, 38].forEach((root, bar) => {
      const at = bar * 4;
      for (let k = 0; k < 8; k++) t.add(at + k / 2, power(root, [0, 3, 6].includes(k) ? 0.42 : 0.17), [0, 3, 6].includes(k) ? 0.42 : 0.25);
      [0, 1.5, 2].forEach((b) => t.add(at + b, kick(), 0.8));
      [1, 3].forEach((b) => t.add(at + b, snare(), 0.36));
      for (let k = 0; k < 8; k++) t.add(at + k / 2, hat(k === 7), 0.07);
      if (bar % 4 === 3) [3, 3.25, 3.5, 3.75].forEach((b, i) => t.add(at + b, snare(), 0.14 + i * 0.05));
    });
    [[8, [67, 71, 74]], [12, [69, 73, 76]], [24, [64, 67, 72]], [28, [66, 69, 74]]].forEach(([b, c]) => c.forEach((n) => [0, 1.5].forEach((o) => t.add(b + o, chip(n, o ? 0.8 : 0.3, 8), 0.12))));
    return t.finish({ wet: 0.12, top: 0.4 });
  },
  // Paper Bingo: a toy marimba in G, with claps
  bingo() {
    const t = new Tune(116, 32);
    t.line(0, [
      74, 0.5, 71, 0.5, 67, 0.5, 71, 0.5, 74, 1, 79, 1, 76, 0.5, 72, 0.5, 67, 0.5, 72, 0.5, 76, 1, 72, 1, 74, 0.5, 78, 0.5, 81, 0.5, 78, 0.5, 74, 1, 69, 1, 71, 0.5, 74, 0.5, 79, 1, 74, 0.5, 71, 0.5, 67, 1,
      76, 0.5, 79, 0.5, 76, 0.5, 71, 0.5, 67, 1, 71, 1, 72, 0.5, 76, 0.5, 79, 0.5, 76, 0.5, 72, 1, 64, 1, 69, 0.5, 74, 0.5, 78, 0.5, 74, 0.5, 81, 1, 78, 1, 79, 1, 74, 0.5, 71, 0.5, 67, 2,
    ], (n) => marimba(n), 0.5);
    [[43, 50], [48, 55], [50, 57], [43, 50], [40, 47], [48, 55], [50, 57], [43, 50]].forEach(([one, five], bar) => {
      const at = bar * 4;
      t.add(at, pluck(one, 0.8, { soft: 2.3 }), 0.5);
      t.add(at + 2, pluck(five, 0.8, { soft: 2.3 }), 0.42);
      [1, 3].forEach((b) => { t.add(at + b, clap(), 0.11); [12, 16, 19].forEach((i) => t.add(at + b, marimba(one + i, 0.4), 0.07)); });
      for (let k = 0; k < 8; k++) t.add(at + k / 2, hat(), k % 2 ? 0.07 : 0.035);
    });
    return t.finish({ wet: 0.13, top: 0.5 });
  },
  // Ace in Cards: late evening in the card room. A walking bass and an electric piano, G minor to F
  ace() {
    const t = new Tune(92, 32);
    const swing = 2 / 3;
    [[43, 46, 50, 49], [48, 46, 43, 42], [41, 45, 48, 49], [50, 48, 45, 44], [43, 45, 46, 47], [48, 52, 43, 42], [41, 48, 45, 39], [38, 42, 45, 44]].forEach((walk, bar) => walk.forEach((n, b) => t.add(bar * 4 + b, bass(n, 0.56), 0.5)));
    chords(t, [[58, 62, 65, 69], [58, 62, 64, 69], [57, 60, 64, 67], [53, 57, 60, 64], [58, 62, 65, 69], [58, 62, 64, 69], [57, 60, 64, 67], [54, 60, 64]], (at, c, bar) => {
      c.forEach((n, i) => { t.add(at + i * 0.02, epiano(n, 1.1), 0.13); t.add(at + (bar % 2 ? 1 + swing : 2 + swing), epiano(n, 0.3), 0.1); });
      [0, 1, 1 + swing, 2, 3, 3 + swing].forEach((b) => t.add(at + b, hat(), 0.055));
      [1, 3].forEach((b) => t.add(at + b, high(0.16, 26, 0.35), 0.06));
    });
    t.line(8, [null, 1, 72, 1, 69, swing, 67, 1 + 1 / 3, null, 1, 65, 2, 64, 1], (n, s) => epiano(n, s), 0.24);
    t.line(24, [null, 1, 76, 1, 72, swing, 69, 1 + 1 / 3, null, 1, 66, 1, 69, 2], (n, s) => epiano(n, s), 0.24);
    return t.finish({ wet: 0.18, top: 0.4 });
  },
};

/* ---------- short sounds */
const together = (seconds, parts, peak) => {
  const out = new Float64Array(Math.round(seconds * SR));
  for (const [at, wave, gain] of parts) wave.forEach((v, i) => { const k = Math.round(at * SR) + i; if (k < out.length) out[k] += v * gain; });
  const top = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const end = Math.round(0.01 * SR);
  return out.map((v, i) => (v / top) * peak * Math.min(1, (out.length - i) / end));
};
/** Air: noise through a band that moves from one height to another. */
const swish = (seconds, from, to, shape = 1) => { let low = 0; let band = 0; return make(seconds, (t) => { const u = t / seconds; const f = 2 * Math.sin((Math.PI * (from + (to - from) * u)) / SR); low += f * band; band += f * (noise() - low - 0.9 * band); return band * Math.sin(Math.PI * u ** shape); }); };
const SOUNDS = {
  tap: () => together(0.06, [[0, make(0.06, (t) => rise(t, 0.0008) * Math.sin(TAU * (820 * t - 1800 * t * t)) * Math.exp(-t * 85)), 1]], 0.5),
  card: () => together(0.17, [[0, swish(0.12, 1500, 4600, 0.7), 1], [0.085, make(0.08, (t) => rise(t, 0.001) * Math.sin(TAU * 170 * t) * Math.exp(-t * 55)), 0.55]], 0.62),
  mark: () => together(0.3, [[0, swish(0.11, 2600, 3600), 1], [0.15, swish(0.13, 3500, 2400), 0.95]], 0.5),
  turn: () => together(0.75, [[0, marimba(76, 0.6), 0.8], [0.12, marimba(81, 0.62), 1]], 0.7),
  good: () => together(0.95, [[0, marimba(72, 0.7), 0.75], [0.075, marimba(76, 0.7), 0.85], [0.15, marimba(79, 0.78), 1]], 0.72),
  bad: () => together(0.55, [[0, epiano(55, 0.12), 1], [0.14, epiano(51, 0.2), 1]], 0.6),
  win: () => together(2.1, [...[60, 64, 67, 72, 76].flatMap((n, i) => [[i * 0.1, marimba(n + 12, 1), 0.6], [i * 0.1, chip(n, 0.12, 5), 0.5]]), ...[72, 76, 79, 84].map((n) => [0.52, marimba(n, 1.5), 0.55]), ...[60, 67, 72].map((n) => [0.52, epiano(n, 0.9), 0.4]), [0.52, high(0.9, 5, 0.25), 0.05]], 0.8),
};

/* ---------- files */
function wav(data) {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}
const report = (name, d) => {
  const peak = d.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const rms = Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
  const step = d.reduce((a, v, i) => Math.max(a, i ? Math.abs(v - d[i - 1]) : 0), 0);
  console.log(name.padEnd(10), `${(d.length / SR).toFixed(2)} s`, `peak ${peak.toFixed(2)}`, `loudness ${(20 * Math.log10(rms)).toFixed(1)} dB`, `seam ${Math.abs(d[0] - d.at(-1)).toFixed(3)} (largest step inside ${step.toFixed(3)})`);
};
const temp = mkdtempSync(join(tmpdir(), 'retro-sound-'));
for (const [name, play] of Object.entries(SOUNDS)) { const d = play(); report(name, d); writeFileSync(join(OUT, `${name}.wav`), wav(d)); }
for (const [name, play] of Object.entries(TUNES)) {
  const d = play();
  report(name, d);
  writeFileSync(join(temp, 'tune.wav'), wav(d));
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', join(temp, 'tune.wav'), join(OUT, `tune-${name}.m4a`)]);
}
rmSync(temp, { recursive: true });
