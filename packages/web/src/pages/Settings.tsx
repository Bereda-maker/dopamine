import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { del, get, patch, post, useAsync } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Async, Button, ConfirmDialog, Field, Notice, Tabs, Toggle, ago, useAction, usePageTitle, useToast } from '../ui';
import { Icon } from '../icons';

const TABS = [['account', 'Account'], ['profile', 'Profile'], ['notifications', 'Notifications'], ['privacy', 'Privacy'], ['accessibility', 'Accessibility'], ['safety', 'Safety'], ['legal', 'Legal']] as const;
type Tab = (typeof TABS)[number][0];
const TAB_META: Record<Tab, { icon: string; eyebrow: string; description: string }> = {
  account: { icon: 'user', eyebrow: 'Your account', description: 'Keep your sign-in details, password, sessions, and account controls in one place.' },
  profile: { icon: 'sparkles', eyebrow: 'Your presence', description: 'Shape how you show up to friends and other players across Dopamine.' },
  notifications: { icon: 'bell', eyebrow: 'Stay in the loop', description: 'Choose which moments deserve your attention and which can wait.' },
  privacy: { icon: 'shield', eyebrow: 'Your boundaries', description: 'Decide who can discover you, invite you, and see your activity.' },
  accessibility: { icon: 'sun', eyebrow: 'Make it yours', description: 'Tune motion, text, sound, and theme for the way you play best.' },
  safety: { icon: 'flag', eyebrow: 'Play with confidence', description: 'Review account status, moderation history, appeals, and safety tools.' },
  legal: { icon: 'info', eyebrow: 'The fine print', description: 'Find the policies and community standards that keep Dopamine welcoming.' },
};

export default function Settings() {
  usePageTitle('Settings'); const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as Tab) || 'account';
  const meta = TAB_META[tab] ?? TAB_META.account;
  return (
    <div className="settings-page">
      <header className="settings-heading">
        <div><span className="eyebrow"><Icon name="settings" size={15} /> Tune your experience</span><h1>Settings</h1><p className="lead">A calmer, safer, more personal way to play.</p></div>
        <Link to="/me" className="settings-back"><Icon name="user" size={16} /> Back to profile</Link>
      </header>
      <div className="settings-layout">
        <aside className="settings-aside">
          <div className="settings-aside-card">
            <span className="settings-aside-icon"><Icon name="sparkles" size={20} /></span>
            <h2>Make Dopamine feel like yours.</h2>
            <p className="text2">Your choices sync across devices and can be changed whenever you like.</p>
            <div className="settings-aside-links"><Link to="/me"><Icon name="user" size={16} /> View profile</Link><Link to="/help"><Icon name="info" size={16} /> Visit help center</Link></div>
          </div>
          <p className="small muted settings-aside-note">Need a fresh start? Account deletion is available under Account.</p>
        </aside>
        <main className="settings-content">
          <div className="settings-nav"><Tabs label="Settings sections" value={tab} onChange={(t) => setSp({ tab: t })} tabs={TABS.map(([id, label]) => ({ id, label }))} /></div>
          <div className="settings-tab-intro"><span className="settings-tab-icon"><Icon name={meta.icon} size={21} /></span><div><p className="eyebrow">{meta.eyebrow}</p><p className="text2">{meta.description}</p></div></div>
          <div className="settings-panel">
            {tab === 'account' && <Account />}{tab === 'profile' && <ProfileTab />}{tab === 'notifications' && <Notifs />}{tab === 'privacy' && <Privacy />}{tab === 'accessibility' && <Access />}{tab === 'safety' && <Safety />}
            {tab === 'legal' && <div className="settings-links"><Link to="/help#terms"><Icon name="check" size={17} />Terms of use</Link><Link to="/help#privacy"><Icon name="shield" size={17} />Privacy policy</Link><Link to="/help#guidelines"><Icon name="users" size={17} />Community guidelines</Link><Link to="/help#rules"><Icon name="flag" size={17} />Game rules</Link><Link to="/help#eligibility"><Icon name="compass" size={17} />Regional eligibility</Link></div>}
          </div>
        </main>
      </div>
    </div>
  );
}

function useSave() { const { refresh } = useAuth(); const { run, busy } = useAction(); return { busy, save: async (body: unknown, path = '/me/settings') => { const r = await run(() => patch(path, body), 'Saved'); if (r) await refresh(); return r; } }; }

