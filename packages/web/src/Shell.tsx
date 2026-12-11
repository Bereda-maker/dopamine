import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Icon } from './icons';
import { useAuth } from './lib/auth';
import { patch } from './lib/api';
import { applyTheme, type ThemeChoice } from './lib/theme';
import { Avatar, Button, IconButton, LinkButton, Logo, Menu, SearchBox, Skeleton } from './ui';

function SubmitLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  const { me } = useAuth();
  const to = !me ? '/auth?next=%2Fcreator%2Fapply' : me.roles.includes('creator') ? '/creator/studio' : '/creator/apply';
  return <Link to={to} className={className} onClick={onClick}>Submit</Link>;
}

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

function MarketingHeader() {
  const [announcementOpen, setAnnouncementOpen] = useState(true);
  return <>
    {announcementOpen && <aside className="announcement-bar" aria-label="Latest announcement">
      <div className="announcement-content">
        <span className="announcement-pill"><Icon name="wand" size={14} />EXPLORE GAME</span>
        <span className="announcement-copy"><b>A new way to play together</b><span>is here.</span></span>
        <Link className="announcement-action" to="/auth?mode=up"><span>Join</span><span className="announcement-arrow" aria-hidden="true">→</span></Link>
        <button className="announcement-dismiss" type="button" aria-label="Dismiss announcement" onClick={() => setAnnouncementOpen(false)}><Icon name="x" size={15} /></button>
      </div>
    </aside>}
    <header className="header marketing-header">
      <Logo />
      <nav className="marketing-nav" aria-label="Main navigation">
        <Menu trigger={({ toggle, open }) => <button className="marketing-nav-link marketing-discover-trigger" type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open}><span>Discover</span><span className="nav-chevron" aria-hidden="true"><Icon name="chevron" size={14} /></span></button>}>
          {(close) => <>
            <div className="discover-menu-intro"><span className="discover-menu-kicker">DISCOVER YOUR NEXT OBSESSION</span><strong>Play something unexpected.</strong><span>Fresh worlds, clever challenges, and games made to bring people together.</span></div>
            <Link to="#featured-games" role="menuitem" onClick={close}><Icon name="compass" size={17} /><span><b>Featured games</b><small>Handpicked places to start</small></span><span className="discover-menu-arrow" aria-hidden="true">↗</span></Link>
            <Link to="#how-it-works" role="menuitem" onClick={close}><Icon name="users" size={17} /><span><b>Play together</b><small>See how Dopamine works</small></span><span className="discover-menu-arrow" aria-hidden="true">↗</span></Link>
            <Link to="#creators" role="menuitem" onClick={close}><Icon name="wand" size={17} /><span><b>Creator spotlight</b><small>Meet the people making worlds</small></span><span className="discover-menu-arrow" aria-hidden="true">↗</span></Link>
          </>}
        </Menu>
        <a href="#how-it-works">How it works</a><a href="#creators">For creators</a><a href="#about">About</a>
      </nav>
      <div className="header-spacer" />
      <ThemeToggle />
      <Link to="/auth" className="marketing-signin">Log in</Link>
      <Link to="/auth?mode=up" className="btn primary marketing-join">Get early access <span aria-hidden="true">→</span></Link>
      <span className="marketing-mobile-menu"><Menu trigger={({ toggle, open }) => <button className="icon-btn" type="button" onClick={toggle} aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-haspopup="menu" aria-expanded={open}><Icon name={open ? 'x' : 'menu'} /></button>}>
        {(close) => <><a href="#featured-games" role="menuitem" onClick={close}>Discover</a><a href="#how-it-works" role="menuitem" onClick={close}>How it works</a><a href="#creators" role="menuitem" onClick={close}>For creators</a><a href="#about" role="menuitem" onClick={close}>About</a><Link to="/auth" role="menuitem" onClick={close}>Log in</Link></>}
      </Menu></span>
    </header>
  </>;
}

