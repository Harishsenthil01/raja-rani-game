import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useAuth } from '../state/auth.jsx';
import { Avatar } from './ui.jsx';
import RenameSheet from './RenameSheet.jsx';
import { money } from '../lib/format.js';

/** "You" summary: name (editable), games played, wins, win rate, earnings. */
export default function PlayerCard({ stats, big = false }) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const s = stats ?? { games: 0, wins: 0, win_rate: 0, earned: 0 };
  return (
    <section className={`pcard ${big ? 'pcard--big' : ''}`}>
      <div className="pcard__id">
        <Avatar name={user.username} size={big ? 72 : 52} ring />
        <div className="pcard__name">
          <small>Player</small>
          <button type="button" className="pcard__edit" onClick={() => setEditing(true)} aria-label="Change your name">
            <b>{user.username}</b>
            <Pencil size={14} />
          </button>
        </div>
      </div>
      <dl className="pcard__stats">
        <div><dt>Games</dt><dd>{s.games}</dd></div>
        <div><dt>Wins</dt><dd>{s.wins}</dd></div>
        <div><dt>Win rate</dt><dd>{s.win_rate}%</dd></div>
        <div><dt>Earned</dt><dd>{money(s.earned)}</dd></div>
      </dl>
      {editing && <RenameSheet open onClose={() => setEditing(false)} />}
    </section>
  );
}
