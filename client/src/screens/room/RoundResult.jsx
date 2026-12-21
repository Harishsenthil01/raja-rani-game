import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, ListOrdered, Play } from 'lucide-react';
import { useRoom } from '../../state/room.jsx';
import { useToast } from '../../state/toast.jsx';
import { Avatar, TopBar } from '../../components/ui.jsx';
import RoleCard from '../../components/RoleCard.jsx';
import { money } from '../../lib/format.js';
import { LeaveButton } from './Lobby.jsx';

export default function RoundResult({ room }) {
  const { emit } = useRoom();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const game = room.game;
  const last = game.history[game.history.length - 1];
  const deck = room.round.deck;
  const isHost = room.hostId === room.me;
  const host = room.players.find((p) => p.userId === room.hostId);
  const canAdvance = isHost || !host?.online;
  const standings = Object.entries(game.totals)
    .map(([id, total]) => ({ id: Number(id), total, name: room.players.find((p) => p.userId === Number(id))?.username }))
    .filter((s) => s.name)
    .sort((a, b) => b.total - a.total);
  const leader = standings[0];
  const roundBest = last.results.reduce((a, b) => (b.earned > a.earned ? b : a));

  const next = async () => {
    setBusy(true);
    try {
      await emit('game:next');
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="page page--footer">
      <TopBar title={`Round ${last.number} results`} sub={`${game.totalRounds - game.roundsPlayed} round${game.totalRounds - game.roundsPlayed === 1 ? '' : 's'} to go`} back="/" right={<LeaveButton room={room} />} />
      <main className="stack">
        <section className="panel">
          <h3 className="panel__title">Cards on the table</h3>
          <ul className="reveal-list">
            {last.results.map((res, i) => {
              const role = deck[res.roleIndex];
              const total = game.totals[res.userId] ?? 0;
              return (
                <li key={res.userId} className={`reveal-row ${res.userId === room.me ? 'is-me' : ''}`} style={{ '--d': `${i * 90}ms` }}>
                  <RoleCard role={role} rank={res.roleIndex + 1} size="xs" showAmount={false} />
                  <div className="reveal-row__main">
                    <b>{res.userId === room.me ? 'You' : res.username}</b>
                    <small>{role.name}{res.wrong > 0 ? ` · ${res.wrong} wrong guess${res.wrong > 1 ? 'es' : ''}` : ''}</small>
                  </div>
                  <div className="reveal-row__money">
                    <b className={res.earned > 0 ? 'pos' : ''}>+{money(res.earned)}</b>
                    {res.penalty > 0 && <small className="neg">−{money(res.penalty)} penalty</small>}
                    <small>Total {money(total)}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">Leaderboard</h3>
            <Link to="scores" className="link-btn"><ListOrdered size={16} /> Full scoreboard</Link>
          </div>
          {leader && (
            <div className="leader">
              <Crown size={18} />
              <span><b>{leader.id === room.me ? 'You lead' : `${leader.name} leads`}</b> with {money(leader.total)}</span>
            </div>
          )}
          <ol className="standings">
            {standings.map((s, i) => (
              <li key={s.id} className={s.id === room.me ? 'is-me' : ''}>
                <span className="standings__pos">{i + 1}</span>
                <Avatar name={s.name} size={28} />
                <span className="standings__name">{s.name}</span>
                <b>{money(s.total)}</b>
              </li>
            ))}
          </ol>
          <p className="hint">Best this round: {roundBest.userId === room.me ? 'you' : roundBest.username} (+{money(roundBest.earned)})</p>
        </section>
      </main>
      <footer className="footer-bar">
        {canAdvance ? (
          <button type="button" className="btn btn--gold btn--block btn--lg" disabled={busy} onClick={next}>
            <Play size={18} /> {busy ? 'Dealing…' : `Deal round ${last.number + 1}`}
          </button>
        ) : (
          <div className="waiting"><span className="dots"><i /><i /><i /></span> Waiting for {host?.username} to deal the next round</div>
        )}
      </footer>
    </div>
  );
}
