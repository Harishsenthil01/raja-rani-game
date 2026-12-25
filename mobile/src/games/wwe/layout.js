import { widthOf } from '../../lib/measure';
import { FONTS } from '../../lib/type';
import { RATIO } from './Card';

export const TITLE = 48; // the title bar, which lies over the table
export const LINE = 44; // the line at the bottom: you, your mic and your cards
const PAD = 10;
const NAME = 19; // a player's name under their picture, or over their card in the middle
const ROPE = 18; // how far the ropes reach into the ring
export const WIN = 1.06; // how much the winning card grows

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const box = (x, y, w, h) => ({ x, y, w, h });
export const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** About how wide a name is, so that a card can lie right beside it. */
const nameWidth = (name, size) => widthOf(name, FONTS.uiBold) * size;

/**
 * A place in one line, for the title bar and for you at the bottom: picture, name, cards and their
 * number close together, and the whole group in the centre. `mic`: the room your mic takes after it.
 * `most`: how wide it may all be. A name that doesn't fit in there is `cut`.
 */
function lineup(W, { y, h, face, name, size, most, mic = 0 }) {
  const pw = h / RATIO;
  const after = mic && mic + 14;
  const rest = face + 2 + 5 + pw + 11 + 32; // the last one is the number of cards
  const wish = nameWidth(name, size) + 14;
  const label = Math.min(wish, most - rest - after, 190);
  const cut = label < wish;
  const own = rest + label;
  const x = (W - own - after) / 2;
  const slack = cut ? 0 : 30; // the width of a name is a guess, and may come out a little short
  const pile = box(x + face + 2 + label + 5, y, pw, h);
  return {
    face: { size: face },
    text: box(x - slack, y, face + 2 + label + slack, h), // picture and name, pushed up against the cards
    pile,
    count: { x: pile.x + pw + 27, y: y + h / 2 },
    spot: box(x - 8, y - 2, own + 16, h + 4),
    mic: { x: x + own + 14, y, h },
    cut,
  };
}

/** One opponent's place: picture and pile of cards side by side, the pile always nearest the middle. */
function seat(area, side) {
  const { x, y, w, h } = area;
  const size = clamp(Math.min(h * 0.44, w * 0.38), 34, 54);
  const ph = Math.min(h - NAME - 5, 88, (w - size - 8) * RATIO);
  const pw = ph / RATIO;
  const top = y + (h - ph - NAME - 5) / 2;
  const across = size + 8 + pw;
  const left = side === 'left' ? x : side === 'right' ? x + w - across : x + (w - across) / 2;
  const flip = side === 'right';
  return {
    side,
    spot: box(left - 8, top - 8, across + 16, ph + NAME + 17), // the whole place, for the light that goes round
    face: { x: flip ? left + pw + 8 : left, y: top + (ph - size) / 2, size },
    pile: box(flip ? left : left + size + 8, top, pw, ph),
    name: { x, y: top + ph + 5, w },
    count: { x: flip ? left + 6 : left + size + 8 + pw - 4, y: top + 4 },
  };
}

/**
 * Where everything on the table goes, for any screen and up to seven opponents. You are at the
 * bottom and the others sit round the edges, clockwise from you: up the left side, across the top,
 * down the right side. The middle belongs to the cards in play:
 *   banner   what is happening, whose turn it is and the clock
 *   caller   the card of whoever is choosing, face down
 *   open     the same, face up and large enough to read (with the "Open cards" rule)
 *   big      your card on your turn, large enough to tap a stat
 *   hand     your card while someone else chooses
 *   area     where all the cards meet to be compared (see `spread`)
 * Cards fly between these places, so they are worked out here rather than left to the layout engine.
 * `names` are the opponents' in that order, `me` is yours, and `mic` says whether you have one here.
 * `strip`: how much wider than high your card may be while somebody else chooses.
 */