function Account() {
  const { me, refresh, logout } = useAuth(); const nav = useNavigate(); const { run, busy } = useAction(); const toast = useToast();
  const [pw, setPw] = useState({ current: '', next: '' }); const [err, setErr] = useState(''); const [del1, setDel1] = useState(false); const [dpw, setDpw] = useState('');
  const sessions = useAsync(() => get('/me/sessions'), []);
  return (
    <div className="stack-lg">
      <section className="stack"><h2>Sign-in details</h2><Field label="Email">{(p) => <input {...p} className="input" value={me!.email} disabled />}</Field><Field label="Username" hint="Usernames cannot be changed yet.">{(p) => <input {...p} className="input" value={me!.username} disabled />}</Field></section>
      <section className="stack"><h2>Change password</h2>
        <Field label="Current password">{(p) => <input {...p} className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />}</Field>
        <Field label="New password" error={err} hint="At least 10 characters. Other devices will be signed out.">{(p) => <input {...p} className="input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />}</Field>
        <div><Button variant="primary" loading={busy} onClick={async () => { setErr(''); if (pw.next.length < 10) return setErr('Use at least 10 characters.'); const r = await run(() => post('/me/password', pw), 'Password changed'); if (r) { setPw({ current: '', next: '' }); sessions.reload(); } }}>Update password</Button></div></section>
      <section className="stack"><h2>Active sessions</h2>
        <Async state={sessions}>{(d) => <div className="stack-sm">{d.sessions.map((s: any) => <div key={s.id} className="card row between"><span><b>{s.current ? 'This device' : 'Another device'}</b><br /><span className="small muted">{(s.user_agent ?? 'Unknown device').slice(0, 60)} · active {ago(s.last_seen_at)}</span></span>{!s.current && <Button size="sm" onClick={async () => { await run(() => del(`/me/sessions/${s.id}`), 'Signed out'); sessions.reload(); }}>Sign out</Button>}</div>)}</div>}</Async></section>
      <section className="stack"><h2>Delete account</h2><p className="text2">This removes your profile, friends and saved games and signs you out everywhere. It cannot be undone.</p><div><Button variant="danger" onClick={() => setDel1(true)}>Delete my account</Button></div></section>
      {del1 && <ConfirmDialog title="Delete your account?" danger confirmLabel="Delete forever" body={<div className="stack-sm"><p>Enter your password to confirm.</p><input className="input" type="password" aria-label="Password" value={dpw} onChange={(e) => setDpw(e.target.value)} /></div>} onConfirm={async () => { await del('/me', { password: dpw }); await logout(); toast('Your account was deleted'); nav('/'); }} onClose={() => setDel1(false)} />}
      <span hidden>{void refresh}</span>
    </div>
  );
}

function ProfileTab() {
  const { me } = useAuth(); const { save, busy } = useSave(); const p = me!.profile; const [f, setF] = useState({ displayName: p.displayName, bio: p.bio, profileVisibility: p.profileVisibility });
  return (
    <div className="stack"><Field label="Display name">{(x) => <input {...x} className="input" maxLength={40} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} />}</Field>
      <Field label="Bio" hint={`${f.bio.length}/280`}>{(x) => <textarea {...x} className="textarea" maxLength={280} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />}</Field>
      <Field label="Who can see your profile?">{(x) => <select {...x} className="select" value={f.profileVisibility} onChange={(e) => setF({ ...f, profileVisibility: e.target.value })}><option value="PUBLIC">Everyone</option><option value="FRIENDS">Friends only</option><option value="PRIVATE">Only me</option></select>}</Field>
      <div><Button variant="primary" loading={busy} disabled={!f.displayName.trim()} onClick={() => save(f, '/me/profile')}>Save profile</Button></div><p className="small muted">Change your profile photo or avatar colour from your <Link to="/me">profile page</Link>.</p></div>
  );
}
function Notifs() {
  const { me } = useAuth(); const { save, busy } = useSave(); const n = me!.settings.notifications; const t = (k: string) => (v: boolean) => save({ notifications: { [k]: v } });
  return (
    <div className="stack-sm"><h2>In the app</h2>
      <Toggle label="Invitations" hint="When a friend invites you to a room" checked={!!n.invitations} disabled={busy} onChange={t('invitations')} />
      <Toggle label="Friend requests" checked={!!n.friendRequests} disabled={busy} onChange={t('friendRequests')} />
      <Toggle label="Creator releases" hint="New games from creators you follow" checked={!!n.creatorReleases} disabled={busy} onChange={t('creatorReleases')} />
      <h2 style={{ marginTop: 16 }}>Email</h2>
      <Toggle label="Security emails" checked={!!n.emailSecurity} disabled={busy} onChange={t('emailSecurity')} />
      <Toggle label="Product news" checked={!!n.emailProduct} disabled={busy} onChange={t('emailProduct')} />
      <p className="small muted">Account security and moderation notices in the app are always on. Email delivery is not connected yet, so these preferences are stored for when it is.</p></div>
  );
}
function Privacy() {
  const { me } = useAuth(); const { save, busy } = useSave(); const pr = me!.settings.privacy; const blocks = useAsync(() => get('/blocks'), []); const { run } = useAction();
  return (
    <div className="stack">
      <Field label="Who can see your gaming activity?" hint="Recently played, favorites, followed creators and achievements">{(x) => <select {...x} className="select" value={me!.profile.activityVisibility} onChange={(e) => save({ activityVisibility: e.target.value }, '/me/profile')}><option value="PUBLIC">Everyone</option><option value="FRIENDS">Friends only</option><option value="PRIVATE">Only me</option></select>}</Field>
      <Field label="Who can invite you to rooms?">{(x) => <select {...x} className="select" value={pr.invitesFrom} onChange={(e) => save({ privacy: { invitesFrom: e.target.value } })}><option value="ANYONE">Anyone</option><option value="FRIENDS">Friends only</option><option value="NOBODY">Nobody</option></select>}</Field>
      <Toggle label="Let people find me to send friend requests" checked={pr.friendDiscovery} disabled={busy} onChange={(v) => save({ privacy: { friendDiscovery: v } })} />
      <Toggle label="Personalized recommendations" hint="Uses games you favorite and creators you follow. Nothing else." checked={pr.personalizedRecommendations} disabled={busy} onChange={(v) => save({ privacy: { personalizedRecommendations: v } })} />
      <h2>Blocked players</h2>
      <Async state={blocks}>{(d) => d.blocked.length === 0 ? <p className="text2">You have not blocked anyone.</p> : <div className="stack-sm">{d.blocked.map((b: any) => <div key={b.id} className="card row between"><span><b>{b.displayName}</b> <span className="muted">@{b.username}</span></span><Button size="sm" onClick={async () => { await run(() => del(`/blocks/${b.id}`), 'Unblocked'); blocks.reload(); }}>Unblock</Button></div>)}</div>}</Async>
    </div>
  );
}
function Access() {
  const { me } = useAuth(); const { save, busy } = useSave(); const a = me!.settings.accessibility;
  return (
    <div className="stack">
      <Field label="Theme" hint="Dark is the default.">{(x) => <select {...x} className="select" value={a.theme ?? 'DARK'} onChange={(e) => save({ accessibility: { theme: e.target.value } })}><option value="DARK">Dark</option><option value="LIGHT">Light</option><option value="SYSTEM">Match my device</option></select>}</Field>
      <Field label="Reduced motion" hint="“System” follows your device setting.">{(x) => <select {...x} className="select" value={a.reducedMotion} onChange={(e) => save({ accessibility: { reducedMotion: e.target.value } })}><option value="SYSTEM">Follow my device</option><option value="ON">Always reduce motion</option><option value="OFF">Allow motion</option></select>}</Field>
      <Field label="Text size">{(x) => <select {...x} className="select" value={a.textSize} onChange={(e) => save({ accessibility: { textSize: e.target.value } })}><option value="NORMAL">Normal</option><option value="LARGE">Large</option><option value="XL">Extra large</option></select>}</Field>
      <Toggle label="Game sounds" hint="Short tones for moves, barriers and results. Every sound also appears as text in the round log." checked={a.sound} disabled={busy} onChange={(v) => save({ accessibility: { sound: v } })} />
      <Notice>Games are fully playable by keyboard (arrow keys or W A S D) and by touch. Focus is always visible, and every important sound has a text equivalent.</Notice>
    </div>
  );
}
function Safety() {
  const { me } = useAuth(); const m = useAsync(() => get('/me/moderation'), []); const { run, busy } = useAction(); const [msg, setMsg] = useState('');
  return (
    <div className="stack-lg">
      <section className="stack"><h2>Account status</h2><p>Your account is <b>{me!.status.toLowerCase()}</b>.</p>
        {me!.status === 'RESTRICTED' && <Notice tone="warning">You can browse and play, but chat, invitations and creating rooms are turned off.</Notice>}
        {me!.status === 'SUSPENDED' && <Notice tone="error">Your account is suspended. You can appeal below.</Notice>}</section>
      <section className="stack"><h2>Moderation history</h2>
        <Async state={m}>{(d) => <div className="stack">
          {d.actions.length === 0 ? <p className="text2">No moderation actions on your account.</p> : d.actions.map((a: any) => <div key={a.id} className="card"><b>{a.action.charAt(0) + a.action.slice(1).toLowerCase()}</b> <span className="muted">· {ago(a.created_at)}</span><div className="text2">{a.reason}</div></div>)}
          {d.appeals.map((a: any) => <div key={a.id} className="card"><b>Appeal: {a.status.toLowerCase()}</b><div className="text2">{a.message}</div>{a.decision_note && <div className="small">Decision: {a.decision_note}</div>}</div>)}
          {d.actions.length > 0 && !d.appeals.some((a: any) => a.status === 'OPEN') && <div className="stack-sm"><Field label="Appeal a decision" hint="Explain why you think it was a mistake.">{(p) => <textarea {...p} className="textarea" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field><div><Button variant="primary" loading={busy} disabled={msg.trim().length < 10} onClick={async () => { const r = await run(() => post('/appeals', { message: msg }), 'Appeal sent'); if (r) { setMsg(''); m.reload(); } }}>Send appeal</Button></div></div>}
        </div>}</Async></section>
      <section className="stack"><h2>Self-exclusion and limits</h2><p className="text2">Self-exclusion and spending limits apply to real-prize play. That is not available, and no money can be spent on Dopamine. If a regulated mode is ever approved, these controls will be here first. You can delete your account at any time from the Account tab.</p></section>
      <section className="stack"><h2>Reporting and blocking</h2><p className="text2">Report any player, message or game from the room menu or the game page. Manage blocked players under Privacy.</p></section>
    </div>
  );
}
