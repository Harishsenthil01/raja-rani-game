import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import { money, shortDate } from '../lib/format.js';
import { Avatar, Spinner, TopBar } from '../components/ui.jsx';
import { RoleChip } from '../components/RoleCard.jsx';
import TabBar from '../components/TabBar.jsx';
import PlayerCard from '../components/PlayerCard.jsx';

export default function Profile() {
  const { user, logout, meta } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    api('/profile').then(setData).catch(() => {});
  }, []);
  const s = data?.stats;
  const roles = new Map((meta?.defaultConfig.roles ?? []).map((r) => [r.name.toLowerCase(), r]));
  const maxTimes = Math.max(1, ...(s?.roles ?? []).map((r) => r.times));
  const accuracy = s && s.correct + s.wrong > 0 ? Math.round((s.correct / (s.correct + s.wrong)) * 100) : null;

  return (
    <div className="page page--tabs">
      <TopBar title="Profile" back={false} right={<button type="button" className="icon-btn" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>} />
      <main className="stack">
        <PlayerCard stats={s} big />
        {data && <p className="muted center">Playing since {shortDate(data.user.createdAt)}</p>}
        {!s ? <Spinner /> : (
          <>
            <section className="stat-grid">
              <div className="stat"><b>{s.rounds}</b><span>Rounds played</span></div>
              <div className="stat"><b>{money(s.best_game)}</b><span>Best game</span></div>
              <div className="stat"><b>{money(s.best_round)}</b><span>Best round</span></div>
              <div className="stat"><b>{accuracy === null ? '—' : `${accuracy}%`}</b><span>Guess accuracy</span></div>
            </section>
            <section className="panel">
              <h3 className="panel__title">Cards you’ve held</h3>
              {s.roles.length === 0 ? <p className="hint">Play a round to see which roles you get most.</p> : (
                <ul className="bars">
                  {s.roles.map((r) => (
                    <li key={r.role_name}>
                      <RoleChip role={roles.get(r.role_name.toLowerCase()) ?? { name: r.role_name, color: 'violet', icon: 'star' }} small />
                      <span className="bars__track"><span style={{ width: `${(r.times / maxTimes) * 100}%` }} /></span>
                      <b>{r.times}×</b>
                    </li>
                  ))}
                </ul>
              )}
              <p className="hint">{s.rounds} rounds · {s.correct} correct and {s.wrong} wrong guesses{s.penalties ? ` · ${money(s.penalties)} in penalties` : ''}</p>
            </section>
          </>
        )}
        <button type="button" className="btn btn--ghost btn--block" onClick={logout}><LogOut size={18} /> Sign out</button>
      </main>
      <TabBar />
    </div>
  );
}
