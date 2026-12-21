import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { useAuth } from '../state/auth.jsx';
import { useDraft } from '../state/draft.jsx';
import { useRoom } from '../state/room.jsx';
import { useToast } from '../state/toast.jsx';
import { api } from '../lib/api.js';
import { Spinner, Toggle, TopBar } from '../components/ui.jsx';
import ConfigEditor, { configProblems } from '../components/ConfigEditor.jsx';

/**
 * Full roles & rules editor.
 *  mode="draft": edits the config of a room that is about to be created.
 *  mode="room":  the host edits the live room's config from the lobby.
 */
export default function Customize({ mode = 'draft' }) {
  const { meta, setSavedConfig } = useAuth();
  const draftCtx = useDraft();
  const { room, emit } = useRoom();
  const toast = useToast();
  const nav = useNavigate();
  const initial = mode === 'room' ? room?.config : draftCtx.draft;
  const [cfg, setCfg] = useState(() => (initial ? structuredClone(initial) : null));
  const [asDefault, setAsDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!meta || !cfg) return <div className="boot"><Spinner /></div>;

  const back = mode === 'room' ? `/room/${room.code}` : '/create';
  const problems = configProblems(cfg, meta.limits);
  const playersHere = mode === 'room' ? room.players.filter((p) => !p.left).length : 3;

  const save = async () => {
    setBusy(true);
    try {
      let saved = cfg;
      if (mode === 'room') saved = (await emit('room:config', { config: cfg })).config;
      else draftCtx.setDraft(cfg);
      if (asDefault) {
        const res = await api('/me/config', { method: 'PUT', body: { config: saved } });
        setSavedConfig(res.config);
      }
      toast(mode === 'room' ? 'Settings updated for everyone.' : 'Saved.', 'success');
      nav(back);
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="page page--footer">
      <TopBar
        title="Roles & rules"
        sub={mode === 'room' ? `Room ${room.code}` : 'New room'}
        back={back}
        right={
          <button type="button" className="icon-btn" onClick={() => setCfg(structuredClone(meta.defaultConfig))} aria-label="Reset to default" title="Reset to default">
            <RotateCcw size={18} />
          </button>
        }
      />
      <main>
        <ConfigEditor value={cfg} onChange={setCfg} meta={meta} minPlayers={playersHere} />
      </main>
      <footer className="footer-bar">
        <label className="footer-bar__check">
          <Toggle checked={asDefault} onChange={setAsDefault} label="Save as my default" />
          <span>Save as my default setup</span>
        </label>
        <button type="button" className="btn btn--gold btn--block btn--lg" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Saving…' : mode === 'room' ? 'Save for this room' : 'Save'}
        </button>
      </footer>
    </div>
  );
}
