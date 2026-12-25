/**
 * How the computer plays WWE Cards. It sees its own top card and nobody else's, just like you.
 *
 *   easy    calls any stat of its card
 *   medium  calls what looks strong on its card, and now and then the second best
 *   hard    knows how good a number is among all the cards of the set (everybody can look them up in the
 *           card manager), and remembers which cards each player has won, because those come back
 *
 * extra: { rank: [21 values from the worst to the best card], … }, see strengths().
 */
import { GameSpecificAIAdapter, best, pick } from '../../../platform/computer/GameSpecificAIAdapter.js';

const STEPS = 20;
const SOON = 3; // a good memory still knows about this many cards of a pile in order

const number = (card, key) => {
  const v = card?.stats?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};
/** So that more is always better. */
const worth = (v, attr) => (attr.better === 'low' ? -v : v);

/** How the numbers of a card set are spread: for every stat 21 steps from the weakest card to the strongest. */
export function strengths({ attributes, cards }) {
  return Object.fromEntries(attributes.map((attr) => {
    const all = cards.map((c) => number(c, attr.key)).filter((v) => v !== null).map((v) => worth(v, attr)).sort((a, b) => a - b);
    return [attr.key, all.length ? Array.from({ length: STEPS + 1 }, (_, i) => all[Math.round((i / STEPS) * (all.length - 1))]) : []];
  }));
}

/** The share of all cards that this number beats, from 0 to 1. */
function beats(v, attr, spread) {
  if (!spread?.length) return 0.5;
  const x = worth(v, attr);
  let at = 0;
  while (at < STEPS && spread[at + 1] < x) at++;
  if (x <= spread[0]) return 0;
  if (x > spread[STEPS]) return 1;
  const from = spread[at];
  const to = spread[at + 1];
  return (at + (to > from ? (x - from) / (to - from) : 1)) / STEPS;
}

export class WWEAIAdapter extends GameSpecificAIAdapter {
  memory() {
    return { seen: 0, piles: {}, pot: [] };
  }

  observe(memory, view) {
    const pile = (id) => (memory.piles[id] ??= { fresh: null, won: [] });
    const done = view.phase === 'reveal' ? view.showdown : null;
    if (done && done.n !== memory.seen) {
      memory.seen = done.n;
      const table = done.plays.map((p) => view.cards[p.userId]?.stats ?? null);
      for (const { userId } of done.plays) {
        const p = pile(userId);
        if (p.fresh === null) p.fresh = done.before[userId];
        if (p.fresh > 0) p.fresh -= 1;
        else p.won.shift();
      }
      if (done.winnerId === null) memory.pot.push(...table);
      else {
        // The winner's own card goes under the pile first, then the others round the table, then the pot.
        const start = done.plays.findIndex((p) => p.userId === done.winnerId);
        pile(done.winnerId).won.push(...table.slice(start), ...table.slice(0, start), ...memory.pot);
        memory.pot = [];
      }
    }
    // Whatever moved in another way (a card lost to the clock, somebody leaving): that pile is unknown again.
    for (const id of view.seats) {
      const p = pile(id);
      if (p.fresh === null || p.fresh + p.won.length !== view.counts[id]) memory.piles[id] = { fresh: view.counts[id], won: [] };
    }
  }

  legal(view, me) {
    return view.phase === 'choose' && view.callerId === me ? view.callable : [];
  }

  choose({ view, me, legal, memory, level, extra, rng }) {
    if (level === 'easy') return pick(legal, rng);
    const card = view.cards[me];
    const attrs = view.attributes.filter((a) => legal.includes(a.key));
    const good = (attr) => beats(number(card, attr.key), attr, extra?.[attr.key]);
    if (level === 'medium') {
      const order = [...attrs].sort((a, b) => good(b) - good(a));
      return (order.length > 1 && rng() < 0.25 ? order[1] : order[0]).key;
    }
    const others = view.contenders.filter((id) => id !== me);
    // How likely this number is the best of the table.
    const chance = (attr) => others.reduce((all, id) => {
      const p = memory.piles[id];
      if (!p || p.fresh > 0 || !p.won.length) return all * Math.max(0.01, good(attr));
      const soon = p.won.slice(0, SOON).map((stats) => number({ stats }, attr.key));
      const mine = worth(number(card, attr.key), attr);
      const wins = soon.reduce((n, v) => n + (v === null || worth(v, attr) < mine ? 1 : worth(v, attr) === mine ? 0.35 : 0), 0);
      return all * Math.max(0.01, wins / soon.length);
    }, 1);
    return best(attrs, chance, rng).key;
  }
}
