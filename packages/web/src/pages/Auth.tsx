import { useState } from 'react';
import { Navigate, useSearchParams, useNavigate } from 'react-router-dom';
import { ApiErr, post, type Me } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Field, Notice, Tabs, usePageTitle } from '../ui';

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
  return (
    <div style={{ maxWidth: 440, margin: '0 auto' }} className="stack">
      <h1>{mode === 'in' ? 'Welcome back' : 'Create your account'}</h1>
      <p className="text2">{mode === 'in' ? 'Sign in to join rooms and keep your games.' : 'It takes a minute. No payment details are needed.'}</p>
      <Tabs label="Account" value={mode} onChange={(m) => { setMode(m); setErrs({}); setTop(''); }} tabs={[{ id: 'in', label: 'Sign in' }, { id: 'up', label: 'Create account' }]} />
      <form onSubmit={submit} className="stack" noValidate>
        {top && <Notice tone="error">{top}</Notice>}
        <Field label="Email" error={errs.email}>{(p) => <input {...p} className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
        {mode === 'up' && <Field label="Username" error={errs.username} hint="This is how friends find and invite you.">{(p) => <input {...p} className="input" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}</Field>}
        <Field label="Password" error={errs.password} hint={mode === 'up' ? 'At least 10 characters.' : undefined}>{(p) => <input {...p} className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
        {mode === 'up' && (
          <div className="stack-sm"><label className="check"><input type="checkbox" checked={f.age} onChange={(e) => setF({ ...f, age: e.target.checked })} aria-invalid={!!errs.age} /><span>I am 18 or older and agree to the <a href="/help#terms">Terms</a> and <a href="/help#privacy">Privacy policy</a>.</span></label>{errs.age && <span className="field-msg err" role="alert">{errs.age}</span>}</div>
        )}
        <Button variant="primary" size="lg" type="submit" loading={busy} block>{mode === 'in' ? 'Sign in' : 'Create account'}</Button>
      </form>
    </div>
  );
}
