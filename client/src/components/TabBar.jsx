import { NavLink } from 'react-router-dom';
import { History, Home, UserRound } from 'lucide-react';

export default function TabBar() {
  const items = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/history', label: 'History', icon: History },
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];
  return (
    <nav className="tabbar" aria-label="Main">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `tabbar__item ${isActive ? 'is-active' : ''}`}>
          <Icon size={22} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
