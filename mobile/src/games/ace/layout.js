import { suitOf } from './local/deck';

export const TITLE = 44; // the title bar, which lies over the felt
export const RATIO = 1.5; // a card is this much higher than it is wide
const EDGE = 9;
const LABEL = 17; // the name under a card on the table

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const box = (x, y, w, h) => ({ x, y, w, h });
export const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

// How many of the others sit on the left, at the top and on the right.
const WIDE = [null, [0, 1, 0], [1, 0, 1], [1, 1, 1], [1, 2, 1], [1, 3, 1], [2, 2, 2], [2, 3, 2]];
const TALL = [null, [0, 1, 0], [1, 0, 1], [1, 1, 1], [2, 0, 2], [2, 1, 2], [3, 0, 3], [3, 1, 3]];

/**
 * Where everything on the table goes, for any screen and up to seven others. You are at the bottom and
 * the others sit round the edges, clockwise from you: up the left side, across the top, down the right.
 *   me      your name, your mic and your penalty cards;  hand  your cards (see handPlaces)
 *   say     what is happening: whose turn it is, and the clock
 *   trick   the cards that are played (see trickPlaces)
 *   waste   the cards that are out
 * Cards fly between these places, so they are worked out here rather than left to the layout engine.
 */
export function tableLayout(W, H, { others }) {
  const wide = W > H * 1.15;
  const [sides, top] = (wide ? WIDE : TALL)[others];
  let me, hand, middle, column, row;

  if (wide) {
    const roomy = H >= 560; // then the top row goes below the title bar instead of into it
    const handH = clamp(H * 0.36, 112, 250);
    const handY = H - handH;
    const meW = clamp(W * 0.175, 128, 230);
    me = box(EDGE, handY + 5, meW, handH - EDGE - 5);
    hand = box(EDGE + meW + 10, handY, W - EDGE * 2 - meW - 10, handH - 5);

    const topH = roomy ? 74 : 54;
    const topY = roomy ? TITLE + 8 : 4;
    const colW = clamp(W * 0.155, 108, 200);
    const from = top ? topY + topH + 5 : TITLE + 6;
    const each = (handY - 5 - from) / Math.max(1, sides);
    const h = clamp(each - 8, 52, 96);
    column = (right, i) => box(right ? W - EDGE - colW : EDGE, from + each * i + (each - h) / 2, colW, h);

    const x0 = roomy ? EDGE : EDGE + 36 + 6 + clamp(W * 0.15, 96, 150) + 8;
    const x1 = roomy ? W - EDGE : W - EDGE - 36 * 3 - 12 - 8;
    const topW = Math.min(roomy ? 230 : 196, (x1 - x0 - 8 * (top - 1)) / Math.max(1, top));
    const all = topW * top + 8 * (top - 1);
    const start = clamp((W - all) / 2, x0, x1 - all);
    row = (i) => box(start + (topW + 8) * i, topY, topW, topH);

    const y = top ? topY + topH + 6 : TITLE + 4;
    const left = sides ? EDGE + colW + 12 : EDGE + 4;
    middle = box(left, y, W - left * 2, handY - 4 - y);
  } else {
    const handH = clamp(H * 0.265, 146, 330);
    const meH = 46;
    hand = box(EDGE, H - handH, W - EDGE * 2, handH - 5);
    me = box(EDGE, H - handH - meH, W - EDGE * 2, meH);

    const barH = top ? 54 : 0;
    const colW = clamp((W - EDGE * 2 - 10) / 2, 120, 260);
    const each = clamp(H * 0.082, 58, 96);
    row = () => box((W - Math.min(W * 0.72, 320)) / 2, TITLE + 5, Math.min(W * 0.72, 320), barH - 4);
    column = (right, i) => box(right ? W - EDGE - colW : EDGE, TITLE + 5 + barH + each * i + 3, colW, each - 7);
    const y = TITLE + 5 + barH + each * sides + 4;
    middle = box(EDGE + 2, y, W - EDGE * 2 - 4, me.y - 6 - y);
  }

  const seats = [
    ...Array.from({ length: sides }, (_, i) => column(false, sides - 1 - i)),
    ...Array.from({ length: top }, (_, i) => row(i)),
    ...Array.from({ length: sides }, (_, i) => column(true, i)),
  ];

  // In the middle: what is happening on top, the cards under it, and the cards that are out on the
  // right. With a lot of height those move up beside the words, and the cards get the whole width.
  const high = middle.h >= 240 && middle.h > middle.w * 0.5;
  let say, trick, waste;
  if (high) {
    const small = clamp(middle.w * 0.155, 46, 96);
    const band = small * RATIO + 32;
    const sayW = Math.min(middle.w - (small + 22) * 2, 470);
    waste = box(middle.x + middle.w - 8 - small, middle.y + 17, small, small * RATIO);
    say = box(middle.x + (middle.w - sayW) / 2, middle.y + (band - 86) / 2, sayW, 86);
    trick = box(middle.x, middle.y + band + 4, middle.w, middle.h - band - 4);
  } else {
    const sayH = clamp(middle.h * 0.27, 40, 74);
    const sayW = Math.min(middle.w, 440);
    say = box(middle.x + (middle.w - sayW) / 2, middle.y, sayW, sayH);
    const body = box(middle.x, middle.y + sayH + 4, middle.w, middle.h - sayH - 4);
    const small = Math.min(clamp((body.h - 34) / RATIO, 26, 92), middle.w * 0.15);
    waste = box(body.x + body.w - 6 - small, body.y + (body.h - small * RATIO - 30) / 2 + 15, small, small * RATIO);
    const aside = small + 22; // as much on the left, so that the cards stay in the middle
    trick = box(body.x + aside, body.y, body.w - aside * 2, body.h);
  }
  return { wide, seats, me, hand, middle, say, trick, waste };
}

