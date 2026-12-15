import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import Logo from './Logo';
import { LibraryIcon, LogOut, NotesIcon } from './icons';
import '../styles/theme.css';
import './AppShell.css';

// Sidebar + top bar used by the main app screens. `topbar` is rendered in the header strip.
export default function AppShell({ topbar, children }) {
  const { logout } = useAuth();
  const [email, setEmail] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/auth/me')
      .then((data) => { if (!cancelled) setEmail(data.user.email); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="dg dg-shell">
      <aside className="dg-side">
        <div className="dg-brand"><Logo /> Dogear</div>

        <nav className="dg-nav" aria-label="Main">
          <NavLink to="/" end className={({ isActive }) => `dg-nav-item${isActive ? ' active' : ''}`}>
            <LibraryIcon /> Library
          </NavLink>
          <span className="dg-nav-item disabled" aria-disabled="true">
            <NotesIcon /> Notes <em>Soon</em>
          </span>
        </nav>

        <div className="dg-user">
          <span className="dg-avatar">{(email[0] || '?').toUpperCase()}</span>
          <span className="dg-user-email" title={email}>{email || '\u00A0'}</span>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out"><LogOut /></button>
        </div>
      </aside>

      <div className="dg-main">
        <header className="dg-mobilebar">
          <div className="dg-brand"><Logo /> Dogear</div>
          <button className="icon-btn" onClick={logout} aria-label="Log out"><LogOut /></button>
        </header>
        {topbar && <div className="dg-topbar">{topbar}</div>}
        <main className="dg-content">{children}</main>
      </div>
    </div>
  );
}
