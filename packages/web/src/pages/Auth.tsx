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
          <div className="auth-socials"><button type="button" title="Google sign-in is coming soon"><b className="google-mark">G</b><span>Google</span></button><button type="button" title="Discord sign-in is coming soon"><b className="discord-mark">●</b><span>Discord</span></button><button type="button" title="Apple sign-in is coming soon"><b className="apple-mark">●</b><span>Apple</span></button></div>
          <p className="auth-switch-copy">{mode === 'in' ? 'Don’t have an account?' : 'Already have an account?'} <button type="button" onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create one now' : 'Sign in instead'} <span aria-hidden="true">→</span></button></p>
        </section>
      </div>
      <p className="auth-footer-note">By continuing, you agree to play responsibly. &nbsp;·&nbsp; <a href="/help#privacy">Privacy</a> &nbsp;·&nbsp; <a href="/help#terms">Terms</a></p>
    </div>
  );
}
