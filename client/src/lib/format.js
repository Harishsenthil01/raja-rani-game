const inr = new Intl.NumberFormat('en-IN');
export const money = (n) => `${n < 0 ? '−' : ''}₹${inr.format(Math.abs(n ?? 0))}`;

export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const dateTime = (d) =>
  new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const shortDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// Stable avatar hue per username.
export function hueFor(name = '') {
  let h = 2166136261; // FNV-1a, so names differing by one letter still get distant hues
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; // final avalanche so similar names spread across the wheel
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) % 360;
}
