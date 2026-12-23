import { money } from './format.js';

/** Human sentence for a round log event. */
export function describeEvent(ev, { deck, name, me }) {
  if (!ev) return null;
  const role = (i) => deck[i]?.name ?? '?';
  const who = (id) => name(id);
  const isMe = (id) => id === me;
  switch (ev.kind) {
    case 'deal':
      return { tone: 'gold', title: `${who(ev.seekerId)} ${isMe(ev.seekerId) ? 'are' : 'is'} the ${role(0)}`, text: 'Cards are dealt. Check yours — keep it secret!' };
    case 'start':
      return { tone: 'gold', title: `${role(0)}, find the ${role(1)}!`, text: `${who(ev.seekerId)} ${isMe(ev.seekerId) ? 'pick' : 'picks'} first.` };
    case 'correct':
    case 'forced': {
      const last = ev.targetRole === deck.length - 1;
      const title = ev.kind === 'forced'
        ? `Only ${who(ev.accusedId)} left — the ${role(ev.targetRole)}!`
        : `Correct! ${who(ev.accusedId)} ${isMe(ev.accusedId) ? 'are' : 'is'} the ${role(ev.targetRole)}`;
      return {
        tone: 'good',
        title: ev.cause === 'timeout' ? `Time's up — lucky pick! ${who(ev.accusedId)} is the ${role(ev.targetRole)}` : title,
        text: last ? `The ${role(ev.targetRole)} is caught. Round over!` : `${who(ev.accusedId)} now ${isMe(ev.accusedId) ? 'hunt' : 'hunts'} for the ${role(ev.targetRole + 1)}.`,
      };
    }
    case 'wrong': {
      const obj = (id) => (isMe(id) ? 'you' : name(id));
      const title = ev.cause === 'timeout'
        ? `Time's up! A random pick on ${obj(ev.accusedId)} — wrong`
        : `Wrong! ${who(ev.seekerId)} accused ${obj(ev.accusedId)}`;
      const notIt = `${who(ev.accusedId)} ${isMe(ev.accusedId) ? 'are' : 'is'} not the ${role(ev.targetRole)}.`;
      if (ev.rule === 'swap') {
        return {
          tone: 'bad',
          title,
          text: `${notIt} Cards swapped: ${who(ev.accusedId)} ${isMe(ev.accusedId) ? 'are' : 'is'} now the ${role(ev.seekerRole)} and ${isMe(ev.accusedId) ? 'take' : 'takes'} over the hunt.`,
        };
      }
      if (ev.rule === 'reshuffle') return { tone: 'bad', title, text: `${notIt} All hidden cards were secretly reshuffled. Check your card!` };
      return { tone: 'bad', title, text: `${notIt} ${who(ev.seekerId)} ${isMe(ev.seekerId) ? 'lose' : 'loses'} ${money(ev.penalty)} and ${isMe(ev.seekerId) ? 'guess' : 'guesses'} again.` };
    }
    case 'giveup':
    case 'timeout': {
      const was = `${who(ev.accusedId)} ${isMe(ev.accusedId) ? 'are' : 'is'} the ${role(ev.targetRole)}`;
      return {
        tone: 'bad',
        title: ev.kind === 'timeout' ? `Time's up! ${was}` : `Too many misses! ${was}`,
        text: `${who(ev.seekerId)} ${isMe(ev.seekerId) ? 'score' : 'scores'} ₹0 this round.`,
      };
    }
    default:
      return null;
  }
}
