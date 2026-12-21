import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, History as HistoryIcon, Trophy } from 'lucide-react';
import { api } from '../lib/api.js';
import { dateTime, money, ordinal } from '../lib/format.js';
import { Empty, Spinner, TopBar } from '../components/ui.jsx';
import TabBar from '../components/TabBar.jsx';

export default function History() {
  const [games, setGames] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/history').then((r) => setGames(r.games)).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="page page--tabs">
      <TopBar title="Game history" back={false} />
      <main className="stack">
        {error && <p className="form__error">{error}</p>}
        {!games && !error && <Spinner />}
        {games?.length === 0 && (
          <Empty icon={HistoryIcon} title="No games yet">
            <p>Finished games and their round-by-round scores will show up here.</p>
            <Link to="/create" className="btn btn--gold">Host a game</Link>
          </Empty>
        )}
        {games?.length > 0 && (
          <ul className="list">
            {games.map((g) => (
              <li key={g.id}>
                <Link to={`/history/${g.id}`} className="list__row">
                  <span className={`medal medal--${g.my_rank ?? 0}`}>{g.my_rank === 1 ? <Trophy size={16} /> : g.my_rank ?? '–'}</span>
                  <div className="list__main">
                    <b>{g.my_rank ? `${ordinal(g.my_rank)} of ${g.player_count}` : 'Unfinished'} · {money(g.my_total)}</b>
                    <small>
                      {dateTime(g.started_at)} · Room {g.room_code} · {g.rounds_played}/{g.total_rounds} rounds
                    </small>
                    <small>Winner: {g.winner_name ? `${g.winner_name} (${money(g.winner_total)})` : '—'}</small>
                  </div>
                  <ChevronRight size={18} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <TabBar />
    </div>
  );
}
