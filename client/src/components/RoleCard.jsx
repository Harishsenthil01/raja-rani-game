import { Crown } from 'lucide-react';
import RoleIcon from './RoleIcon.jsx';
import { roleStyle } from '../lib/roles.js';
import { money } from '../lib/format.js';

/**
 * Playing-card style role card. `faceDown` flips it with a 3D animation.
 * size: xs | sm | md | lg | xl
 */
export default function RoleCard({ role, rank, size = 'md', faceDown = false, showAmount = true, className = '', onClick, label }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`rcard rcard--${size} ${faceDown ? 'is-down' : ''} ${className}`}
      style={role ? roleStyle(role) : undefined}
      onClick={onClick}
      aria-label={label ?? (faceDown || !role ? 'Hidden card' : `${role.name} card`)}
    >
      <span className="rcard__inner">
        <span className="rcard__face rcard__front">
          {role && (
            <>
              <span className="rcard__corner rcard__corner--tl">
                <b>{rank ?? ''}</b>
                <RoleIcon icon={role.icon} />
              </span>
              <span className="rcard__corner rcard__corner--br">
                <b>{rank ?? ''}</b>
                <RoleIcon icon={role.icon} />
              </span>
              <span className="rcard__emblem">
                <RoleIcon icon={role.icon} strokeWidth={1.6} />
              </span>
              <span className="rcard__name">{role.name}</span>
              {showAmount && <span className="rcard__amount">{money(role.amount)}</span>}
            </>
          )}
        </span>
        <span className="rcard__face rcard__back">
          <span className="rcard__back-frame">
            <Crown strokeWidth={1.5} />
          </span>
        </span>
      </span>
    </Tag>
  );
}

/** Compact coloured chip for a role, for lists and tables. */
export function RoleChip({ role, small = false }) {
  if (!role) return null;
  return (
    <span className={`rchip ${small ? 'rchip--sm' : ''}`} style={roleStyle(role)}>
      <RoleIcon icon={role.icon} size={small ? 12 : 14} strokeWidth={2.2} />
      {role.name}
    </span>
  );
}
