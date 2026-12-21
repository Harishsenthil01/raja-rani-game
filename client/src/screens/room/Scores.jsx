import { TopBar } from '../../components/ui.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import { RoleChip } from '../../components/RoleCard.jsx';
import { money } from '../../lib/format.js';

export default function Scores({ room }) {
  const game = room.game;
  if (!game) {
    return (
      <div className="page">
        <TopBar title="Scoreboard" back={`/room/${room.code}`} />
        <p className="hint center">Scores appear once the game starts.</p>
      </div>
    );
  }
  const deck = (game.config.roles ?? []).filter((r) => r.enabled);
  const roleByName = new Map(deck.map((r) => [r.name, r]));
  const ids = new Set(Object.keys(game.totals).map(Number));
  const players = [...ids].map((id) => ({
    userId: id,
    username: room.players.find((p) => p.userId === id)?.username ?? game.history.flatMap((h) => h.results).find((r) => r.userId === id)?.username ?? 'Player',
  }));

  return (
    <div className="page">
      <TopBar title="Scoreboard" sub={`${game.roundsPlayed} of ${game.totalRounds} rounds played`} back={`/room/${room.code}`} />
      <main className="stack">
        <section className="panel">
          <Scoreboard history={game.history} players={players} totals={game.totals} me={room.me} totalRounds={game.totalRounds} />
        </section>
        {[...game.history].reverse().map((h) => (
          <section key={h.number} className="panel">
            <h3 className="panel__title">Round {h.number}</h3>
            <ul className="mini-results">
              {h.results.map((r) => (
                <li key={r.userId}>
                  <RoleChip role={roleByName.get(r.roleName) ?? { name: r.roleName, color: 'slate', icon: 'star' }} small />
                  <span>{r.userId === room.me ? 'You' : r.username}</span>
                  <b>{money(r.earned)}</b>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
