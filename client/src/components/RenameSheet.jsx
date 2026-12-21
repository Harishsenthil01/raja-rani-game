import { useState } from 'react';
import { useAuth } from '../state/auth.jsx';
import { useToast } from '../state/toast.jsx';
import { Sheet } from './ui.jsx';

export default function RenameSheet({ open, onClose }) {
  const { user, rename } = useAuth();
  const toast = useToast();
  const [value, setValue] = useState(user.username);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await rename(value.trim());
      toast(`You’re now ${u.username}. Use this name to sign in.`, 'success');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} label="Change your name">
      <form className="stack" onSubmit={save}>
        <h3 className="sheet__title">Change your name</h3>
        <label className="field">
          <span>Player name</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={20} autoFocus onFocus={(e) => e.target.select()} autoCapitalize="none" spellCheck={false} />
          <small>3–20 letters, numbers or _ . This is also your sign-in name. Past games keep the old name.</small>
        </label>
        {error && <p className="form__error" role="alert">{error}</p>}
        <div className="row">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn--gold" disabled={busy || value.trim() === user.username}>{busy ? 'Saving…' : 'Save name'}</button>
        </div>
      </form>
    </Sheet>
  );
}
