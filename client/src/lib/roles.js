// Visual identity for role colours. `ink` is for text on the light card face.
export const PALETTE = {
  gold: { main: '#E8B33A', soft: '#FFF1CC', ink: '#7A4E00', glow: 'rgba(232,179,58,.55)' },
  rose: { main: '#E0567A', soft: '#FFE1E9', ink: '#8C1D3D', glow: 'rgba(224,86,122,.5)' },
  teal: { main: '#1FA39A', soft: '#D6F5F1', ink: '#0B5A55', glow: 'rgba(31,163,154,.5)' },
  blue: { main: '#3B7BE0', soft: '#DFEAFE', ink: '#173F86', glow: 'rgba(59,123,224,.5)' },
  slate: { main: '#5B6478', soft: '#E6E8EE', ink: '#2B3140', glow: 'rgba(120,130,150,.45)' },
  violet: { main: '#8B5CF6', soft: '#ECE4FF', ink: '#4A239E', glow: 'rgba(139,92,246,.5)' },
  orange: { main: '#F08A24', soft: '#FFE9D2', ink: '#86430A', glow: 'rgba(240,138,36,.5)' },
  green: { main: '#3FAE5A', soft: '#DDF4E2', ink: '#1B5E2C', glow: 'rgba(63,174,90,.5)' },
  red: { main: '#D9443B', soft: '#FDE0DE', ink: '#7E1C16', glow: 'rgba(217,68,59,.5)' },
  cyan: { main: '#19A7C9', soft: '#D7F3FA', ink: '#0A5466', glow: 'rgba(25,167,201,.5)' },
};

export const paletteOf = (role) => PALETTE[role?.color] ?? PALETTE.slate;

export const roleStyle = (role) => {
  const p = paletteOf(role);
  return { '--role': p.main, '--role-soft': p.soft, '--role-ink': p.ink, '--role-glow': p.glow };
};

export const RULE_ICONS = { swap: 'ArrowLeftRight', reshuffle: 'Shuffle', penalty: 'CircleMinus' };
