import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Check, CircleMinus, ListOrdered, Shuffle } from 'lucide-react';
import { useRoom, roomHelpers } from '../../state/room.jsx';
import { useToast } from '../../state/toast.jsx';
import { Avatar, TopBar } from '../../components/ui.jsx';
import RoleCard from '../../components/RoleCard.jsx';
import RoleIcon from '../../components/RoleIcon.jsx';
import GameTable from '../../components/GameTable.jsx';
import { describeEvent } from '../../lib/events.js';
import { roleStyle } from '../../lib/roles.js';
import { money } from '../../lib/format.js';
import { LeaveButton } from './Lobby.jsx';

const RULE_TEXT = {
  swap: (who, mine) => `If you’re wrong, you swap cards with ${who} — they become the ${mine}.`,
  reshuffle: () => 'If you’re wrong, all hidden cards get reshuffled and you guess again.',
  penalty: (who, mine, pen) => `If you’re wrong, you lose ${money(pen)} and guess again.`,
};

export default function Game({ room }) {
  const { emit, serverNow } = useRoom();
  const toast = useToast();
  const r = room.round;
  const { name } = roomHelpers(room);
  const deck = r.deck;
  const cfg = room.game.config;
  const done = r.phase === 'done';
  const amSeeker = !done && r.seekerId === room.me && r.phase === 'seeking';
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const seekerRole = deck[done ? deck.length - 1 : r.step];
  const [accuse, setAccuse] = useState(null);
  const [busy, setBusy] = useState(false);
  const [hideCard, setHideCard] = useState(false);

  // Tell the player when their own card changes (swap / reshuffle).
  const prevRole = useRef({ round: r.number, role: r.myRole });
  useEffect(() => {
    const prev = prevRole.current;
    prevRole.current = { round: r.number, role: r.myRole };
    if (prev.round === r.number && prev.role !== null && r.myRole !== null && prev.role !== r.myRole && !done) {
      const t = setTimeout(() => toast(`Your card changed — you’re now the ${deck[r.myRole].name}!`), 1700); // after the cards land
      return () => clearTimeout(t);
    }
    return undefined;
  }, [r.myRole, r.number]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!amSeeker) setAccuse(null);
  }, [amSeeker]);

  const feed = useMemo(
    () => r.log.slice(-3).reverse().map((ev) => ({ ev, d: describeEvent(ev, { deck, name, me: room.me }) })).filter((x) => x.d),
    [r.log, deck, name, room.me],
  );

  const confirm = async () => {
    setBusy(true);
    try {
      await emit('game:guess', { accusedId: accuse.userId });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
      setAccuse(null);
    }
  };

  const mine = r.myRole !== null ? deck[r.myRole] : null;

  return (
    <div className="page game">
      <TopBar
        title={`Round ${r.number} of ${room.game.totalRounds}`}
        sub={`Room ${room.code}`}
        back="/"
        right={
          <>
            <Link to="scores" className="icon-btn" aria-label="Scoreboard" title="Scoreboard"><ListOrdered size={18} /></Link>
            <LeaveButton room={room} />
          </>
        }
      />

      <ol className="chain" aria-label="Role chain">
        {deck.map((role, i) => {
          const state = done || i <= r.step ? 'done' : i === r.step + 1 ? 'hunt' : 'todo';
          return (
            <li key={role.id} className={`chain__step is-${state}`} style={roleStyle(role)}>
              <span className="chain__dot">{state === 'done' ? <Check size={12} strokeWidth={3} /> : <RoleIcon icon={role.icon} size={12} strokeWidth={2.4} />}</span>
              <span className="chain__name">{role.name}</span>
            </li>
          );
        })}
      </ol>

      <GameTable room={room} onPick={setAccuse} aimId={accuse?.userId} serverNow={serverNow} hideMine={hideCard} onToggleHide={() => setHideCard((h) => !h)} />

      {!mine && <p className="hint center">You’re watching this round — you’ll be dealt in next round.</p>}

      <ol className="feed" aria-live="polite">
        {feed.map(({ ev, d }, i) => (
          <li key={`${ev.at}-${ev.kind}-${ev.seekerId}`} className={`event event--${d.tone} ${i > 0 ? 'event--old' : ''}`}>
            <b>{d.title}</b>
            {i === 0 && <span>{d.text}</span>}
          </li>
        ))}
      </ol>

      {accuse && target && (
        <div className="accuse-bar" role="dialog" aria-label="Confirm accusation" style={roleStyle(target)}>
          <div className="accuse-bar__q">
            <Avatar name={accuse.username} size={36} />
            <span>Is <b>{accuse.username}</b> the</span>
            <RoleCard role={target} rank={r.targetRole + 1} size="xs" showAmount={false} />
            <b className="accuse-bar__role">{target.name}?</b>
          </div>
          <p className="accuse__rule">
            {cfg.wrongGuessRule === 'swap' ? <ArrowLeftRight size={16} /> : cfg.wrongGuessRule === 'reshuffle' ? <Shuffle size={16} /> : <CircleMinus size={16} />}
            {RULE_TEXT[cfg.wrongGuessRule](accuse.username, seekerRole.name, cfg.penaltyAmount)}
          </p>
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => setAccuse(null)}>Not sure</button>
            <button type="button" className="btn btn--gold" disabled={busy} onClick={confirm}>Accuse {accuse.username}</button>
          </div>
        </div>
      )}
    </div>
  );
}
