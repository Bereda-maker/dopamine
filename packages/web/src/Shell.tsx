import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Icon } from './icons';
import { useAuth } from './lib/auth';
import { patch } from './lib/api';
import { applyTheme, type ThemeChoice } from './lib/theme';
import { Avatar, Button, IconButton, LinkButton, Logo, Menu, Skeleton } from './ui';

function ThemeToggle() {
  const { me, refresh } = useAuth();
  const accountTheme = me?.settings.accessibility.theme;
  const [light, setLight] = useState(false);
  useEffect(() => {
    if (accountTheme === 'LIGHT') setLight(true);
    else if (accountTheme === 'DARK') setLight(false);
    else setLight(getComputedStyle(document.documentElement).colorScheme === 'light');
  }, [me?.id, accountTheme]);
  const toggle = () => {
    const next: ThemeChoice = light ? 'DARK' : 'LIGHT';
    applyTheme(next);
    setLight(next === 'LIGHT');
    if (me) void patch('/me/settings', { accessibility: { theme: next } }).then(() => refresh()).catch(() => {});
  };
  return <button className="icon-btn theme-toggle" type="button" onClick={toggle} aria-label="Night mode" aria-pressed={!light} title={light ? 'Switch to night mode' : 'Switch to light mode'}><Icon name={light ? 'moon' : 'sun'} /><span className="sr-only">{light ? 'Night theme is off' : 'Night theme is on'}</span></button>;
}

function AnnouncementBar() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return <aside className="announcement-bar" aria-label="Latest announcement">
    <div className="announcement-content">
      <span className="announcement-pill"><Icon name="wand" size={14} />EXPLORE GAME</span>
      <span className="announcement-copy"><b>A new way to play together</b><span>is here.</span></span>
      <Link className="announcement-action" to="/auth?mode=up"><span>Join</span><span className="announcement-arrow" aria-hidden="true">→</span></Link>
      <button className="announcement-dismiss" type="button" aria-label="Dismiss announcement" onClick={() => setOpen(false)}><Icon name="x" size={15} /></button>
    </div>
  </aside>;
}

function SiteHeader() {
  const { me, logout } = useAuth();
  const unread = me?.unreadNotifications ?? 0;
  const studio = me?.roles.includes('creator') ? '/creator/studio' : '/prompts';
  const links = [
    { to: '/', label: 'Home', end: true },
    { to: studio, label: 'Studio' },
    { to: '/how-it-works', label: 'How it works' },
    { to: '/prompts#pricing', label: 'Pricing' },
    { to: '/help', label: 'Help' },
    { to: '/contact', label: 'Contact' },
    { to: '/about', label: 'About' },
  ];
  return <header className="header marketing-header">
    <Logo />
    <nav className="marketing-nav" aria-label="Main navigation">
      <NavLink to="/" end>Home</NavLink>
      <NavLink to={studio} end>Studio</NavLink>
      <NavLink to="/how-it-works">How it works</NavLink>
      <NavLink to="/pricing">Pricing</NavLink>
      <NavLink to="/help">Help</NavLink>
      <NavLink to="/contact">Contact</NavLink>
      <NavLink to="/about">About</NavLink>
    </nav>
    <div className="header-spacer" />
    <ThemeToggle />
    <span className="marketing-search"><IconButton icon="search" label="Search games" to="/explore?focus=1" /></span>
    <span className="marketing-mobile-menu"><Menu trigger={({ toggle, open }) => <button className="icon-btn" type="button" onClick={toggle} aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-haspopup="menu" aria-expanded={open}><Icon name={open ? 'x' : 'menu'} /></button>}>
      {(close) => <>
        {links.map((link) => <Link key={link.label} to={link.to} role="menuitem" onClick={close}>{link.label}</Link>)}
        {!me && <Link to="/auth" role="menuitem" onClick={close}>Sign in</Link>}
      </>}
    </Menu></span>
    {me ? <>
      <IconButton icon="bell" label="Notifications" to="/activity" badge={unread} />
      <Menu trigger={({ toggle, open }) => <button className="icon-btn" type="button" onClick={toggle} aria-label="Account menu" aria-haspopup="menu" aria-expanded={open}><Avatar name={me.profile.displayName} color={me.profile.avatarColor} image={me.profile.avatarUrl} size={36} /></button>}>
        {(close) => <>
          <div style={{ padding: '8px 12px' }}><b>{me.profile.displayName}</b><div className="tiny muted">@{me.username}</div></div>
          <Link to="/me" role="menuitem" onClick={close}><Icon name="user" size={18} />Profile</Link>
          <Link to="/saved" role="menuitem" onClick={close}><Icon name="bookmark" size={18} />Saved games</Link>
          <Link to="/settings" role="menuitem" onClick={close}><Icon name="settings" size={18} />Settings</Link>
          {me.roles.includes('creator') ? <Link to="/creator/studio" role="menuitem" onClick={close}><Icon name="wand" size={18} />Prompt Studio</Link> : <Link to="/creator/apply" role="menuitem" onClick={close}><Icon name="wand" size={18} />Become a creator</Link>}
          {(me.roles.includes('admin') || me.roles.includes('moderator')) && <Link to="/admin" role="menuitem" onClick={close}><Icon name="shield" size={18} />Admin</Link>}
          <Link to="/help" role="menuitem" onClick={close}><Icon name="info" size={18} />Help and support</Link>
          <button role="menuitem" onClick={() => { close(); void logout(); }}><Icon name="logout" size={18} />Sign out</button>
        </>}
      </Menu>
    </> : <Link to="/auth?mode=up" className="btn marketing-join">Sign up</Link>}
  </header>;
}

