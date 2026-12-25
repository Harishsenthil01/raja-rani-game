import { tr } from '../platform/language';
import { money } from './format';
import { roleName } from './roles';

/** Human sentence for a round log event: { tone, title, text }. */
export function describeEvent(ev, { deck, name, me, gone = [] }) {
  if (!ev) return null;
  const role = (i) => roleName(deck[i]);
  const who = (id, more) => ({ name: name(id), you: id === me, ...more });
  const say = (key, params) => tr(`raja.event.${key}`, params);
  const { seekerId, accusedId, targetRole } = ev;
  /** The card that is looked for after the one at `i`, or null. */
  const after = (i) => { for (let k = i + 1; k < deck.length; k++) if (!gone.includes(k)) return k; return null; };
  switch (ev.kind) {
    case 'deal':
      return { tone: 'gold', title: say('deal', who(seekerId, { role: role(0) })), text: say('deal.text') };
    case 'start':
      return { tone: 'gold', title: say('start', { role: role(ev.seekerRole ?? 0), target: role(ev.targetRole ?? 1) }), text: say('start.text', who(seekerId)) };
    case 'correct':
    case 'forced':
      return {
        tone: 'good',
        title: say(ev.cause === 'timeout' ? 'lucky' : ev.kind, who(accusedId, { role: role(targetRole) })),
        text: after(targetRole) === null ? say('over', { role: role(targetRole) }) : say('hunts', who(accusedId, { role: role(after(targetRole)) })),
      };
    case 'wrong': {
      const title = ev.cause === 'timeout' ? say('wrong.time', who(accusedId))
        : seekerId === me ? say('wrong.byYou', { other: name(accusedId) })
          : accusedId === me ? say('wrong.onYou', { name: name(seekerId) }) : say('wrong', { name: name(seekerId), other: name(accusedId) });
      const then = ev.rule === 'swap' ? say('swapped', who(accusedId, { role: role(ev.seekerRole) }))
        : ev.rule === 'reshuffle' ? say('reshuffled') : say('pays', who(seekerId, { money: money(ev.penalty) }));
      return { tone: 'bad', title, text: `${say('notIt', who(accusedId, { role: role(targetRole) }))} ${then}` };
    }
    case 'giveup':
    case 'timeout':
      return { tone: 'bad', title: say(ev.kind, who(accusedId, { role: role(targetRole) })), text: `${say('zero', who(seekerId))} ${say('next', who(accusedId))}` };
    case 'late': {
      const next = after(targetRole);
      return {
        tone: 'bad',
        title: seekerId === null ? say('late.secret', { role: role(ev.seekerRole) }) : say('late', who(seekerId)),
        text: next === null ? say('late.over') : say('late.next', { target: role(targetRole), next: role(next) }),
      };
    }
    case 'out':
      return { tone: 'bad', title: say(ev.why === 'away' ? 'out.away' : 'out', { name: name(ev.userId) }), text: say('out.text', { role: role(ev.role) }) };
    default:
      return null;
  }
}
