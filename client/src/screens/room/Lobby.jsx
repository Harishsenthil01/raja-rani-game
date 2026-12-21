import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Copy, Crown, Link2, LogOut, MessageCircle, Play, Settings2, Share2, UserMinus, Clock, Users } from 'lucide-react';
import { useAuth } from '../../state/auth.jsx';
import { useRoom } from '../../state/room.jsx';
import { useToast } from '../../state/toast.jsx';
import { Avatar, Sheet, TopBar } from '../../components/ui.jsx';
import RoleCard from '../../components/RoleCard.jsx';
import { RULE_ICON } from '../../components/ConfigEditor.jsx';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function LeaveButton({ room, label = 'Leave room' }) {
  const { emit } = useRoom();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const inGame = ['playing', 'round_end'].includes(room.status);
  return (
    <>
      <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label={label} title={label}>
        <LogOut size={18} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Leave room">
        <div className="stack">
          <h3 className="sheet__title">Leave room {room.code}?</h3>
          <p className="muted">
            {inGame ? 'The game keeps going without you — your turns will be played automatically until the round ends.' : 'You can rejoin with the Room ID as long as there’s space.'}
            {room.hostId === room.me && ' Another player will become the host.'}
          </p>
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Stay</button>
            <button type="button" className="btn btn--danger" onClick={async () => { await emit('room:leave').catch(() => {}); nav('/', { replace: true }); }}>Leave</button>
          </div>
          {inGame && room.hostId === room.me && (
            <button type="button" className="btn btn--ghost btn--block" onClick={async () => { await emit('game:end').catch(() => {}); setOpen(false); }}>
              End the game for everyone now
            </button>
          )}
        </div>
      </Sheet>
    </>
  );
}

