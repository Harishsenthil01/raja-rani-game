import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../state/auth.jsx';
import { CardFan, Wordmark } from '../components/Logo.jsx';

export default function Auth() {
  const { authenticate } = useAuth();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authenticate(mode, username.trim(), password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <section className="auth__hero">
        <CardFan size="md" />
        <Wordmark />
        <p className="auth__tag">The chit game from every summer holiday — now online. Deal the cards, find the Rani, catch the Thief.</p>
      </section>

      <section className="auth__panel panel">
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setError(''); }}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => { setMode('register'); setError(''); }}>
            Create account
          </button>
        </div>

        <form onSubmit={submit} className="form">
          <label className="field">
            <span>Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="e.g. raja_ravi" required minLength={3} maxLength={20} />
            {mode === 'register' && <small>3–20 letters, numbers or _ . Friends will see this name.</small>}
          </label>
          <label className="field">
            <span>Password</span>
            <div className="field__affix">
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} placeholder="At least 6 characters" />
              <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && <p className="form__error" role="alert">{error}</p>}
          <button className="btn btn--gold btn--block btn--lg" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </section>
    </main>
  );
}