export function PlayerShell() {
  const { me, logout } = useAuth(); const unread = me?.unreadNotifications ?? 0; const { pathname } = useLocation();
  const onPrompts = pathname.startsWith('/prompts') || pathname.startsWith('/academy');
  const studio = me?.roles.includes('creator') ? '/creator/studio' : '/prompts';
  const nav = [{ to: '/', label: 'Home', icon: 'home', end: true }, { to: '/explore', label: 'Explore', icon: 'compass' }, { to: '/following', label: 'Following', icon: 'heart' }, { to: '/activity', label: 'Activity', icon: 'bell' }];
  return (
    <div className={`app ${!me && pathname === '/' ? 'app-marketing' : ''}`}>
      <a href="#main" className="skip">Skip to content</a>
      {!me && pathname === '/' ? <MarketingHeader /> : <header className="header">
        <Logo />
        <div className="seg" role="group" aria-label="Library"><Link to="/" className={!onPrompts ? 'on' : ''} aria-current={!onPrompts ? 'page' : undefined}>Games</Link><Link to="/prompts" className={onPrompts ? 'on' : ''} aria-current={onPrompts ? 'page' : undefined}>Prompts</Link></div>
        <nav className="nav-top hide-sm" aria-label="Primary">
          {me && <NavLink to="/following" className="nav-link">Following</NavLink>}
          <NavLink to={studio} className="nav-link">Studio</NavLink>
          <NavLink to="/academy" className="nav-link">Academy<span className="nav-badge">NEW</span></NavLink>
          <Link to="/prompts#pricing" className="nav-link">Pricing</Link>
          <SubmitLink className="nav-link" />
          <NavLink to="/help" className="nav-link">Help</NavLink>
        </nav>
        <div className="header-spacer" />
        <ThemeToggle />
        <span className="hide-xxs"><IconButton icon="search" label="Search games" to="/explore?focus=1" /></span>
        <span className="only-sm"><Menu trigger={({ toggle, open }) => <button className="icon-btn" onClick={toggle} aria-label="Menu" aria-haspopup="menu" aria-expanded={open}><Icon name="menu" /></button>}>
          {(close) => (<>
            {me && <Link to="/following" role="menuitem" onClick={close}>Following</Link>}
            <Link to={studio} role="menuitem" onClick={close}>Studio</Link><Link to="/academy" role="menuitem" onClick={close}>Academy <span className="nav-badge">NEW</span></Link>
            <Link to="/prompts#pricing" role="menuitem" onClick={close}>Pricing</Link><SubmitLink onClick={close} /><Link to="/help" role="menuitem" onClick={close}>Help</Link>
            {!me && <><Link to="/auth" role="menuitem" onClick={close}>Sign in</Link><Link to="/auth?mode=up" role="menuitem" onClick={close}><b>Sign up</b></Link></>}
          </>)}
        </Menu></span>
        {me ? (
          <>
            <IconButton icon="bell" label="Notifications" to="/activity" badge={unread} />
            <Menu trigger={({ toggle, open }) => <button className="icon-btn" onClick={toggle} aria-label="Account menu" aria-haspopup="menu" aria-expanded={open}><Avatar name={me.profile.displayName} color={me.profile.avatarColor} size={36} /></button>}>
              {(close) => (
                <>
                  <div style={{ padding: '8px 12px' }}><b>{me.profile.displayName}</b><div className="tiny muted">@{me.username}</div></div>
                  <Link to="/me" role="menuitem" onClick={close}><Icon name="user" size={18} />Profile</Link>
                  <Link to="/saved" role="menuitem" onClick={close}><Icon name="bookmark" size={18} />Saved games</Link>
                  <Link to="/settings" role="menuitem" onClick={close}><Icon name="settings" size={18} />Settings</Link>
                  {me.roles.includes('creator') ? <Link to="/creator/studio" role="menuitem" onClick={close}><Icon name="wand" size={18} />Prompt Studio</Link> : <Link to="/creator/apply" role="menuitem" onClick={close}><Icon name="wand" size={18} />Become a creator</Link>}
                  {(me.roles.includes('admin') || me.roles.includes('moderator')) && <Link to="/admin" role="menuitem" onClick={close}><Icon name="shield" size={18} />Admin</Link>}
                  <Link to="/help" role="menuitem" onClick={close}><Icon name="info" size={18} />Help and support</Link>
                  <button role="menuitem" onClick={() => { close(); void logout(); }}><Icon name="logout" size={18} />Sign out</button>
                </>
              )}
            </Menu>
          </>
        ) : <Link to="/auth?mode=up" className="cta-lg hide-xs" style={{ minHeight: 40, padding: '8px 20px', fontSize: '.95rem' }}>Sign up</Link>}
      </header>}
      <main id="main" className="shell-main" tabIndex={-1}><Outlet /></main>
      {me && <nav className="bottom-nav" aria-label="Primary">
        {[...nav, { to: '/me', label: 'Profile', icon: 'user' }].map((n) => (
          <NavLink key={n.to} to={n.to} end={(n as any).end}>
            <Icon name={n.icon} />{n.label}{n.to === '/activity' && unread > 0 && <span className="dot" aria-hidden>{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
        ))}
      </nav>}
    </div>
  );
}

/** Separate chrome for the creator and admin applications. */
export function AreaShell({ area, links }: { area: 'Creator studio' | 'Admin'; links: { to: string; label: string; end?: boolean }[] }) {
  return (
    <div className="app">
      <a href="#main" className="skip">Skip to content</a>
      <header className="header" style={{ flexWrap: 'wrap' }}>
        <Logo to={area === 'Admin' ? '/admin' : '/creator'} /><span className="badge brand">{area}</span>
        <div className="header-spacer" /><Link to="/" className="btn ghost sm">Back to Dopamine</Link>
      </header>
      <main id="main" className="shell-main" tabIndex={-1} style={{ paddingBottom: 64 }}>
        <nav className="admin-nav" aria-label={`${area} sections`}>{links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className="nav-link">{l.label}</NavLink>)}</nav>
        <Outlet />
      </main>
    </div>
  );
}

export function Protected({ children, role }: { children: React.ReactNode; role?: string | string[] }) {
  const { me, loading } = useAuth(); const loc = useLocation();
  if (loading) return <div style={{ padding: 24 }} role="status" aria-label="Loading"><Skeleton h={200} /></div>;
  if (!me) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  const roles = role ? (Array.isArray(role) ? role : [role]) : [];
  if (roles.length && !roles.some((r) => me.roles.includes(r))) {
    return (
      <div className="shell-main"><div className="empty"><Icon name="lock" size={40} /><h2>You do not have access to this area</h2><p className="text2">{roles.includes('creator') ? 'Apply to become a creator to use the studio.' : 'This area is for Dopamine staff.'}</p>
        <div className="row">{roles.includes('creator') && <LinkButton to="/creator/apply" variant="primary">Apply as a creator</LinkButton>}<LinkButton to="/">Go home</LinkButton></div></div></div>
    );
  }
  return <>{children}</>;
}
export const _unused = Button;
