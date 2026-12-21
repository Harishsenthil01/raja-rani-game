import { Crown } from 'lucide-react';
import { Avatar } from './ui.jsx';
import { money } from '../lib/format.js';

/**
 * Round-by-round score table. `history` is [{ number, results: [{ userId, username, earned }] }].
 * `players` is [{ userId, username }]. Totals are from the server.
 */
export default function Scoreboard({ history, players, totals, me, totalRounds }) {
  const rows = players
    .map((p) => ({ ...p, total: totals?.[p.userId] ?? 0 }))
    .sort((a, b) => b.total - a.total);
  const top = rows[0]?.total;
  const cols = Array.from({ length: Math.max(totalRounds ?? 0, history.length) }, (_, i) => i + 1);
  const cell = (uid, n) => {
    const h = history.find((x) => x.number === n);
    if (!h) return null;
    return h.results.find((r) => r.userId === uid) ?? 'out';
  };
  return (
    <div className="scoreboard">
      <table>
        <thead>
          <tr>
            <th className="scoreboard__player">Player</th>
            {cols.map((n) => (
              <th key={n}>R{n}</th>
            ))}
            <th className="scoreboard__total">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.userId} className={p.userId === me ? 'is-me' : ''}>
              <th className="scoreboard__player" scope="row">
                <span className="scoreboard__rank">{i + 1}</span>
                <Avatar name={p.username} size={26} />
                <span className="scoreboard__name">{p.userId === me ? 'You' : p.username}</span>
                {history.length > 0 && p.total === top && <Crown size={14} className="scoreboard__crown" aria-label="Leader" />}
              </th>
              {cols.map((n) => {
                const c = cell(p.userId, n);
                return (
                  <td key={n} className={c === null ? 'is-future' : ''}>
                    {c === null ? '·' : c === 'out' ? '—' : (
                      <span title={c.roleName}>
                        {money(c.earned)}
                        {c.penalty > 0 && <small className="neg"> −{c.penalty}</small>}
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="scoreboard__total">{money(p.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
