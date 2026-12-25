// A small pixel canvas and PNG writer, so the logo needs no drawing program and no packages.
import { deflateSync } from 'node:zlib';

export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

export class Art {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  a(x, y) { return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  /** Paint one pixel over what is there. `c` is '#rrggbb' or [r, g, b]. */
  set(x, y, c, alpha = 1) {
    if (!this.in(x, y) || alpha <= 0) return;
    const p = typeof c === 'string' ? rgb(c) : c;
    const i = (y * this.w + x) * 4, d = this.d;
    const under = d[i + 3] / 255, out = alpha + under * (1 - alpha);
    for (let k = 0; k < 3; k++) d[i + k] = Math.round((p[k] * alpha + d[i + k] * under * (1 - alpha)) / out);
    d[i + 3] = Math.round(out * 255);
  }
  rect(x, y, w, h, c, a) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); return this; }
  /** paint(x, y) gives a colour, [colour, alpha] or nothing. */
  each(paint) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = paint(x, y); if (Array.isArray(c) && typeof c[0] === 'string') this.set(x, y, c[0], c[1]); else if (c) this.set(x, y, c); } return this; }
  draw(o, dx = 0, dy = 0, alpha = 1) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const i = (y * o.w + x) * 4; if (o.d[i + 3]) this.set(x + dx, y + dy, [o.d[i], o.d[i + 1], o.d[i + 2]], (o.d[i + 3] / 255) * alpha); }
    return this;
  }
  /** The same picture with a line of `r` pixels round it. */
  outlined(c, r = 1) {
    const out = new Art(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let near = false;
      for (let j = -r; j <= r && !near; j++) for (let i = -r; i <= r && !near; i++) if (i * i + j * j <= r * r + 0.5 && this.a(x + i, y + j) > 128) near = true;
      if (near) out.set(x, y, c);
    }
    return out.draw(this);
  }
  silhouette(c) { const o = new Art(this.w, this.h); return o.each((x, y) => (this.a(x, y) > 128 ? c : null)); }
  /** The smallest box round everything painted. */
  box() {
    let l = this.w, t = this.h, r = -1, b = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.a(x, y)) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    return { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  }
  crop({ x, y, w, h }) { return new Art(w, h).draw(this, -x, -y); }
  /** Every pixel becomes n × n: sharp edges at any size. */
  up(n) {
    const o = new Art(this.w * n, this.h * n);
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const i = (Math.floor(y / n) * this.w + Math.floor(x / n)) * 4; o.d.set(this.d.subarray(i, i + 4), (y * o.w + x) * 4); }
    return o;
  }
  /** Smaller, by averaging whole areas. */
  down(w, h = w) {
    const o = new Art(w, h), sx = this.w / w, sy = this.h / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let v = y * sy; v < (y + 1) * sy; v = Math.floor(v) + 1) for (let u = x * sx; u < (x + 1) * sx; u = Math.floor(u) + 1) {
        const part = (Math.min(Math.floor(v) + 1, (y + 1) * sy) - v) * (Math.min(Math.floor(u) + 1, (x + 1) * sx) - u);
        const i = (Math.floor(v) * this.w + Math.floor(u)) * 4, al = this.d[i + 3] * part;
        r += this.d[i] * al; g += this.d[i + 1] * al; b += this.d[i + 2] * al; a += al; n += part;
      }
      if (a) o.d.set([r / a, g / a, b / a, a / n], (y * w + x) * 4);
    }
    return o;
  }
  /** `solid` leaves out the see-through channel, which app shops don't accept in an icon. */
  png(solid = false) {
    const n = solid ? 3 : 4, raw = Buffer.alloc((this.w * n + 1) * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) for (let k = 0; k < n; k++) raw[y * (this.w * n + 1) + 1 + x * n + k] = this.d[(y * this.w + x) * 4 + k];
    const head = Buffer.alloc(13);
    head.writeUInt32BE(this.w, 0); head.writeUInt32BE(this.h, 4); head[8] = 8; head[9] = solid ? 2 : 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  }
}
