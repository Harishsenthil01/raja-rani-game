export const TITLE = 46; // the title bar, which lies over the desk
export const ME = 38; // the line on your sheet with your name and your mic
const EDGE = 8;
const LETTERS = 0.98; // the row of letters over the numbers, in boxes

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const box = (x, y, w, h) => ({ x, y, w, h });
export const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The slips with the numbers that can be called: as large as `rect` allows. */
function slips(rect, count, cols) {
  const rows = Math.ceil(count / cols);
  const gap = 5;
  const w = (rect.w - gap * (cols - 1)) / cols;
  const h = (rect.h - gap * (rows - 1)) / rows;
  return { cols, rows, gap, w, h };
}
const bestSlips = (rect, count) => [5, 6, 7, 8, 9, 10, 11, 12, 13, 16].map((cols) => slips(rect, count, cols)).reduce((a, b) => (Math.min(b.w, b.h * 1.15) > Math.min(a.w, a.h * 1.15) + 0.5 ? b : a));

/** Where one number's slip lies. */
export function slipRect({ pad, slip }, n) {
  const i = n - 1;
  return box(pad.x + (i % slip.cols) * (slip.w + slip.gap), pad.y + Math.floor(i / slip.cols) * (slip.h + slip.gap), slip.w, slip.h);
}

/** Your sheet: how large its boxes can be in `area`, with the letters over them and your name below. */
function sheetIn(area, size, atTop) {
  const side = 13;
  const cell = Math.floor(Math.min((area.h - ME - 12) / (size + LETTERS), (area.w - side * 2) / size, 128));
  const w = cell * size + side * 2;
  const h = Math.round(cell * (size + LETTERS)) + ME + 12;
  const y = atTop ? area.y : area.y + (area.h - h) / 2;
  const x = area.x + (area.w - w) / 2;
  const gridY = y + 4 + cell * LETTERS;
  return { ...box(x, y, w, h), cell, letters: cell * LETTERS, grid: box(x + side, gridY, cell * size, cell * size), me: box(x + side - 5, gridY + cell * size + 6, cell * size + 10, ME) };
}

/**
 * Where everything on the desk goes, for any screen and up to seven others. You are at the bottom and
 * the others sit round the edges, clockwise from you: up the left side, across the top, down the right.
 *   note    the number that was called last, large
 *   say     what is happening, next to it: whose turn it is, and the clock
 *   sheet   your own sheet
 *   pad     the numbers that can be called (`slip`: the size of one)
 * Things fly between these places, so they are worked out here rather than left to the layout engine.
 */
