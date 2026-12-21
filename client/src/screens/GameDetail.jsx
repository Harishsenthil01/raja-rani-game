import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import { dateTime, money } from '../lib/format.js';
import { Spinner, TopBar } from '../components/ui.jsx';
import Scoreboard from '../components/Scoreboard.jsx';
import { RoleChip } from '../components/RoleCard.jsx';

export default function GameDetail() {
  const { id } = useParams();
  const { user, meta } = useAuth();
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api(`/history/${id}`).then((r) => setGame(r.game)).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="page"><TopBar title="Game" back="/history" /><p className="form__error center">{error}</p></div>;
  if (!game) return <div className="boot"><Spinner /></div>;

  const roles = new Map((game.config?.roles ?? meta?.defaultConfig.roles ?? []).map((r) => [r.name, r]));
  const byRound = new Map();
  for (const r of game.rounds) {
    if (!byRound.has(r.round_number)) byRound.set(r.round_number, []);
    byRound.get(r.round_number).push({ ...r, userId: r.user_id, earned: r.earned, penalty: r.penalty, roleName: r.role_name });
  }
  const names = new Map(game.players.map((p) => [p.user_id, p.username]));
  const history = [...byRound.entries()].map(([number, results]) => ({ number, results }));
  const totals = Object.fromEntries(game.players.map((p) => [p.user_id, p.total]));
  const players = game.players.map((p) => ({ userId: p.user_id, username: p.username }));

  return (
    <div className="page">
      <TopBar title={`Room ${game.room_code}`} sub={`${dateTime(game.started_at)} · hosted by ${game.host_name ?? '—'}`} back="/history" />
      <main className="stack">
        <section className="panel">
          <h3 className="panel__title">Scoreboard</h3>
          <Scoreboard history={history} players={players} totals={totals} me={user.id} totalRounds={game.rounds_played} />
          {!game.ended_at && <p className="hint">This game ended before all {game.total_rounds} rounds were played.</p>}
        </section>
        {history.map((h) => (
          <section key={h.number} className="panel">
            <h3 className="panel__title">Round {h.number}</h3>
            <ul className="mini-results">
              {h.results.map((r) => (
                <li key={r.userId}>
                  <RoleChip role={roles.get(r.roleName) ?? { name: r.roleName, color: 'slate', icon: 'star' }} small />
                  <span>{r.userId === user.id ? 'You' : names.get(r.userId)}</span>
                  <b>{money(r.earned)}{r.penalty > 0 && <small className="neg"> (−{r.penalty})</small>}</b>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