export default function Lobby({ room }) {
  const { meta } = useAuth();
  const { emit } = useRoom();
  const toast = useToast();
  const [copied, setCopied] = useState(null);
  const [busy, setBusy] = useState(false);
  const isHost = room.hostId === room.me;
  const players = room.players.filter((p) => !p.left);
  const cfg = room.config;
  const enabled = cfg.roles.filter((r) => r.enabled);
  const empty = Math.max(0, cfg.maxPlayers - players.length);
  const link = `${location.origin}/join/${room.code}`;
  const RuleIcon = RULE_ICON[cfg.wrongGuessRule];

  const inviteText = `Join my Raja Rani game! Room ID: ${room.code}\n${link}`;
  const copy = async (what) => {
    if (await copyText(what === 'code' ? room.code : what === 'invite' ? inviteText : link)) {
      setCopied(what);
      toast(what === 'code' ? `Room ID ${room.code} copied` : 'Invite copied — paste it to your friends', 'success');
      setTimeout(() => setCopied(null), 1600);
    } else {
      toast(`Couldn’t copy. Share this Room ID: ${room.code}`, 'error');
    }
  };
  const share = async () => {
    if (navigator.share && navigator.canShare?.({ text: inviteText })) {
      try {
        await navigator.share({ title: 'Raja Rani', text: inviteText });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    copy('invite'); // desktop / embedded browsers without a share sheet
  };
  const start = async () => {
    setBusy(true);
    try {
      await emit('game:start');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const kick = (p) => emit('room:kick', { userId: p.userId }).catch((e) => toast(e.message, 'error'));

  let blocker = null;
  if (players.length < 3) blocker = `Need ${3 - players.length} more player${3 - players.length > 1 ? 's' : ''} to start`;
  else if (players.length > enabled.length) blocker = 'More players than roles — enable more roles';

  return (
    <div className="page page--footer">
      <TopBar title="Lobby" back="/" right={<LeaveButton room={room} />} />
      <main className="stack">
        <section className="ticket">
          <span className="ticket__label">Room ID · share it with friends</span>
          <button type="button" className="ticket__code" onClick={() => copy('code')} aria-label={`Copy Room ID ${room.code}`}>
            {room.code.split('').map((c, i) => <span key={i}>{c}</span>)}
          </button>
          <div className="ticket__actions">
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => copy('code')}>
              {copied === 'code' ? <Check size={16} /> : <Copy size={16} />} {copied === 'code' ? 'Copied' : 'Copy ID'}
            </button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => copy('link')}>
              {copied === 'link' ? <Check size={16} /> : <Link2 size={16} />} {copied === 'link' ? 'Copied' : 'Copy link'}
            </button>
            <a className="btn btn--sm btn--whatsapp" href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noreferrer">
              <MessageCircle size={16} /> WhatsApp
            </a>
            <button type="button" className="btn btn--sm btn--primary" onClick={share}>
              {copied === 'invite' ? <Check size={16} /> : <Share2 size={16} />} Invite
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title"><Users size={18} /> Players</h3>
            <span className="muted">{players.length} / {cfg.maxPlayers}</span>
          </div>
          <ul className="seats">
            {players.map((p) => (
              <li key={p.userId} className={`seat ${p.userId === room.me ? 'is-me' : ''}`}>
                <Avatar name={p.username} size={40} online={p.online} />
                <div className="seat__main">
                  <b>{p.username}{p.userId === room.me && <em> (you)</em>}</b>
                  <small className={p.online ? 'online' : 'offline'}>{p.online ? 'Online' : 'Offline'}</small>
                </div>
                {p.userId === room.hostId && <span className="badge badge--gold"><Crown size={12} /> Host</span>}
                {isHost && p.userId !== room.me && (
                  <button type="button" className="icon-btn icon-btn--sm" onClick={() => kick(p)} aria-label={`Remove ${p.username}`} title="Remove from room">
                    <UserMinus size={16} />
                  </button>
                )}
              </li>
            ))}
            {Array.from({ length: empty }, (_, i) => (
              <li key={`e${i}`} className="seat seat--empty">
                <span className="seat__ghost" />
                <div className="seat__main"><small>Waiting for a friend…</small></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">Game settings</h3>
            {isHost && <Link to="settings" className="link-btn"><Settings2 size={16} /> Edit</Link>}
          </div>
          <div className="deck-row">
            {(room.deckPreview ?? enabled.map((r) => r.name)).map((name, i) => {
              const r = enabled.find((x) => x.name === name);
              return <RoleCard key={r?.id ?? name} role={r} rank={i + 1} size="sm" />;
            })}
          </div>
          {room.deckPreview && room.deckPreview.length < enabled.length && (
            <p className="hint">With {Math.max(3, players.length)} players the deck uses the top roles plus the last one.</p>
          )}
          <dl className="facts">
            <div><dt>Rounds</dt><dd>{cfg.rounds}</dd></div>
            <div><dt>Wrong guess</dt><dd><RuleIcon size={14} /> {meta?.rules[cfg.wrongGuessRule]?.label}</dd></div>
            <div><dt>Turn timer</dt><dd><Clock size={14} /> {cfg.turnSeconds ? `${cfg.turnSeconds}s` : 'Off'}</dd></div>
            <div><dt>Late joiners</dt><dd>{cfg.allowLateJoin ? 'Allowed' : 'Locked'}</dd></div>
          </dl>
        </section>
      </main>
      <footer className="footer-bar">
        {isHost ? (
          <>
            {blocker && <p className="hint center">{blocker}</p>}
            <button type="button" className="btn btn--gold btn--block btn--lg" disabled={!!blocker || busy} onClick={start}>
              <Play size={18} /> {busy ? 'Dealing…' : `Start game · ${players.length} player${players.length === 1 ? '' : 's'}`}
            </button>
          </>
        ) : (
          <div className="waiting">
            <span className="dots"><i /><i /><i /></span>
            Waiting for {room.players.find((p) => p.userId === room.hostId)?.username ?? 'the host'} to start
          </div>
        )}
      </footer>
    </div>
  );
}