export function tableLayout(W, H, { others, size, numbers }) {
  const wide = W > H * 1.15;
  const side = Math.floor(others / 2); // how many on each side
  const top = others % 2 === 1; // the odd one out sits at the top
  let seats, sheet, middle, pad, caption, slip;

  if (wide) {
    const seatW = clamp(W * 0.155, 100, 190);
    const barW = clamp(W * 0.33, 222, 320); // between the title and the buttons
    const y0 = TITLE + 2;
    const inner = Math.min(W - EDGE * 2 - (side ? (seatW + 14) * 2 : 0), 900);
    const h = Math.min(H - y0 - 5, 620);
    const area = box((W - inner) / 2, y0 + (H - y0 - 5 - h) / 2, inner, h);
    const share = 0.56 + (size - 5) * 0.014; // more boxes need a little more of a narrow desk
    sheet = sheetIn(box(area.x, area.y, Math.min(area.w * share, area.h * 1.05), area.h), size, true);
    const rest = Math.min(area.w - sheet.w - 14, 430);
    const left = (W - sheet.w - 14 - rest) / 2;
    const move = left - sheet.x;
    sheet = shift(sheet, move, (area.h - sheet.h) / 2);
    const rx = sheet.x + sheet.w + 14;
    const mh = clamp(sheet.h * 0.33, 92, 138);
    middle = box(rx, sheet.y, rest, mh);
    caption = box(rx, sheet.y + mh + 5, rest, 18);
    pad = box(rx, caption.y + 21, rest, sheet.y + sheet.h - caption.y - 21);
    slip = bestSlips(pad, numbers);
    const tall = (H - TITLE - 6) / Math.max(1, side);
    const sh = Math.min(tall - 14, 82);
    const column = (right, row) => box(right ? W - seatW - EDGE : EDGE, TITLE + 2 + tall * row + (tall - sh) / 2, seatW, sh);
    seats = place(side, column, top && { ...box((W - barW) / 2, 3, barW, TITLE - 7), bar: true });
  } else {
    const seatW = clamp(W * 0.285, 98, 190);
    const barH = top ? 46 : 0;
    const barW = Math.min(W * 0.76, 330);
    const small = H < 760;
    const seatH = side ? clamp((H * 0.3 - barH) / side, small ? 62 : 72, 96) : 0;
    const ring = Math.max(side * seatH, side ? (small ? 142 : 172) : small ? 92 : 104); // a note, and what is said under it
    const y0 = TITLE + 3 + barH;
    const mw = Math.min(W - (side ? seatW + EDGE + 8 : EDGE) * 2, 470);
    middle = box((W - mw) / 2, y0, mw, ring);
    const pw = Math.min(W - EDGE * 2, Math.max(620, Math.min(W * 0.82, 840)));
    const cols = pw > 520 ? (numbers > 52 ? 16 : 13) : numbers > 49 ? 11 : 9;
    const rows = Math.ceil(numbers / cols);
    const sh = clamp(((pw - 5 * (cols - 1)) / cols) * 0.94, 30, 54);
    const ph = rows * sh + 5 * (rows - 1);
    pad = box((W - pw) / 2, H - ph - 6, pw, ph);
    caption = box(pad.x, pad.y - 21, pw, 18);
    slip = slips(pad, numbers, cols);
    const y1 = y0 + ring + 7;
    sheet = sheetIn(box(EDGE, y1, W - EDGE * 2, caption.y - 5 - y1), size);
    const row = ring / Math.max(1, side);
    const column = (right, r) => box(right ? W - seatW - EDGE : EDGE, y0 + row * r + (row - Math.min(row - 12, 80)) / 2 + 3, seatW, Math.min(row - 12, 80));
    seats = place(side, column, top && { ...box((W - barW) / 2, TITLE + 1, barW, 42), bar: true });
  }

  // In a narrow middle the note is on top of what is said, otherwise beside it.
  const stacked = !wide && middle.w < 215;
  const note = stacked ? Math.min(middle.h - 90, middle.w * 0.62, 104) : Math.min(middle.h - 6, middle.w * 0.42, 112);
  const say = stacked ? box(middle.x, middle.y + note + 5, middle.w, middle.h - note - 5) : box(middle.x + note + 14, middle.y, middle.w - note - 14, middle.h);
  return { wide, seats, sheet, middle, stacked, note: stacked ? box(middle.x + (middle.w - note) / 2, middle.y, note, note) : box(middle.x + 2, middle.y + (middle.h - note) / 2, note, note), say, pad, caption, slip };
}

const move = (r, dx, dy) => ({ ...r, x: r.x + dx, y: r.y + dy });
const shift = (s, dx, dy) => ({ ...move(s, dx, dy), grid: move(s.grid, dx, dy), me: move(s.me, dx, dy) });
const place = (side, column, top) => [
  ...Array.from({ length: side }, (_, i) => column(false, side - 1 - i)),
  ...(top ? [top] : []),
  ...Array.from({ length: side }, (_, i) => column(true, i)),
];

/** The box of the i-th number on your sheet. */
export const cellRect = ({ sheet: { grid, cell } }, size, i) => box(grid.x + (i % size) * cell, grid.y + Math.floor(i / size) * cell, cell, cell);