export function tableLayout(W, H, { names, me, mic, strip = 4.1 }) {
  const opponents = names.length;
  const wide = W > H * 1.15;
  const side = Math.floor(opponents / 2); // how many on each side
  const top = opponents % 2 === 1; // the odd one out sits at the top
  const y1 = H - LINE - 3;
  let ring, banner, caller, open, hand, big, area, seats, columns;

  if (wide) {
    const topH = top ? clamp(H * 0.12, 44, 58) : 0;
    const y0 = Math.max(TITLE, topH + 5);
    const seatW = clamp(W * 0.155, 100, 176);
    const x = side ? seatW + 18 : Math.max(PAD, (W - 780) / 2);
    ring = box(x, y0, W - x * 2, y1 - y0);
    const bw = Math.min(ring.w - 16, 460);
    banner = box(ring.x + (ring.w - bw) / 2, y0 + 14, bw, clamp(H * 0.135, 48, 64));
    const y = banner.y + banner.h + 5;
    const hh = clamp((y1 - y) * 0.4, 84, 150);
    const hw = Math.min(ring.w - 20, hh * strip);
    hand = box(ring.x + (ring.w - hw) / 2, y1 - 6 - hh, hw, hh);
    const ch = hand.y - 7 - y;
    caller = box(ring.x + (ring.w - ch / RATIO) / 2, y, ch / RATIO, ch);
    const ow = Math.min(ring.w - 20, ch * 3.8);
    open = box(ring.x + (ring.w - ow) / 2, y, ow, ch);
    const bh = y1 - 6 - y;
    const w = Math.min(ring.w - 18, bh * 2.35, 760);
    big = box(ring.x + (ring.w - w) / 2, y, w, bh);
    area = box(ring.x + ROPE, y, ring.w - ROPE * 2, bh - 5);
    const tall = H - TITLE - 4;
    const cell = tall / Math.max(1, side);
    const sh = Math.min(cell - 5, 128);
    columns = (right, row) => box(right ? W - seatW - 10 : 10, TITLE + cell * row + (cell - sh) / 2, seatW, sh);
    seats = top ? { side: 'bar', ...lineup(W, { y: 4, h: topH - 3, face: Math.min(topH - 6, 44), name: names[side], size: 13, most: W - 320 }) } : null;
  } else {
    const y0 = TITLE + 4;
    const seatW = clamp(W * 0.27, 90, 170);
    const seatH = clamp(H * 0.115, 82, 130);
    const x = side ? seatW + 12 : PAD;
    const mid = Math.min(W - x * 2, 480);
    const topH = top ? seatH + 2 : 0;
    banner = box((W - mid) / 2, y0 + topH, mid, H < 700 ? 56 : 66);
    const cy = banner.y + banner.h + 7;
    const ch = clamp(y0 + side * seatH - cy, H < 700 ? 92 : 118, 210);
    caller = box((W - ch / RATIO) / 2, cy, ch / RATIO, ch);
    open = caller;
    const y = Math.max(y0 + side * seatH, cy + ch) + 8;
    ring = box(6, y, W - 12, y1 - y);
    area = box(12, y + 6, W - 24, ring.h - 12);
    // Your card is upright where there is height for it, and split in two where there isn't.
    const split = area.w > area.h * 0.92;
    const h = split ? Math.min(area.h, area.w * 0.8) : Math.min(area.h, area.w * 0.98 * RATIO, 640);
    const w = split ? Math.min(area.w, h * 2.35) : Math.min(area.w, h / 1.32, 430);
    big = box((W - w) / 2, area.y + (area.h - h) / 2, w, h);
    hand = big;
    columns = (right, row) => box(right ? W - seatW - 9 : 9, y0 + seatH * row, seatW, seatH - 5);
    seats = top ? seat(box((W - seatW) / 2, y0 - 2, seatW, seatH - 5), 'top') : null;
  }

  // Tied cards wait beside the banner where there is room, inside it if not, or on top of the caller's place.
  const beside = wide && ring.w - banner.w > 190;
  const slim = banner.w < 240; // upright on a phone, with players on both sides of the banner
  const line = (room) => lineup(W, { y: H - LINE + 5, h: LINE - 9, face: 30, name: me, size: 14, most: wide ? ring.w : W - 16, mic: room });
  const full = line(mic ? 136 : 0);
  const compact = Boolean(mic) && full.cut; // the name goes before the word "Everyone" beside the mic
  return {
    wide, slim, ring, banner, caller, open, hand, big, area,
    seats: [
      ...Array.from({ length: side }, (_, i) => seat(columns(false, side - 1 - i), 'left')),
      ...(top ? [seats] : []),
      ...Array.from({ length: side }, (_, i) => seat(columns(true, i), 'right')),
    ],
    me: compact ? { ...line(94), compact } : full,
    // Where the deck is shuffled, and where tied cards wait.
    deck: centre(area),
    pot: beside ? box(ring.x + ring.w - 92, banner.y + 5, 84, 38) : slim ? box((W - 84) / 2, caller.y + 5, 84, 38) : box(banner.x + banner.w - 88, banner.y + (banner.h - 38) / 2, 84, 38),
    potInside: !beside && !slim,
  };
}

/**
 * Where the cards lie to be compared: the caller's in the centre, the others on both sides of it,
 * as large as the space allows. `left` and `right` say how many lie on each side.
 */
export function spread(area, left, right) {
  const most = Math.max(left, right, 1);
  const cw = Math.min((area.h - (NAME + 4) * WIN) / RATIO / WIN, area.w * 0.27, 200); // with room to grow if it wins
  const ch = cw * RATIO;
  const sideW = (area.w - cw) / 2 - 12;
  let best = null;
  for (let cols = 1; cols <= Math.min(4, most); cols++) {
    const rows = Math.ceil(most / cols);
    const w = Math.min((sideW - 8 * (cols - 1)) / cols, (area.h / rows - NAME - 8) / 1.24, cw);
    if (!best || w > best.w * 1.04) best = { cols, rows, w };
  }
  const { cols, rows, w } = best;
  const h = Math.min(w * RATIO, area.h / rows - NAME - 8);
  const lay = (count, x) => {
    const used = Math.ceil(count / cols);
    const tall = used * (h + NAME) + (used - 1) * 8;
    return Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, count - row * cols);
      return box(x + (sideW - inRow * w - (inRow - 1) * 8) / 2 + (i % cols) * (w + 8), area.y + (area.h - tall) / 2 + row * (h + NAME + 8) + NAME, w, h);
    });
  };
  return {
    centre: box(area.x + (area.w - cw) / 2, area.y + (area.h - ch - NAME) / 2 + NAME, cw, ch),
    left: lay(left, area.x),
    right: lay(right, area.x + area.w - sideW),
  };
}
