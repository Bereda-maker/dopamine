import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../icons';
import { MapView } from '../art';
import { get, post, put, useAsync } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Async, Badge, Button, CardSkeletons, Dialog, EmptyState, Field, LinkButton, Notice, StatusBadge, ago, useAction, usePageTitle } from '../ui';

const money = (c: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(c / 100);
type P = 'overview' | 'review' | 'reviewOne' | 'reports' | 'appeals' | 'users' | 'creators' | 'games' | 'fund' | 'config' | 'audit';

export default function Admin({ page }: { page: P }) {
  const { me } = useAuth(); const adminOnly = !me?.roles.includes('admin');
  const gated = ['review', 'reviewOne', 'creators', 'games', 'fund', 'config', 'audit'].includes(page);
  if (gated && adminOnly) return <EmptyState title="Admins only" body="Moderators can use Reports, Appeals and Users." action={<LinkButton to="/admin">Back to overview</LinkButton>} />;
  return { overview: <Overview />, review: <Queue />, reviewOne: <ReviewOne />, reports: <Reports />, appeals: <Appeals />, users: <Users />, creators: <Creators />, games: <Games />, fund: <Fund />, config: <Config />, audit: <Audit /> }[page];
}

function Overview() {
  usePageTitle('Admin'); const s = useAsync(() => get('/admin/overview'), []);
  return (
    <div className="stack-lg"><h1>Platform overview</h1>
      <Async state={s} skeleton={<CardSkeletons n={4} />}>{(d) => (
        <>
          <section className="dashboard-hero admin-dashboard-hero">
            <div><span className="workspace-kicker"><Icon name="shield" size={14} />OPERATIONS CENTER</span><h2>Clarity for every important decision.</h2><p>Review the health of the community, keep creators moving, and make every action auditable.</p></div>
            <div className="admin-hero-stat"><span>Live surface</span><b>{d.publishedGames}</b><small>published games</small></div>
          </section>
          <Notice tone="success">Real-prize features are <b>off</b>. The prize tables only accept simulated entries, and lifting that needs a reviewed migration after legal clearance.</Notice>
          <div className="grid-cards">{[['Players', d.users, '/admin/users', 'users'], ['Creators', d.creators, '/admin/creators', 'wand'], ['Published games', d.publishedGames, '/admin/games', 'gamepad'], ['Awaiting review', d.pendingSubmissions, '/admin/review', 'clock'], ['Creator applications', d.pendingApplications, '/admin/creators', 'user'], ['Open reports', d.openReports, '/admin/reports', 'flag'], ['Open appeals', d.openAppeals, '/admin/appeals', 'send'], ['Sessions (7 days)', d.sessionsLast7Days, null, 'trophy']].map(([l, n, to, icon]) => (
            <div key={l as string} className="card metric-card stack-sm"><span className="metric-icon"><Icon name={icon as string} size={17} /></span><span className="small muted">{l}</span><b className="metric-value num">{n as number}</b>{to && <Link to={to as string} className="small">Open →</Link>}</div>))}</div>
        </>)}</Async>
    </div>
  );
}

function Queue() {
  usePageTitle('Review queue'); const s = useAsync(() => get('/admin/submissions'), []);
  return (
    <div className="stack"><h1>Review queue</h1>
      <Async state={s}>{(d) => d.submissions.length === 0 ? <EmptyState title="Nothing to review" body="Submitted games will appear here." /> : (
        <div className="table-wrap"><table className="table"><thead><tr><th>Game</th><th>Creator</th><th>Version</th><th>Status</th><th>Submitted</th><th /></tr></thead><tbody>
          {d.submissions.map((x: any) => <tr key={x.id}><td><b>{x.title}</b></td><td>{x.creator}</td><td>v{x.version_number}</td><td><StatusBadge status={x.status} /></td><td>{ago(x.submitted_at)}</td><td><LinkButton to={`/admin/review/${x.id}`} size="sm" variant="primary">Review</LinkButton></td></tr>)}</tbody></table></div>)}</Async>
    </div>
  );
}

function ReviewOne() {
  const { vid } = useParams(); const nav = useNavigate(); const { run, busy } = useAction(); usePageTitle('Review game');
  const s = useAsync(() => get(`/admin/versions/${vid}`), [vid]); const [reason, setReason] = useState('');
  const decide = async (decision: string) => { const r = await run(() => post(`/admin/versions/${vid}/review`, { decision, reason }), 'Decision recorded'); if (r) { setReason(''); s.reload(); } };
  return (
    <Async state={s}>{(d) => { const v = d.version; const sp = v.spec; return (
      <div className="stack-lg">
        <div className="row between"><div><h1>{v.game.title} <span className="muted">v{v.number}</span></h1><div className="row"><StatusBadge status={v.status} /><span className="small muted">Game status: {v.game.status.toLowerCase()}</span></div></div>
          <Button onClick={async () => { const r = await run(() => post(`/admin/versions/${vid}/test`)); if (r) nav(`/play/${r.room.code}`); }} loading={busy}>Test gameplay</Button></div>
        <div className="two-col even">
          <section className="stack"><div className="map-wrap"><MapView map={sp.map} label="Full map including barriers" /></div>
            <div className="card stack-sm"><h3>Rules</h3><p className="small">{sp.rules.turns} turns, {sp.rules.turnSeconds}s each, {sp.rules.maxCallsPerTurn} navigator calls per turn. Test rounds: {d.testSessions.completed} completed of {d.testSessions.n}.</p></div></section>
          <section className="stack">
            <div className="card stack-sm"><h3>Text to review</h3><dl className="stack-sm" style={{ margin: 0 }}>{[['Title', sp.meta.title], ['Tagline', sp.meta.tagline], ['Description', sp.meta.description], ['Objective', sp.meta.objective], ['How to play', sp.meta.howToPlay], ['Category', sp.meta.category], ['Roles', `${sp.roles.driver.label}: ${sp.roles.driver.description} / ${sp.roles.navigator.label}: ${sp.roles.navigator.description}`]].map(([k, val]) => <div key={k}><dt className="tiny muted">{k}</dt><dd style={{ margin: 0 }}>{val}</dd></div>)}</dl></div>
            <div className="card stack-sm"><h3>Version history</h3>{d.allVersions.map((x: any) => <div key={x.id} className="row between"><span>v{x.version_number}</span><StatusBadge status={x.status} /><span className="small muted">{ago(x.created_at)}</span></div>)}</div>
            {d.reviews.length > 0 && <div className="card stack-sm"><h3>Previous decisions</h3>{d.reviews.map((r: any, i: number) => <div key={i} className="small"><b>{r.decision.replace('_', ' ').toLowerCase()}</b> by {r.username}: {r.reason || 'no comment'}</div>)}</div>}
          </section>
        </div>
        <section className="panel stack"><h2>Decision</h2>
          <Field label="Message to the creator" hint="Required for reject, request changes and suspend.">{(p) => <textarea {...p} className="textarea" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <div className="row">
            {v.status === 'SUBMITTED' && <Button variant="primary" loading={busy} onClick={() => decide('START_REVIEW')}>Start review</Button>}
            {v.status === 'UNDER_REVIEW' && <><Button variant="primary" loading={busy} onClick={() => decide('APPROVE')}>Approve</Button><Button loading={busy} disabled={reason.trim().length < 5} onClick={() => decide('REQUEST_CHANGES')}>Request changes</Button><Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={() => decide('REJECT')}>Reject</Button></>}
            {v.status === 'PUBLISHED' && <Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={() => decide('SUSPEND')}>Suspend</Button>}
            {v.status === 'SUSPENDED' && <Button variant="primary" loading={busy} onClick={() => decide('UNSUSPEND')}>Restore</Button>}
            {!['SUBMITTED', 'UNDER_REVIEW', 'PUBLISHED', 'SUSPENDED'].includes(v.status) && <span className="text2">No review actions are available for a {v.status.toLowerCase().replace('_', ' ')} version.</span>}
          </div></section>
      </div>); }}</Async>
  );
}

function Reports() {
  usePageTitle('Reports'); const [st, setSt] = useState('OPEN'); const s = useAsync(() => get(`/admin/reports?status=${st}`), [st]); const [r, setR] = useState<any>(null);
  const [f, setF] = useState({ status: 'RESOLVED', resolution: '', hide: false }); const { run, busy } = useAction(); const [mod, setMod] = useState<any>(null);
  return (
    <div className="stack"><div className="row between"><h1>Reports</h1><select className="select" style={{ width: 'auto' }} aria-label="Report status" value={st} onChange={(e) => setSt(e.target.value)}><option>OPEN</option><option>RESOLVED</option><option>DISMISSED</option></select></div>
      <Async state={s}>{(d) => d.reports.length === 0 ? <EmptyState title={`No ${st.toLowerCase()} reports`} /> : d.reports.map((x: any) => (
        <article key={x.id} className="card stack-sm"><div className="row between"><span><Badge>{x.target_type.replace('_', ' ').toLowerCase()}</Badge> <b>{x.reason.replace('_', ' ').toLowerCase()}</b></span><span className="small muted">by {x.reporter} · {ago(x.created_at)}</span></div>
          {x.snapshot.body && <blockquote style={{ margin: 0 }} className="text2">“{x.snapshot.body}” <span className="muted">from {x.snapshot.authorUsername}</span></blockquote>}{x.snapshot.username && <p>Player: <b>{x.snapshot.username}</b></p>}{x.snapshot.title && <p>Game: <b>{x.snapshot.title}</b></p>}
          {x.details && <p className="small text2">Details: {x.details}</p>}{x.resolution && <p className="small">Resolution: {x.resolution}</p>}
          {x.status === 'OPEN' && <div className="row"><Button size="sm" variant="primary" onClick={() => { setR(x); setF({ status: 'RESOLVED', resolution: '', hide: false }); }}>Resolve</Button>{(x.target_type === 'USER' || x.snapshot.authorId) && <Button size="sm" onClick={() => setMod({ id: x.target_type === 'USER' ? x.target_id : x.snapshot.authorId, name: x.snapshot.username ?? x.snapshot.authorUsername, reportId: x.id })}>Moderate player</Button>}</div>}</article>))}</Async>
      {r && <Dialog title="Resolve report" onClose={() => setR(null)} busy={busy}>
        <Field label="Outcome">{(p) => <select {...p} className="select" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="RESOLVED">Action taken</option><option value="DISMISSED">Dismiss, no violation</option></select>}</Field>
        <Field label="Resolution note">{(p) => <textarea {...p} className="textarea" value={f.resolution} onChange={(e) => setF({ ...f, resolution: e.target.value })} />}</Field>
        {r.target_type === 'CHAT_MESSAGE' && <label className="check"><input type="checkbox" checked={f.hide} onChange={(e) => setF({ ...f, hide: e.target.checked })} /><span>Hide this message from chat</span></label>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={() => setR(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={f.resolution.trim().length < 3} onClick={async () => { const ok = await run(() => post(`/admin/reports/${r.id}/resolve`, { status: f.status, resolution: f.resolution, hideMessage: f.hide }), 'Report closed'); if (ok) { setR(null); s.reload(); } }}>Save</Button></div></Dialog>}
      {mod && <ModerateDialog user={mod} onClose={() => setMod(null)} />}
    </div>
  );
}

function ModerateDialog({ user, onClose }: { user: { id: string; name: string; reportId?: string }; onClose: () => void }) {
  const { run, busy } = useAction(); const [action, setAction] = useState('WARN'); const [reason, setReason] = useState('');
  return (
    <Dialog title={`Moderate ${user.name ?? 'player'}`} onClose={onClose} busy={busy}>
      <Field label="Action">{(p) => <select {...p} className="select" value={action} onChange={(e) => setAction(e.target.value)}><option value="WARN">Warn</option><option value="RESTRICT">Restrict (no chat, invites or new rooms)</option><option value="SUSPEND">Suspend</option><option value="RESTORE">Restore</option></select>}</Field>
      <Field label="Reason (the player will see this)">{(p) => <textarea {...p} className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 5} onClick={async () => { const ok = await run(() => post(`/admin/users/${user.id}/moderate`, { action, reason, reportId: user.reportId }), 'Action recorded'); if (ok) onClose(); }}>Apply</Button></div>
    </Dialog>
  );
}

function Users() {
  usePageTitle('Users'); const [q, setQ] = useState(''); const [term, setTerm] = useState(''); const s = useAsync(() => get(`/admin/users?q=${encodeURIComponent(term)}`), [term]); const [mod, setMod] = useState<any>(null);
  return (
    <div className="stack"><h1>Users</h1><form className="row nowrap" onSubmit={(e) => { e.preventDefault(); setTerm(q); }}><input className="input" aria-label="Search users" placeholder="Username or email" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit">Search</Button></form>
      <Async state={s}>{(d) => d.users.length === 0 ? <EmptyState title="No users found" /> : <div className="table-wrap"><table className="table"><thead><tr><th>User</th><th>Email</th><th>Status</th><th>Roles</th><th>Joined</th><th /></tr></thead><tbody>{d.users.map((u: any) => <tr key={u.id}><td><b>{u.username}</b><div className="tiny muted">{u.display_name}</div></td><td>{u.email}</td><td><StatusBadge status={u.status} /></td><td>{(u.roles as string[]).join(', ') || 'player'}</td><td>{ago(u.created_at)}</td><td><Button size="sm" onClick={() => setMod({ id: u.id, name: u.username })}>Moderate</Button></td></tr>)}</tbody></table></div>}</Async>
      {mod && <ModerateDialog user={mod} onClose={() => { setMod(null); s.reload(); }} />}
    </div>
  );
}

function Appeals() {
  usePageTitle('Appeals'); const s = useAsync(() => get('/admin/appeals'), []); const [a, setA] = useState<any>(null); const [note, setNote] = useState(''); const { run, busy } = useAction();
  return (
    <div className="stack"><h1>Appeals</h1>
      <Async state={s}>{(d) => d.appeals.length === 0 ? <EmptyState title="No appeals" /> : d.appeals.map((x: any) => (
        <article key={x.id} className="card stack-sm"><div className="row between"><b>{x.username}</b><span className="row"><StatusBadge status={x.status === 'OPEN' ? 'OPEN' : x.status} /><span className="small muted">{ago(x.created_at)}</span></span></div>
          {x.action && <p className="small">Related action: <b>{x.action.toLowerCase()}</b> ({x.action_reason})</p>}<p className="text2">“{x.message}”</p>
          {x.status === 'OPEN' && <div><Button size="sm" variant="primary" onClick={() => { setA(x); setNote(''); }}>Decide</Button></div>}</article>))}</Async>
      {a && <Dialog title={`Decide appeal from ${a.username}`} onClose={() => setA(null)} busy={busy}><Field label="Decision note (the player will see this)">{(p) => <textarea {...p} className="textarea" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}><Button loading={busy} disabled={note.trim().length < 5} onClick={async () => { if (await run(() => post(`/admin/appeals/${a.id}/decide`, { decision: 'UPHELD', note }), 'Decision saved')) { setA(null); s.reload(); } }}>Uphold action</Button><Button variant="primary" loading={busy} disabled={note.trim().length < 5} onClick={async () => { if (await run(() => post(`/admin/appeals/${a.id}/decide`, { decision: 'OVERTURNED', note }), 'Account restored')) { setA(null); s.reload(); } }}>Overturn and restore</Button></div></Dialog>}
    </div>
  );
}

function Creators() {
  usePageTitle('Creators'); const s = useAsync(() => get('/admin/creators'), []); const { run, busy } = useAction(); const [rej, setRej] = useState<any>(null); const [note, setNote] = useState('');
  return (
    <div className="stack-lg"><h1>Creators</h1>
      <Async state={s}>{(d) => (<>
        <section className="stack-sm"><h2>Applications</h2>{d.applications.length === 0 ? <p className="text2">No applications.</p> : d.applications.map((a: any) => (
          <article key={a.id} className="card stack-sm"><div className="row between"><b>{a.display_name} <span className="muted">@{a.handle}</span></b><StatusBadge status={a.status === 'PENDING' ? 'OPEN' : a.status} /></div><p className="text2">{a.bio}</p><p className="small"><b>Experience:</b> {a.experience}</p>{a.portfolio_url && <a className="small" href={a.portfolio_url} target="_blank" rel="noopener noreferrer">Portfolio</a>}
            {a.status === 'PENDING' && <div className="row"><Button size="sm" variant="primary" loading={busy} onClick={async () => { if (await run(() => post(`/admin/applications/${a.id}/decide`, { decision: 'APPROVE' }), 'Creator approved')) s.reload(); }}>Approve</Button><Button size="sm" variant="danger" onClick={() => { setRej(a); setNote(''); }}>Reject</Button></div>}</article>))}</section>
        <section className="stack-sm"><h2>Active creators</h2><div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Handle</th><th>Status</th></tr></thead><tbody>{d.creators.map((c: any) => <tr key={c.id}><td>{c.display_name}</td><td>@{c.handle}</td><td><StatusBadge status={c.status} /></td></tr>)}</tbody></table></div></section></>)}</Async>
      {rej && <Dialog title="Reject application" onClose={() => setRej(null)} busy={busy}><Field label="Reason (the applicant will see this)">{(p) => <textarea {...p} className="textarea" value={note} onChange={(e) => setNote(e.target.value)} />}</Field><div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="danger" loading={busy} disabled={note.trim().length < 3} onClick={async () => { if (await run(() => post(`/admin/applications/${rej.id}/decide`, { decision: 'REJECT', note }), 'Application rejected')) { setRej(null); s.reload(); } }}>Reject</Button></div></Dialog>}
    </div>
  );
}

function Games() {
  usePageTitle('Games'); const s = useAsync(() => get('/admin/games'), []);
  return (
    <div className="stack"><h1>All games</h1>
      <Async state={s}>{(d) => <div className="table-wrap"><table className="table"><thead><tr><th>Game</th><th>Creator</th><th>Status</th><th>Versions</th><th /></tr></thead><tbody>{d.games.map((g: any) => <tr key={g.id}><td><b>{g.title}</b></td><td>{g.creator}</td><td><StatusBadge status={g.status} /></td><td>{g.versions}</td><td>{g.status === 'PUBLISHED' && <Link to={`/g/${g.slug}`}>View</Link>}</td></tr>)}</tbody></table></div>}</Async>
      <p className="small muted">Suspend or restore a version from its review page in the queue, or open a published game from the review queue.</p>
    </div>
  );
}

function Fund() {
  usePageTitle('Creator fund'); const s = useAsync(() => get('/admin/fund'), []); const { run, busy } = useAction(); const [res, setRes] = useState<any>(null);
  const [f, setF] = useState({ period: new Date().toISOString().slice(0, 7), sales: '100.00', prize: '72.00', variable: '8.00' });
  const cents = (x: string) => Math.round(parseFloat(x) * 100);
  return (
    <div className="stack-lg"><h1>Creator fund</h1>
      <Notice tone="warning"><b>Simulation only.</b> No sales, prizes or payouts exist. Enter assumed amounts to see how the fund would be shared. Points count only verified adults (age and identity). No identity provider is connected yet, so real players currently earn creators nothing.</Notice>
      <section className="panel stack" style={{ maxWidth: 560 }}><h2>Calculate a month</h2>
        <Field label="Month (YYYY-MM)">{(p) => <input {...p} className="input" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} />}</Field>
        <Field label="Assumed pack sales (EUR)">{(p) => <input {...p} className="input" inputMode="decimal" value={f.sales} onChange={(e) => setF({ ...f, sales: e.target.value })} />}</Field>
        <Field label="Assumed prize cost (EUR)">{(p) => <input {...p} className="input" inputMode="decimal" value={f.prize} onChange={(e) => setF({ ...f, prize: e.target.value })} />}</Field>
        <Field label="Assumed variable costs (EUR)">{(p) => <input {...p} className="input" inputMode="decimal" value={f.variable} onChange={(e) => setF({ ...f, variable: e.target.value })} />}</Field>
        <div><Button variant="primary" loading={busy} onClick={async () => { const r = await run(() => post('/admin/fund/run', { period: f.period, margin: { packSalesCents: cents(f.sales), prizeCostCents: cents(f.prize), variableCostCents: cents(f.variable) } }), 'Period calculated'); if (r) { setRes(r.result); s.reload(); } }}>Run simulation</Button></div></section>
      {res && <section className="card stack-sm"><h2>Result for {res.period}</h2><ol className="small text2">{res.steps.map((x: string) => <li key={x}>{x}</li>)}</ol></section>}
      <section className="stack-sm"><h2>Calculated periods</h2><Async state={s}>{(d) => d.periods.length === 0 ? <p className="text2">None yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Month</th><th>Fund</th><th>Points</th><th /></tr></thead><tbody>{d.periods.map((p: any) => <tr key={p.id}><td>{p.period}</td><td className="num">{money(p.fund_cents)}</td><td className="num">{p.total_points}</td><td>{p.simulated && <Badge tone="info">Simulated</Badge>}</td></tr>)}</tbody></table></div>}</Async></section>
    </div>
  );
}

function Config() {
  usePageTitle('Configuration'); const s = useAsync(() => get('/admin/config'), []); const { run, busy } = useAction();
  const [feat, setFeat] = useState<string | null>(null); const [terms, setTerms] = useState<string | null>(null); const [bps, setBps] = useState<string | null>(null);
  return (
    <div className="stack-lg"><h1>Configuration</h1>
      <Async state={s}>{(d) => { const c = d.config; return (
        <>
          <Notice tone="info"><b>Real prizes: locked off.</b> {d.locked.reason}</Notice>
          <section className="stack" style={{ maxWidth: 560 }}><h2>Featured game</h2><Field label="Game slug" hint="Leave empty to feature the top-ranked game.">{(p) => <input {...p} className="input" value={feat ?? c.featuredGameSlug ?? ''} onChange={(e) => setFeat(e.target.value)} />}</Field><div><Button loading={busy} disabled={feat === null} onClick={async () => { if (await run(() => put('/admin/config/featuredGameSlug', { value: feat }), 'Saved')) { setFeat(null); s.reload(); } }}>Save</Button></div></section>
          <section className="stack" style={{ maxWidth: 560 }}><h2>Blocked chat terms</h2><Field label="One per line">{(p) => <textarea {...p} className="textarea" value={terms ?? (c['chat.blockedTerms'] ?? []).join('\n')} onChange={(e) => setTerms(e.target.value)} />}</Field><div><Button loading={busy} disabled={terms === null} onClick={async () => { if (await run(() => put('/admin/config/chat.blockedTerms', { value: terms!.split('\n').map((x) => x.trim()).filter(Boolean) }), 'Saved')) { setTerms(null); s.reload(); } }}>Save</Button></div></section>
          <section className="stack" style={{ maxWidth: 560 }}><h2>Creator fund share</h2><Field label="Share of positive margin (basis points)" hint="2500 means 25%. Points rule: one per verified adult per title per month, for a return on a later day.">{(p) => <input {...p} className="input" inputMode="numeric" value={bps ?? String(c['fund.config']?.creatorShareBps ?? 2500)} onChange={(e) => setBps(e.target.value)} />}</Field><div><Button loading={busy} disabled={bps === null} onClick={async () => { if (await run(() => put('/admin/config/fund.config', { value: { creatorShareBps: Number(bps), maxPointsPerPlayerTitlePerMonth: 1 } }), 'Saved')) { setBps(null); s.reload(); } }}>Save</Button></div></section>
        </>); }}</Async>
    </div>
  );
}

function Audit() {
  usePageTitle('Audit log'); const s = useAsync(() => get('/admin/audit?limit=150'), []);
  return (
    <div className="stack"><h1>Audit log</h1>
      <Async state={s}>{(d) => d.logs.length === 0 ? <EmptyState title="No entries yet" /> : <div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>{d.logs.map((l: any) => <tr key={l.id}><td>{ago(l.created_at)}</td><td>{l.actor ?? 'system'}</td><td><code>{l.action}</code></td><td className="small">{l.target_type} {String(l.target_id).slice(0, 8)}</td><td className="small muted">{Object.keys(l.meta ?? {}).length ? JSON.stringify(l.meta).slice(0, 90) : ''}</td></tr>)}</tbody></table></div>}</Async>
    </div>
  );
}
