import RoleCard from './RoleCard.jsx';

const FAN = [
  { id: 'police', name: 'Police', amount: 100, icon: 'shield', color: 'blue' },
  { id: 'mandri', name: 'Mandri', amount: 300, icon: 'scroll', color: 'teal' },
  { id: 'raja', name: 'Raja', amount: 1000, icon: 'crown', color: 'gold' },
  { id: 'rani', name: 'Rani', amount: 500, icon: 'tiara', color: 'rose' },
  { id: 'thief', name: 'Thief', amount: 0, icon: 'mask', color: 'slate' },
];

/** A fanned hand of the five classic cards. */
export function CardFan({ size = 'sm' }) {
  return (
    <div className={`fan fan--${size}`} aria-hidden="true">
      {FAN.map((r, i) => (
        <span key={r.id} className="fan__card" style={{ '--i': i - 2, '--y': Math.abs(i - 2), zIndex: 5 - Math.abs(i - 2) }}>
          <RoleCard role={r} rank={[4, 3, 1, 2, 5][i]} size={size} showAmount={false} />
        </span>
      ))}
    </div>
  );
}

export function Wordmark({ small }) {
  return (
    <div className={`wordmark ${small ? 'wordmark--sm' : ''}`}>
      <span>Raja</span>
      <span>Rani</span>
    </div>
  );
}
