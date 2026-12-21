import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Crown, DoorOpen, LogIn, Plus, Trophy } from 'lucide-react';
import { useAuth } from '../state/auth.jsx';
import { useRoom } from '../state/room.jsx';
import { api } from '../lib/api.js';
import { money, ordinal, dateTime } from '../lib/format.js';
import { Avatar, CodeInput } from '../components/ui.jsx';
import TabBar from '../components/TabBar.jsx';
import { CardFan, Wordmark } from '../components/Logo.jsx';
import PlayerCard from '../components/PlayerCard.jsx';

const STATUS_LABEL = { lobby: 'In the lobby', playing: 'Game in progress', round_end: 'Between rounds', finished: 'Game over' };

export default function Home() {
  const { user } = useAuth();
  const { room } = useRoom();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    api('/profile').then((r) => setStats(r.stats)).catch(() => {});
    api('/history').then((r) => setRecent(r.games.slice(0, 3))).catch(() => {});
  }, []);

  const join = (c = code) => c.length === 6 && nav(`/join/${c}`);

  return (
    <div className="page page--tabs">
      <header className="home__head">
        <Wordmark small />
        <Link to="/profile" className="home__me" aria-label="Your profile">
          <Avatar name={user.username} size={36} />
        </Link>
      </header>

      <main className="stack">
        <section className="home__hello">
          <h2>Vanakkam, {user.username}!</h2>
          <p>Gather your friends — someone has to be the Thief.</p>
        </section>

        <PlayerCard stats={stats} />

        {room && (
          <Link to={`/room/${room.code}`} className="resume">
            <span className="resume__pulse" />
            <div>
              <b>Back to room {room.code}</b>
              <small>{STATUS_LABEL[room.status]} · {room.players.filter((p) => !p.left).length} players</small>
            </div>
            <ChevronRight size={20} />
          </Link>
        )}

        <section className="hero-card">
          <div className="hero-card__art"><CardFan size="sm" /></div>
          <div className="hero-card__body">
            <h3>Host a game</h3>
            <p>Create a private room, set the roles and money, and share the Room ID.</p>
            <Link to="/create" className="btn btn--gold btn--lg">
              <Plus size={18} /> Create room
            </Link>
          </div>
        </section>

        <section className="panel">
          <h3 className="panel__title"><LogIn size={18} /> Join with a Room ID</h3>
          <form onSubmit={(e) => { e.preventDefault(); join(); }} className="join-inline">
            <CodeInput value={code} onChange={setCode} onComplete={join} />
            <button className="btn btn--primary" disabled={code.length !== 6}>Join</button>
          </form>
        </section>


        {recent.length > 0 && (
          <section>
            <div className="section-head">
              <h3>Recent games</h3>
              <Link to="/history">See all</Link>
            </div>
            <ul className="list">
              {recent.map((g) => (
                <li key={g.id}>
                  <Link to={`/history/${g.id}`} className="list__row">
                    <span className={`medal medal--${g.my_rank ?? 0}`}>{g.my_rank === 1 ? <Trophy size={16} /> : g.my_rank ?? '–'}</span>
                    <div className="list__main">
                      <b>{g.my_rank ? `${ordinal(g.my_rank)} of ${g.player_count}` : 'Unfinished'} · {money(g.my_total)}</b>
                      <small>{dateTime(g.started_at)} · {g.rounds_played} rounds · won by {g.winner_name ?? '—'}</small>
                    </div>
                    <ChevronRight size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <HowToPlay />
      </main>
      <TabBar />
    </div>
  );
}

export function HowToPlay() {
  const steps = [
    { icon: DoorOpen, t: 'Deal', d: 'Everyone gets a secret card. The Raja reveals themselves.' },
    { icon: Crown, t: 'Hunt down the chain', d: 'Raja finds the Rani, Rani finds the Mandri, Mandri finds the Police — and the Police catches the Thief.' },
    { icon: Trophy, t: 'Get paid', d: 'Guess wrong and the cards may swap! Your final card decides your money. Most money after all rounds wins.' },
  ];
  return (
    <details className="panel how">
      <summary>How to play</summary>
      <ol>
        {steps.map(({ icon: Icon, t, d }) => (
          <li key={t}><Icon size={18} /><div><b>{t}</b><p>{d}</p></div></li>
        ))}
      </ol>
    </details>
  );
}
