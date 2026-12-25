/**
 * How the computer plays Raja Rani. It knows its own card and what everybody at the table has seen.
 *
 *   easy    points at anybody who can still be accused
 *   medium  remembers everybody who turned out not to have the card it is looking for
 *   hard    also remembers every card that has changed hands, and uses that when it looks for the next role
 *
 * On no level it points at the player who has just been shown not to have the card: everybody at the table saw that.
 */
import { GameSpecificAIAdapter, pick } from '../../../platform/computer/GameSpecificAIAdapter.js';

export class RajaRaniAIAdapter extends GameSpecificAIAdapter {
  memory() {
    return { round: 0, seen: 0, role: null, not: {}, is: {} };
  }

  observe(memory, view, me) {
    if (view.number !== memory.round) Object.assign(memory, this.memory(), { round: view.number, role: view.myRole });
    const from = view.logFrom ?? 0; // a long round is sent without its first moves
    for (const e of view.log.slice(Math.max(0, memory.seen - from))) {
      if (e.kind !== 'wrong') continue;
      const { seekerId, accusedId, targetRole, rule } = e;
      if (rule === 'swap') {
        // The accused takes the hunter's card. The hunter now holds a card that isn't the one they looked for.
        const moved = memory.is[accusedId];
        const ruledOut = [...(memory.not[accusedId] ?? []), targetRole];
        delete memory.is[accusedId];
        delete memory.not[accusedId];
        memory.not[seekerId] = ruledOut;
        delete memory.is[seekerId];
        if (accusedId === me) memory.is[seekerId] = memory.role; // I know what I gave away
        else if (moved !== undefined) memory.is[seekerId] = moved;
      } else if (rule === 'reshuffle') {
        memory.is = {};
        memory.not = {};
      } else memory.not[accusedId] = [...(memory.not[accusedId] ?? []), targetRole];
    }
    memory.seen = from + view.log.length;
    memory.role = view.myRole;
  }

  legal(view, me) {
    return view.phase === 'seeking' && view.seekerId === me ? view.candidates : [];
  }

  choose({ view, legal, memory, level, rng }) {
    const target = view.targetRole;
    if (level === 'easy') {
      const last = view.log.at(-1);
      const wrong = last?.kind === 'wrong' && last.rule === 'swap' ? last.seekerId : null; // they now hold the card that was wrong
      const others = legal.filter((id) => id !== wrong);
      return pick(others.length ? others : legal, rng);
    }
    const possible = legal.filter((id) => !memory.not[id]?.includes(target));
    if (level === 'medium') return pick(possible.length ? possible : legal, rng);
    const sure = legal.find((id) => memory.is[id] === target);
    if (sure !== undefined) return sure;
    const left = possible.filter((id) => memory.is[id] === undefined);
    return pick(left.length ? left : possible.length ? possible : legal, rng);
  }
}
