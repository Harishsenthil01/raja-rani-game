/** The number of a row, as a phone sends it. Whatever can't be one (1.5, 1e308, "x") becomes 0, which no row has. */
export function rowId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : 0;
}