export function PlayerShell() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const isLanding = !me && pathname === '/';
  return <div className={`app ${isLanding ? 'app-marketing' : ''}`}>
    <a href="#main" className="skip">Skip to content</a>
    {!me && <AnnouncementBar />}
    <SiteHeader />
    <main id="main" className="shell-main" tabIndex={-1}><Outlet /></main>
    {me && <nav className="bottom-nav" aria-label="Primary">
      {[{ to: '/', label: 'Home', icon: 'home', end: true }, { to: '/following', label: 'Following', icon: 'heart' }, { to: '/explore', label: 'Explore', icon: 'compass' }, { to: '/activity', label: 'Activity', icon: 'bell' }, { to: '/me', label: 'Profile', icon: 'user' }].map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end}><Icon name={n.icon} />{n.label}{n.to === '/activity' && me.unreadNotifications > 0 && <span className="dot" aria-hidden>{me.unreadNotifications > 9 ? '9+' : me.unreadNotifications}</span>}</NavLink>
      ))}
    </nav>}
  </div>;
}

/** Creator and admin areas retain their section tabs beneath the shared site navigation. */
export function AreaShell({ area, links }: { area: 'Creator studio' | 'Admin'; links: { to: string; label: string; end?: boolean }[] }) {
  const { me } = useAuth();
  const isAdmin = area === 'Admin';
  return <div className="app">
    <a href="#main" className="skip">Skip to content</a>
    {!me && <AnnouncementBar />}
    <SiteHeader />
    <main id="main" className="shell-main" tabIndex={-1} style={{ paddingBottom: 64 }}>
      <section className={`workspace-banner ${isAdmin ? 'workspace-banner-admin' : 'workspace-banner-creator'}`}>
        <div className="workspace-banner-copy">
          <span className="workspace-kicker"><Icon name={isAdmin ? 'shield' : 'wand'} size={14} />{area}</span>
          <h1>{isAdmin ? 'Keep the platform healthy.' : `Make something worth sharing, ${me?.profile.displayName?.split(' ')[0] ?? 'creator'}.`}</h1>
          <p>{isAdmin ? 'A focused command center for review, trust and growth.' : 'Your creative workspace for building, testing and publishing multiplayer games.'}</p>
        </div>
        <div className="workspace-banner-orb" aria-hidden><span>{isAdmin ? 'OPS' : 'LAB'}</span></div>
      </section>
      <nav className="admin-nav workspace-nav" aria-label={`${area} sections`}>
        <span className="workspace-nav-label">Workspace</span>
        {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className="nav-link">{l.label}</NavLink>)}
      </nav>
      <Outlet />
    </main>
  </div>;
}

export function Protected({ children, role }: { children: React.ReactNode; role?: string | string[] }) {
  const { me, loading } = useAuth(); const loc = useLocation();
  if (loading) return <div style={{ padding: 24 }} role="status" aria-label="Loading"><Skeleton h={200} /></div>;
  if (!me) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  const roles = role ? (Array.isArray(role) ? role : [role]) : [];
  if (roles.length && !roles.some((r) => me.roles.includes(r))) {
    return <div className="shell-main"><div className="empty"><Icon name="lock" size={40} /><h2>You do not have access to this area</h2><p className="text2">{roles.includes('creator') ? 'Apply to become a creator to use the studio.' : 'This area is for Dopamine staff.'}</p>
      <div className="row">{roles.includes('creator') && <LinkButton to="/creator/apply" variant="primary">Apply as a creator</LinkButton>}<LinkButton to="/">Go home</LinkButton></div></div></div>;
  }
  return <>{children}</>;
}
export const _unused = Button;
