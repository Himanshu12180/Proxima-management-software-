import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';

const LINKS = [
  ['/dashboard', 'Dashboard'],
  ['/bookings', 'Bookings'],
  ['/revenue', 'Revenue'],
  ['/staff', 'Staff'],
    ['/messages', 'Messages'],
  ['/settings', 'Settings'],
];

export default function Layout() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [settings, setSettings] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api('/api/settings')
      .then((s) => (s.mustChangePassword ? nav('/change-password') : setSettings(s)))
      .catch(() => { localStorage.removeItem('token'); nav('/'); });
  }, [nav]);

  useEffect(() => {
    if (settings) {
      document.documentElement.dataset.theme = settings.theme;
      localStorage.setItem('theme', settings.theme);
      if (settings.logoUrl) localStorage.setItem('salonLogoUrl', settings.logoUrl);
      else localStorage.removeItem('salonLogoUrl');
    }
  }, [settings]);

  // Page badlay tyare menu band
  useEffect(() => { setOpen(false); }, [pathname]);

  // Menu khule tyare: scroll lock + Esc thi band
  useEffect(() => {
    document.body.classList.toggle('no-scroll', open);
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Screen motu thay (desktop) to menu band
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 861px)');
    const onChange = () => { if (mq.matches) setOpen(false); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  function logout() {
    localStorage.removeItem('token');
    nav('/');
  }

  if (!settings) return <p style={{ padding: 20 }}>Rah jou...</p>;

  const brand = (
    <>
      {settings.logoUrl && <img src={settings.logoUrl} alt="logo" />}
      <strong>{settings.salonName}</strong>
    </>
  );

  return (
    <div className="app">
      <header className="topbar">
        <button
          type="button"
          className="burger"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen((o) => !o)}
        >
          <span /><span /><span />
        </button>
        <div className="brand">{brand}</div>
      </header>

      {open && <div className="overlay" onClick={() => setOpen(false)} />}

      <aside id="sidebar" className={'side' + (open ? ' open' : '')}>
        <div className="brand side-brand">{brand}</div>
        <nav className="links">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to}>{label}</NavLink>
          ))}
        </nav>
        <button className="ghost" onClick={logout}>Logout</button>
      </aside>

      <main className="main">
        <Outlet context={{ settings, setSettings }} />
      </main>
    </div>
  );
}