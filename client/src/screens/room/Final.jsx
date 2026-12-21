import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, Crown, Home, RotateCcw, Settings2, Trophy } from 'lucide-react';
import { useRoom } from '../../state/room.jsx';
import { useToast } from '../../state/toast.jsx';
import { Avatar, TopBar } from '../../components/ui.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import { api } from '../../lib/api.js';
import { confetti } from '../../lib/confetti.js';
import { money } from '../../lib/format.js';
import { LeaveButton } from './Lobby.jsx';

export default function Final({ room }) {
  const { emit } = useRoom();
  const toast = useToast();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [career, setCareer] = useState({});
  const game = room.game;
  const isHost = room.hostId === room.me;
  const standings = game.standings ?? [];
  const winners = standings.filter((s) => s.rank === 1);
  const lowest = standings[standings.length - 1];
  const iWon = winners.some((w) => w.userId === room.me);
  const you = (s) => (s.userId === room.me ? 'You' : s.username);

  useEffect(() => {
    confetti({ count: iWon ? 220 : 120 });
  }, [game.finishedAt, iWon]);

  // Career numbers for everyone at the table (fetched after the server has saved this game).
  useEffect(() => {
    api(`/rooms/${room.code}/players`)
      .then((r) => setCareer(Object.fromEntries(r.players.map((p) => [p.userId, p]))))
      .catch(() => {});
  }, [room.code, game.finishedAt]);

  const podium = [standings[1], standings[0], standings[2]].filter(Boolean);
  const allPlayers = standings.map((s) => ({ userId: s.userId, username: s.username }));
  const lead = standings.length > 1 ? standings[0].total - standings[1].total : 0;

  const again = async () => {
    setBusy(true);
    try {
      await emit('game:again');
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="page page--footer">
      <TopBar title="Game over" sub={`Room ${room.code} · ${game.roundsPlayed} rounds played`} back="/" right={<LeaveButton room={room} />} />
      <main className="stack">
        <section className="final__hero">
          <Crown size={30} className="final__crown" />
          <h2>{iWon ? (winners.length > 1 ? 'You share the crown!' : 'You win!') : `${winners.map((w) => w.username).join(' & ')} ${winners.length > 1 ? 'win' : 'wins'}!`}</h2>
          <p className="muted">{game.endReason ?? `All ${game.roundsPlayed} rounds are done. Final money below.`}</p>
        </section>

        {standings.length > 1 && (
          <section className="extremes">
            <div className="extreme extreme--top">
              <span className="extreme__label"><Trophy size={14} /> Highest</span>
              <Avatar name={standings[0].username} size={52} ring />
              <b className="extreme__name">{you(standings[0])}</b>
              <span className="extreme__amount">{money(standings[0].total)}</span>
              <small>{lead > 0 ? `${money(lead)} ahead of 2nd` : 'Tied at the top'}</small>
            </div>
            <div className="extreme extreme--low">
              <span className="extreme__label"><ArrowDown size={14} /> Lowest</span>
              <Avatar name={lowest.username} size={52} />
              <b className="extreme__name">{you(lowest)}</b>
              <span className="extreme__amount">{money(lowest.total)}</span>
              <small>{money(standings[0].total - lowest.total)} behind the winner</small>
            </div>
          </section>
        )}

        <section className="podium" aria-label="Podium">
          {podium.map((s) => (
            <div key={s.userId} className={`podium__spot podium__spot--${s.rank > 3 ? 3 : s.rank} ${s.userId === room.me ? 'is-me' : ''}`}>
              <Avatar name={s.username} size={s.rank === 1 ? 64 : 48} ring={s.rank === 1} />
              <b>{you(s)}</b>
              <span>{money(s.total)}</span>
              <div className="podium__block">{s.rank}</div>
            </div>
          ))}
        </section>

        <section className="panel">
          <h3 className="panel__title">Final standings</h3>
          <div className="standings-table">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th className="l">Player</th>
                  <th>This game</th>
                  <th>Games</th>
                  <th>Wins</th>
                  <th>Win rate</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((s, i) => {
                  const c = career[s.userId];
                  const tone = s.rank === 1 ? 'top' : i === standings.length - 1 && standings.length > 1 ? 'low' : '';
                  return (
                    <tr key={s.userId} className={`${tone ? `is-${tone}` : ''} ${s.userId === room.me ? 'is-me' : ''}`}>
                      <td><span className={`medal medal--${s.rank <= 3 ? s.rank : 0}`}>{s.rank}</span></td>
                      <td className="l">
                        <span className="standings-table__who">
                          <Avatar name={s.username} size={26} />
                          <b>{you(s)}</b>
                          {tone === 'top' && <Crown size={14} className="scoreboard__crown" />}
                        </span>
                      </td>
                      <td className="money">{money(s.total)}</td>
                      <td>{c?.games ?? '–'}</td>
                      <td>{c?.wins ?? '–'}</td>
                      <td>{c ? `${c.winRate}%` : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="hint">Games, wins and win rate are each player’s all-time numbers, including this game.</p>
        </section>

        <details className="panel" open={false}>
          <summary className="panel__title summary">Round by round</summary>
          <Scoreboard history={game.history} players={allPlayers} totals={game.totals} me={room.me} totalRounds={game.roundsPlayed} />
        </details>
      </main>
      <footer className="footer-bar">
        {isHost ? (
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => nav('settings')}><Settings2 size={18} /> Settings</button>
            <button type="button" className="btn btn--gold" disabled={busy} onClick={again}><RotateCcw size={18} /> Play again</button>
          </div>
        ) : (
          <div className="row">
            <Link to="/" className="btn btn--ghost"><Home size={18} /> Home</Link>
            <div className="waiting waiting--inline"><span className="dots"><i /><i /><i /></span> Host may start a rematch</div>
          </div>
        )}
      </footer>
    </div>
  );
}
