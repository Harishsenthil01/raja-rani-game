import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { hueFor } from '../lib/format.js';

export function Avatar({ name = '?', size = 40, online, ring }) {
  const hue = hueFor(name);
  return (
    <span
      className={`avatar ${ring ? 'avatar--ring' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.42, '--hue': hue }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
      {online !== undefined && <i className={`avatar__dot ${online ? 'is-on' : ''}`} />}
    </span>
  );
}

export function TopBar({ title, back, right, sub }) {
  const nav = useNavigate();
  return (
    <header className="topbar">
      <div className="topbar__side">
        {back !== false && (
          <button type="button" className="icon-btn" onClick={() => (typeof back === 'function' ? back() : back ? nav(back) : nav(-1))} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        )}
      </div>
      <div className="topbar__title">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="topbar__side topbar__side--right">{right}</div>
    </header>
  );
}

export function Sheet({ open, onClose, children, label }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" className="sheet__backdrop" aria-label="Close" onClick={onClose} />
      <div className="sheet__panel">
        <span className="sheet__grip" />
        {children}
      </div>
    </div>
  );
}

export function Stepper({ value, min, max, step = 1, onChange, format = (v) => v, label }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label={`Decrease ${label}`}>
        <Minus size={18} />
      </button>
      <output>{format(value)}</output>
      <button type="button" className="icon-btn" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label={`Increase ${label}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

/** Six visual boxes over one real input, so typing, paste and autofill all work. */
export function CodeInput({ value, onChange, length = 6, autoFocus, onComplete }) {
  const ref = useRef(null);
  const [focus, setFocus] = useState(false);
  return (
    <label className={`code-input ${focus ? 'is-focus' : ''}`}>
      <span className="sr-only">Room ID</span>
      <input
        ref={ref}
        value={value}
        autoFocus={autoFocus}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={length}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onChange={(e) => {
          const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, length);
          onChange(v);
          if (v.length === length) onComplete?.(v);
        }}
      />
      {Array.from({ length }, (_, i) => (
        <span key={i} className={`code-input__box ${i === Math.min(value.length, length - 1) && focus ? 'is-active' : ''} ${value[i] ? 'is-filled' : ''}`}>
          {value[i] ?? ''}
        </span>
      ))}
    </label>
  );
}

export function TimerRing({ deadline, total, serverNow, size = 44 }) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, [serverNow]);
  if (!deadline) return null;
  const left = Math.max(0, deadline - now);
  const frac = total ? Math.min(1, left / (total * 1000)) : 0;
  const r = 18;
  const c = 2 * Math.PI * r;
  const secs = Math.ceil(left / 1000);
  return (
    <span className={`timer ${secs <= 10 ? 'is-low' : ''}`} style={{ width: size, height: size }} aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} className="timer__track" />
        <circle cx="22" cy="22" r={r} className="timer__bar" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <b>{secs}</b>
    </span>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="spinner" role="status">
      <span />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={28} />}
      <h3>{title}</h3>
      {children}
    </div>
  );
}
