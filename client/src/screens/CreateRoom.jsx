import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../state/auth.jsx';
import { useDraft } from '../state/draft.jsx';
import { useRoom } from '../state/room.jsx';
import { useToast } from '../state/toast.jsx';
import { Sheet, Spinner, Stepper, TopBar } from '../components/ui.jsx';
import RoleCard from '../components/RoleCard.jsx';
import { RulePicker, TimerPicker, clampPlayers, configProblems } from '../components/ConfigEditor.jsx';

export default function CreateRoom() {
  const { meta, savedConfig } = useAuth();
  const { draft, setDraft, reset } = useDraft();
  const { emit, room } = useRoom();
  const toast = useToast();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  if (!meta || !draft) return <div className="boot"><Spinner /></div>;

  const set = (patch) => setDraft(clampPlayers({ ...draft, ...patch }, meta.limits));
  const presets = [
    { key: 'classic', label: 'Classic', cfg: meta.defaultConfig },
    { key: 'quick', label: 'Quick · 3 rounds', cfg: { ...meta.defaultConfig, rounds: 3, turnSeconds: 30 } },
    { key: 'long', label: 'Long night · 10', cfg: { ...meta.defaultConfig, rounds: 10 } },
    ...(savedConfig ? [{ key: 'saved', label: 'My saved setup', cfg: savedConfig }] : []),
  ];
  const enabled = draft.roles.filter((r) => r.enabled);
  const problems = configProblems(draft, meta.limits);

  const inGame = room && ['playing', 'round_end'].includes(room.status);
  const create = async (force = false) => {
    // Browser confirm() dialogs are blocked in some embedded browsers, so ask in-app.
    if (inGame && !force) return setConfirmLeave(true);
    setConfirmLeave(false);
    setBusy(true);
    try {
      const { code } = await emit('room:create', { config: draft });
      sessionStorage.removeItem('rr.draft');
      nav(`/room/${code}`, { replace: true });
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="page page--footer">
      <TopBar title="Create room" back="/" />
      <main className="stack">
        <div className="chips chips--scroll" role="group" aria-label="Presets">
          {presets.map((p) => (
            <button key={p.key} type="button" className="chip" onClick={() => reset(p.cfg)}>{p.label}</button>
          ))}
        </div>

        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">The deck</h3>
            <Link to="/create/customize" className="link-btn"><SlidersHorizontal size={16} /> Customize</Link>
          </div>
          <div className="deck-row">
            {enabled.map((r, i) => (
              <RoleCard key={r.id} role={r} rank={i + 1} size="sm" />
            ))}
          </div>
          <Link to="/create/customize" className="row-link">
            <span>Rename roles, change amounts, add or remove roles</span>
            <ChevronRight size={18} />
          </Link>
        </section>

        <section className="panel">
          <h3 className="panel__title">Table</h3>
          <div className="setting">
            <div><b>Players</b><small>Room size. You can start with 3 or more.</small></div>
            <Stepper label="players" value={draft.maxPlayers} min={meta.limits.minPlayers} max={Math.max(meta.limits.minPlayers, enabled.length)} onChange={(v) => set({ maxPlayers: v })} />
          </div>
          <div className="setting">
            <div><b>Rounds</b><small>Money adds up round after round.</small></div>
            <Stepper label="rounds" value={draft.rounds} min={1} max={meta.limits.maxRounds} onChange={(v) => set({ rounds: v })} />
          </div>
        </section>

        <section className="panel">
          <h3 className="panel__title">Wrong guess</h3>
          <RulePicker value={draft.wrongGuessRule} onChange={(v) => set({ wrongGuessRule: v })} rules={meta.rules} />
        </section>

        <section className="panel">
          <h3 className="panel__title">Turn timer</h3>
          <TimerPicker value={draft.turnSeconds} onChange={(v) => set({ turnSeconds: v })} />
        </section>
      </main>
      <footer className="footer-bar">
        {problems[0] && <p className="form__error">{problems[0]} <Link to="/create/customize">Fix</Link></p>}
        <button type="button" className="btn btn--gold btn--block btn--lg" disabled={busy || problems.length > 0} onClick={() => create()}>
          {busy ? 'Creating…' : 'Create room & get Room ID'}
        </button>
      </footer>
      <Sheet open={confirmLeave} onClose={() => setConfirmLeave(false)} label="Leave current game">
        <div className="stack">
          <h3 className="sheet__title">You’re still in a game</h3>
          <p className="muted">Room {room?.code} is in round {room?.round?.number ?? '–'}. Creating a new room takes you out of it — the others can keep playing.</p>
          <div className="row">
            <Link className="btn btn--ghost" to={`/room/${room?.code}`}>Back to game</Link>
            <button type="button" className="btn btn--gold" onClick={() => create(true)}>Leave &amp; create</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
