import { useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, CircleMinus, Plus, Shuffle, Trash2 } from 'lucide-react';
import RoleCard from './RoleCard.jsx';
import RoleIcon from './RoleIcon.jsx';
import { Sheet, Stepper, Toggle } from './ui.jsx';
import { PALETTE } from '../lib/roles.js';
import { money } from '../lib/format.js';

export const RULE_ICON = { swap: ArrowLeftRight, reshuffle: Shuffle, penalty: CircleMinus };
export const TIMER_OPTIONS = [0, 20, 30, 45, 60, 90];

/** Mirrors the server's validation so problems show before saving. */
export function configProblems(cfg, limits) {
  const problems = [];
  if (cfg.roles.some((r) => !r.name.trim())) problems.push('Every role needs a name.');
  const names = cfg.roles.map((r) => r.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) problems.push('Role names must be unique.');
  if (cfg.roles.filter((r) => r.enabled).length < limits.minRoles) problems.push(`Enable at least ${limits.minRoles} roles.`);
  return problems;
}

export function clampPlayers(cfg, limits) {
  const enabled = cfg.roles.filter((r) => r.enabled).length;
  return { ...cfg, maxPlayers: Math.max(limits.minPlayers, Math.min(cfg.maxPlayers, enabled)) };
}

export function RulePicker({ value, onChange, rules }) {
  return (
    <div className="rule-picker" role="radiogroup" aria-label="Wrong guess rule">
      {Object.entries(rules).map(([key, r]) => {
        const Icon = RULE_ICON[key];
        return (
          <button key={key} type="button" role="radio" aria-checked={value === key} className={`rule ${value === key ? 'is-on' : ''}`} onClick={() => onChange(key)}>
            <span className="rule__icon"><Icon size={18} /></span>
            <span className="rule__text">
              <b>{r.label}</b>
              <small>{r.description}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TimerPicker({ value, onChange }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Turn timer">
      {TIMER_OPTIONS.map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} className={`chip ${value === s ? 'is-on' : ''}`} onClick={() => onChange(s)}>
          {s ? `${s}s` : 'Off'}
        </button>
      ))}
    </div>
  );
}

export default function ConfigEditor({ value: cfg, onChange, meta, minPlayers = 3 }) {
  const { limits, rules, icons, colors } = meta;
  const [styling, setStyling] = useState(null); // index of role whose look is being edited
  const set = (patch) => onChange(clampPlayers({ ...cfg, ...patch }, limits));
  const setRole = (i, patch) => set({ roles: cfg.roles.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const move = (i, d) => {
    const roles = cfg.roles.slice();
    [roles[i], roles[i + d]] = [roles[i + d], roles[i]];
    set({ roles });
  };
  const remove = (i) => set({ roles: cfg.roles.filter((_, j) => j !== i) });
  const add = () => {
    const used = new Set(cfg.roles.map((r) => r.name.toLowerCase()));
    let n = cfg.roles.length + 1;
    while (used.has(`role ${n}`)) n++;
    const role = {
      id: `custom${Date.now().toString(36)}`,
      name: `Role ${n}`,
      amount: 200,
      enabled: true,
      icon: icons[cfg.roles.length % icons.length],
      color: colors[cfg.roles.length % colors.length],
    };
    const roles = cfg.roles.slice();
    roles.splice(Math.max(0, roles.length - 1), 0, role); // keep the lowest role last
    set({ roles });
  };

  const enabledCount = cfg.roles.filter((r) => r.enabled).length;
  const problems = configProblems(cfg, limits);
  let rank = 0;

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel__head">
          <h3 className="panel__title">Roles &amp; money</h3>
          <span className="muted">{enabledCount} in play</span>
        </div>
        <p className="hint">Top of the list is the highest role. The chain runs top to bottom, so the last enabled role is the one everyone hunts — your Thief.</p>
        <ol className="role-list">
          {cfg.roles.map((r, i) => {
            const shownRank = r.enabled ? ++rank : null;
            return (
              <li key={r.id} className={`role-row ${r.enabled ? '' : 'is-off'}`}>
                <button type="button" className="role-row__look" onClick={() => setStyling(i)} aria-label={`Change icon and colour for ${r.name || 'role'}`}>
                  <RoleCard role={r} rank={shownRank ?? '–'} size="xs" showAmount={false} />
                </button>
                <div className="role-row__fields">
                  <input className="input input--name" value={r.name} maxLength={limits.maxNameLength} onChange={(e) => setRole(i, { name: e.target.value })} aria-label="Role name" placeholder="Role name" />
                  <label className="input input--money">
                    <span>₹</span>
                    <input inputMode="numeric" value={r.amount} onChange={(e) => setRole(i, { amount: Math.min(limits.maxAmount, Number(e.target.value.replace(/\D/g, '')) || 0) })} aria-label={`${r.name} amount`} />
                  </label>
                </div>
                <div className="role-row__tools">
                  <Toggle checked={r.enabled} onChange={(v) => setRole(i, { enabled: v })} label={`${r.name} in play`} />
                  <div className="role-row__order">
                    <button type="button" className="icon-btn icon-btn--sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp size={16} /></button>
                    <button type="button" className="icon-btn icon-btn--sm" disabled={i === cfg.roles.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown size={16} /></button>
                  </div>
                  <button type="button" className="icon-btn icon-btn--sm icon-btn--danger" disabled={cfg.roles.length <= limits.minRoles} onClick={() => remove(i)} aria-label={`Remove ${r.name}`}><Trash2 size={16} /></button>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className="btn btn--ghost btn--block" onClick={add} disabled={cfg.roles.length >= limits.maxRoles}>
          <Plus size={18} /> Add a role
        </button>
        {problems.length > 0 && (
          <ul className="problems" role="alert">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </section>

      <section className="panel">
        <h3 className="panel__title">Table</h3>
        <div className="setting">
          <div><b>Max players</b><small>Up to one per enabled role. With fewer players, the middle roles drop out.</small></div>
          <Stepper label="max players" value={cfg.maxPlayers} min={Math.max(limits.minPlayers, minPlayers)} max={Math.max(limits.minPlayers, enabledCount)} onChange={(v) => set({ maxPlayers: v })} />
        </div>
        <div className="setting">
          <div><b>Rounds</b><small>Scores add up across rounds.</small></div>
          <Stepper label="rounds" value={cfg.rounds} min={1} max={limits.maxRounds} onChange={(v) => set({ rounds: v })} />
        </div>
        <div className="setting">
          <div><b>Late joiners</b><small>Let friends join a running game. They’re dealt in next round.</small></div>
          <Toggle checked={cfg.allowLateJoin} onChange={(v) => set({ allowLateJoin: v })} label="Allow late joiners" />
        </div>
      </section>

      <section className="panel">
        <h3 className="panel__title">When someone guesses wrong</h3>
        <RulePicker value={cfg.wrongGuessRule} onChange={(v) => set({ wrongGuessRule: v })} rules={rules} />
        {cfg.wrongGuessRule === 'penalty' && (
          <div className="setting">
            <div><b>Penalty per miss</b><small>Taken from the guesser’s earnings this round.</small></div>
            <Stepper label="penalty" value={cfg.penaltyAmount} min={0} max={5000} step={50} format={money} onChange={(v) => set({ penaltyAmount: v })} />
          </div>
        )}
        <div className="setting">
          <div><b>Misses before reveal</b><small>After this many wrong guesses in one hunt, the target reveals themselves and play moves on.</small></div>
          <Stepper label="misses before reveal" value={cfg.maxMissesPerTurn} min={0} max={limits.maxMisses} format={(v) => (v ? v : 'Never')} onChange={(v) => set({ maxMissesPerTurn: v })} />
        </div>
      </section>

      <section className="panel">
        <h3 className="panel__title">Turn timer</h3>
        <p className="hint">If the seeker runs out of time, the game picks for them. Offline players are always auto-played after 20s.</p>
        <TimerPicker value={cfg.turnSeconds} onChange={(v) => set({ turnSeconds: v })} />
      </section>

      <Sheet open={styling !== null} onClose={() => setStyling(null)} label="Role look">
        {styling !== null && cfg.roles[styling] && (
          <div className="stack">
            <div className="look-preview">
              <RoleCard role={cfg.roles[styling]} rank={styling + 1} size="md" />
            </div>
            <h4 className="label">Icon</h4>
            <div className="swatches">
              {icons.map((ic) => (
                <button key={ic} type="button" className={`swatch swatch--icon ${cfg.roles[styling].icon === ic ? 'is-on' : ''}`} onClick={() => setRole(styling, { icon: ic })} aria-label={ic}>
                  <RoleIcon icon={ic} size={22} />
                </button>
              ))}
            </div>
            <h4 className="label">Colour</h4>
            <div className="swatches">
              {colors.map((c) => (
                <button key={c} type="button" className={`swatch ${cfg.roles[styling].color === c ? 'is-on' : ''}`} style={{ background: PALETTE[c]?.main }} onClick={() => setRole(styling, { color: c })} aria-label={c} />
              ))}
            </div>
            <button type="button" className="btn btn--gold btn--block" onClick={() => setStyling(null)}>Done</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
