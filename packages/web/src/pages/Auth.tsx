import { useState } from 'react';
import { Navigate, useSearchParams, useNavigate } from 'react-router-dom';
import { ApiErr, post, type Me } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Field, Notice, Logo, usePageTitle } from '../ui';
import { Icon } from '../icons';

export default function Auth() {
  usePageTitle('Sign in'); const { me, signedIn } = useAuth(); const [sp] = useSearchParams(); const nav = useNavigate();
  const next = sp.get('next') && sp.get('next')!.startsWith('/') ? sp.get('next')! : '/';
  const [mode, setMode] = useState<'in' | 'up'>(sp.get('mode') === 'up' ? 'up' : 'in');
  const [f, setF] = useState({ email: '', username: '', password: '', age: false });
  const [errs, setErrs] = useState<Record<string, string>>({}); const [top, setTop] = useState(''); const [busy, setBusy] = useState(false);
  if (me) return <Navigate to={next} replace />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setTop(''); const er: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = 'Enter a valid email address.';
    if (mode === 'up') {
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(f.username)) er.username = 'Use 3 to 20 letters, numbers or underscores.';
      if (f.password.length < 10) er.password = 'Use at least 10 characters.';
      if (!f.age) er.age = 'You must be 18 or older to use Dopamine.';
    } else if (!f.password) er.password = 'Enter your password.';
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = mode === 'in' ? await post<{ me: Me }>('/auth/login', { email: f.email, password: f.password }) : await post<{ me: Me }>('/auth/register', { email: f.email, username: f.username, password: f.password, ageAttested: true });
      signedIn(r.me); nav(next, { replace: true });
    } catch (x) { setTop(x instanceof ApiErr ? x.message : 'Something went wrong.'); } finally { setBusy(false); }
  };
  const switchMode = (next: 'in' | 'up') => { setMode(next); setErrs({}); setTop(''); };
  return (
    <div className="auth-page">
      <div className="auth-topbar"><Logo /><span className="auth-topbar-note">Play. Connect. Create.</span></div>
      <div className="auth-layout">
        <section className="auth-story" aria-label="Why join Dopamine">
          <div className="auth-story-art" aria-hidden="true"><img src="/images/landing-hero-showcase-clean.webp" alt="" /><span className="auth-orb auth-orb-one" /><span className="auth-orb auth-orb-two" /></div>
          <div className="auth-story-copy">
            <span className="auth-kicker"><Icon name="wand" size={15} /> THE PLAYGROUND FOR CREATORS</span>
            <h1>Make room for<br /><em>more fun.</em></h1>
            <p>Discover brilliant games, bring your people together, and create something worth playing.</p>
            <div className="auth-perks">
              <div><span className="auth-perk-icon pink"><Icon name="gamepad" size={19} /></span><span><b>Play together</b><small>Find your next favorite game.</small></span></div>
              <div><span className="auth-perk-icon purple"><Icon name="wand" size={19} /></span><span><b>Create your world</b><small>Turn ideas into playable moments.</small></span></div>
              <div><span className="auth-perk-icon blue"><Icon name="users" size={19} /></span><span><b>Find your people</b><small>Join a community that gets it.</small></span></div>
            </div>
          </div>
        </section>
        <section className="auth-card" aria-label={mode === 'in' ? 'Sign in' : 'Create account'}>
          <div className="auth-tabs" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'active' : ''} onClick={() => switchMode('in')}><Icon name="user" size={18} /> Sign in</button>
            <button type="button" role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'active' : ''} onClick={() => switchMode('up')}><Icon name="plus" size={18} /> Create account</button>
          </div>
          <div className="auth-card-heading"><span className="auth-spark">✦</span><h2>{mode === 'in' ? 'Welcome back' : 'Join Dopamine'}</h2><p>{mode === 'in' ? 'Pick up where you left off.' : 'Your next great game starts here.'}</p></div>
          <form onSubmit={submit} className="auth-form" noValidate>
            {top && <Notice tone="error">{top}</Notice>}
            <Field label="Email address" error={errs.email}>{(p) => <div className="auth-input-wrap"><Icon name="send" size={18} /><input {...p} className="input" type="email" placeholder="you@example.com" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>}</Field>
            {mode === 'up' && <Field label="Username" error={errs.username} hint="3–20 letters, numbers or underscores.">{(p) => <div className="auth-input-wrap"><Icon name="user" size={18} /><input {...p} className="input" placeholder="Choose a username" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></div>}</Field>}
            <Field label="Password" error={errs.password} hint={mode === 'up' ? 'At least 10 characters.' : undefined}>{(p) => <div className="auth-input-wrap"><Icon name="lock" size={18} /><input {...p} className="input" type="password" placeholder="Enter your password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>}</Field>
            {mode === 'in' ? <div className="auth-options"><label className="auth-remember"><input type="checkbox" /> <span>Remember me</span></label><a href="mailto:hello@dopamine.games?subject=Password%20reset">Forgot password?</a></div> : <div className="stack-sm"><label className="check auth-terms"><input type="checkbox" checked={f.age} onChange={(e) => setF({ ...f, age: e.target.checked })} aria-invalid={!!errs.age} /><span>I am 18 or older and agree to the <a href="/help#terms">Terms</a> and <a href="/help#privacy">Privacy policy</a>.</span></label>{errs.age && <span className="field-msg err" role="alert">{errs.age}</span>}</div>}
            <Button variant="primary" size="lg" type="submit" loading={busy} block>{mode === 'in' ? <><Icon name="logout" size={18} /> Sign in</> : <><Icon name="plus" size={18} /> Create account</>}</Button>
          </form>
          <div className="auth-divider"><span>or continue with</span></div>
          <div className="auth-socials">
            <button type="button" title="Google sign-in is coming soon"><svg className="brand-logo google-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v4.1h5.8c-.25 1.32-1.78 3.87-5.8 3.87A6.18 6.18 0 1 1 12 5.8c2.27 0 3.8.97 4.67 1.8l3.17-3.08A10.54 10.54 0 0 0 12 1.5a10.5 10.5 0 1 0 0 21c6.05 0 10.07-4.25 10.07-10.23 0-.69-.08-1.21-.18-1.72H12Z"/><path fill="#4285F4" d="M22.07 10.55c.1.51.18 1.03.18 1.72 0 5.98-4.02 10.23-10.07 10.23v-4.33c4.02 0 5.55-2.55 5.8-3.87H12v-4.1h10.07Z"/></svg><span>Google</span></button>
            <button type="button" title="Discord sign-in is coming soon"><svg className="brand-logo discord-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.54 4.57A16.7 16.7 0 0 0 15.35 3l-.52 1.06a15.4 15.4 0 0 0-5.66 0L8.65 3a16.7 16.7 0 0 0-4.19 1.57C1.81 8.5 1.1 12.34 1.45 16.12a16.9 16.9 0 0 0 5.15 2.6l1.25-1.7c-.69-.25-1.35-.57-1.97-.96l.48-.37c3.8 1.78 7.93 1.78 11.68 0l.5.37c-.63.39-1.29.71-1.98.96l1.25 1.7a16.9 16.9 0 0 0 5.15-2.6c.42-4.38-.72-8.18-3.42-11.55ZM8.4 14.58c-1.12 0-2.04-1.03-2.04-2.3s.9-2.3 2.04-2.3c1.15 0 2.06 1.03 2.04 2.3 0 1.27-.9 2.3-2.04 2.3Zm7.2 0c-1.12 0-2.04-1.03-2.04-2.3s.9-2.3 2.04-2.3c1.15 0 2.06 1.03 2.04 2.3 0 1.27-.9 2.3-2.04 2.3Z"/></svg><span>Discord</span></button>
            <button type="button" title="Apple sign-in is coming soon"><svg className="brand-logo apple-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.05 12.54c-.02-2.06 1.68-3.05 1.76-3.1a3.77 3.77 0 0 0-2.98-1.61c-1.25-.13-2.46.74-3.1.74-.65 0-1.63-.73-2.68-.71a3.96 3.96 0 0 0-3.33 2.03c-1.44 2.5-.37 6.18 1.02 8.2.68.99 1.49 2.1 2.55 2.06 1.03-.04 1.42-.66 2.67-.66 1.25 0 1.6.66 2.68.64 1.11-.02 1.81-1 2.48-2 .78-1.12 1.1-2.2 1.12-2.26a3.5 3.5 0 0 1-2.19-3.33Zm-2.04-6.04a3.63 3.63 0 0 0 .83-2.6 3.72 3.72 0 0 0-2.4 1.24 3.47 3.47 0 0 0-.85 2.51 3.08 3.08 0 0 0 2.42-1.15Z"/></svg><span>Apple</span></button>
          </div>
          <p className="auth-social-note"><span aria-hidden="true">✦</span> More ways to sign in are arriving soon</p>
          <p className="auth-switch-copy">{mode === 'in' ? 'Don’t have an account?' : 'Already have an account?'} <button type="button" onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create one now' : 'Sign in instead'} <span aria-hidden="true">→</span></button></p>
        </section>
      </div>
      <p className="auth-footer-note">By continuing, you agree to play responsibly. &nbsp;·&nbsp; <a href="/help#privacy">Privacy</a> &nbsp;·&nbsp; <a href="/help#terms">Terms</a></p>
    </div>
  );
}