/** Where the cards of one turn round the table lie: `total` places in a row, in the order they are played. */
export function trickPlaces(rect, total) {
  const h = rect.h - LABEL;
  const apart = (rect.w - 12 * (total - 1)) / total; // side by side, if they don't get too small that way
  const w = Math.min(h / RATIO, rect.w / (1 + 0.3 * (total - 1)), Math.max(84, apart), 150);
  const step = total > 1 ? Math.min(w + 12, (rect.w - w) / (total - 1)) : 0;
  const x = rect.x + (rect.w - w - step * (total - 1)) / 2;
  const y = rect.y + (h - w * RATIO) / 2;
  return { w, step, label: y + w * RATIO + 2, at: (i) => box(x + step * i, y, w, w * RATIO) };
}

const STRIP = 0.262; // this much of a card has to show so that its corner can be read
const SHOWN = 0.4; // how much of a row shows above the next one

/**
 * Where the cards of a hand lie: side by side if there is room, then one over the other, then in two or
 * three rows. Cards of one suit stay together, with a little space before the next suit.
 */
export function handPlaces(rect, cards) {
  if (!cards.length) return [];
  const lift = clamp(rect.h * 0.1, 9, 20); // room above, for the cards that can be played
  let best = null;
  for (let rows = 1; rows <= 3; rows++) {
    const lines = split(cards, rows);
    const most = Math.max(...lines.map((line) => line.length));
    // As large as the height allows, but so that the corner of every card can be seen.
    const w = Math.min((rect.h - lift) / (1 + SHOWN * (rows - 1)) / RATIO, rect.w * 0.3, 140, rect.w / (1 + STRIP * (most - 1) + 0.1));
    const strip = Math.min(...lines.map((line) => spacing(line, w, rect.w).step));
    const good = Math.min(w / 62, strip / 22); // large enough to read, wide enough to tap
    if (!best || good > best.good + 0.02) best = { good, w, lines };
    if (good >= 1) break;
  }
  const { w, lines } = best;
  const down = w * RATIO * SHOWN;
  const y0 = rect.y + rect.h - w * RATIO - down * (lines.length - 1);
  return lines.flatMap((line, r) => {
    const { step, gap, width } = spacing(line, w, rect.w);
    let x = rect.x + (rect.w - width) / 2;
    return line.map((card, i) => {
      if (i) x += step + (suitOf(card) !== suitOf(line[i - 1]) ? gap : 0);
      return { card, x, y: y0 + down * r, w };
    });
  });
}

function spacing(line, w, room) {
  const breaks = line.filter((card, i) => i && suitOf(card) !== suitOf(line[i - 1])).length;
  const n = line.length;
  if (n < 2) return { step: w, gap: 0, width: w };
  const gap = Math.min(w * 0.16, ((room - w) * 0.09) / Math.max(1, breaks));
  const step = Math.min(w * 0.62, (room - w - gap * breaks) / (n - 1));
  return { step, gap, width: w + step * (n - 1) + gap * breaks };
}

/** Into rows of about the same length, between two suits where that comes close enough. */
function split(cards, rows) {
  const lines = [];
  let from = 0;
  for (let r = rows; r > 1; r--) {
    const ideal = from + (cards.length - from) / r;
    let cut = Math.round(ideal);
    for (let i = from + 1; i < cards.length; i++) {
      if (suitOf(cards[i]) !== suitOf(cards[i - 1]) && Math.abs(i - ideal) <= Math.max(1.5, (cards.length / rows) * 0.16) && Math.abs(i - ideal) < Math.abs(cut - ideal) + 2) cut = i;
    }
    lines.push(cards.slice(from, cut));
    from = cut;
  }
  lines.push(cards.slice(from));
  return lines.filter((line) => line.length);
}
