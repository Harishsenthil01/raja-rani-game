import { useEffect, useState } from 'react';
import RoleCard from '../../components/RoleCard.jsx';
import { Avatar } from '../../components/ui.jsx';
import { roomHelpers } from '../../state/room.jsx';
import { money } from '../../lib/format.js';
import { roleStyle } from '../../lib/roles.js';

function dealLine(r, cfg) {
  const mine = r.deck[r.myRole];
  if (r.myRole === 0) return `Everyone knows — you lead the hunt. Find the ${r.deck[1].name}!`;
  if (r.myRole === r.deck.length - 1) {
    return cfg.wrongGuessRule === 'swap'
      ? 'Keep a straight face. If someone wrongly accuses you, you take their card!'
      : 'Keep a straight face and hope they never find you.';
  }
  return `Keep it secret. Worth ${money(mine.amount)} if you still hold it when the round ends.`;
}

/** Role assignment: the card is dealt face down, then flips to show your secret role. */
export default function Deal({ room }) {
  const r = room.round;
  const { name, byId } = roomHelpers(room);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFlipped(true), 900);
    return () => clearTimeout(t);
  }, [r.number]);
  const mine = r.myRole !== null ? r.deck[r.myRole] : null;
  const first = r.deck[0];
  const seeker = byId.get(r.seekerId);

  return (
    <div className="page deal">
      <p className="deal__round">Round {r.number} of {room.game.totalRounds}</p>
      {mine ? (
        <>
          <div className="deal__card" key={r.number}>
            <RoleCard role={mine} rank={r.myRole + 1} size="xl" faceDown={!flipped} onClick={() => setFlipped((f) => !f)} label="Your card — tap to flip" />
          </div>
          <div className={`deal__text ${flipped ? 'is-in' : ''}`}>
            <h2>You are the <span className="role-word" style={roleStyle(mine)}>{mine.name}</span></h2>
            <p>{dealLine(r, room.game.config)}</p>
          </div>
        </>
      ) : (
        <div className="deal__text is-in">
          <h2>Cards are being dealt</h2>
          <p>You joined mid-game — you’ll be dealt in next round. Watch the hunt!</p>
        </div>
      )}
      {r.myRole !== 0 && seeker && (
        <div className="announce">
          <Avatar name={seeker.username} size={32} />
          <span><b>{name(r.seekerId)}</b> {r.seekerId === room.me ? 'are' : 'is'} the {first.name}</span>
        </div>
      )}
      <div className="deal__bar"><span /></div>
    </div>
  );
}
