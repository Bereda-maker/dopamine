import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../icons';
import { get, post, useAsync } from '../lib/api';
import { Async, Badge, Button, CardSkeletons, Dialog, EmptyState, Field, LinkButton, Notice, StatusBadge, ago, useAction, usePageTitle } from '../ui';

const money = (c: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(c / 100);
const pct = (x: number | null) => (x === null ? 'Not enough data yet' : `${Math.round(x * 100)}%`);

export default function Studio({ page }: { page: 'apply' | 'dashboard' | 'library' | 'statements' | 'analytics' }) {
  return page === 'apply' ? <Apply /> : page === 'dashboard' ? <Dashboard /> : page === 'library' ? <Library /> : page === 'statements' ? <Statements /> : <Analytics />;
}

function Apply() {
  usePageTitle('Become a creator'); const nav = useNavigate(); const { run, busy } = useAction();
  const app = useAsync(() => get('/creator/application'), []);
  const [f, setF] = useState({ displayName: '', handle: '', bio: '', portfolioUrl: '', experience: '', agreementAccepted: false }); const [err, setErr] = useState('');
  const a = app.data?.application;
  return (
    <div className="stack" style={{ maxWidth: 680, margin: '0 auto' }}>
      <h1>Become a creator</h1>
      <p className="text2">Creators design games that friends play together. Here is how publishing works before you start:</p>
      <ol className="text2" style={{ paddingLeft: 20, margin: 0 }}><li>Build a game in the studio and test it with a friend.</li><li>Submit it for review. Our team checks the rules, the content and the gameplay.</li><li>When it is approved, you publish it. Any later change to a published game goes through review again.</li></ol>
      <Async state={app} skeleton={<CardSkeletons n={1} />}>{() => a && a.status === 'PENDING' ? (
        <Notice tone="info"><b>Your application is under review.</b> You applied as <b>{a.display_name}</b> ({ago(a.created_at)}). We will notify you when there is a decision.</Notice>
      ) : (
        <form className="stack" noValidate onSubmit={async (e) => { e.preventDefault(); setErr(''); if (!f.agreementAccepted) return setErr('Please accept the creator agreement.'); const r = await run(() => post('/creator/apply', { ...f, portfolioUrl: f.portfolioUrl || undefined })); if (r) { app.reload(); nav('/creator/apply'); } }}>
          {a?.status === 'REJECTED' && <Notice tone="warning">Your last application was not approved{a.review_note ? `: ${a.review_note}` : '.'} You can apply again.</Notice>}
          {err && <Notice tone="error">{err}</Notice>}
          <Field label="Creator name">{(p) => <input {...p} className="input" maxLength={40} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} />}</Field>
          <Field label="Handle" hint="Lowercase letters, numbers and underscores. This is your public address.">{(p) => <input {...p} className="input" maxLength={24} value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase() })} />}</Field>
          <Field label="Short bio" hint="Shown on your creator page.">{(p) => <textarea {...p} className="textarea" maxLength={500} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />}</Field>
          <Field label="Portfolio link (optional)">{(p) => <input {...p} className="input" type="url" placeholder="https://" value={f.portfolioUrl} onChange={(e) => setF({ ...f, portfolioUrl: e.target.value })} />}</Field>
          <Field label="Your game experience" hint="Games you have made, and what players liked.">{(p) => <textarea {...p} className="textarea" maxLength={1000} value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value })} />}</Field>
          <label className="check"><input type="checkbox" checked={f.agreementAccepted} onChange={(e) => setF({ ...f, agreementAccepted: e.target.checked })} /><span>I accept the creator agreement (draft). I understand every game and every later change is reviewed before players can see it.</span></label>
          <Button variant="primary" size="lg" type="submit" loading={busy}>Send application</Button>
        </form>
      )}</Async>
    </div>
  );
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev && !cur) return <span className="tiny muted">No data yet</span>;
  if (!prev) return <span className="tiny muted">New this period</span>;
  const d = Math.round(((cur - prev) / prev) * 100);
  return <span className="tiny muted">{d === 0 ? 'Same as the previous period' : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)}% from the previous period`}</span>;
}
function Dashboard() {
  usePageTitle('Creator dashboard'); const [days, setDays] = useState(30);
  const s = useAsync(() => get(`/creator/dashboard?days=${days}`), [days]);
  return (
    <div className="creator-dashboard-page stack-lg">
      <div className="creator-dashboard-heading"><div><span className="eyebrow"><Icon name="wand" size={15} /> Your creator cockpit</span><h1>Dashboard</h1><p className="lead">A clear view of what is moving, what needs attention, and where your next idea can go.</p></div><div className="creator-period-control"><label htmlFor="rng" className="small muted">Showing</label><select id="rng" className="select" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></div></div>
      <Async state={s} skeleton={<CardSkeletons n={4} />}>{(d) => {
        const total = Object.values(d.gamesByStatus as Record<string, number>).reduce((a, b) => a + b, 0);
        if (total === 0) return <EmptyState title="Create your first game" body="Describe a game idea or build a map by hand, test it with a friend, then submit it for review." action={<LinkButton to="/creator/studio" variant="primary">Create with a prompt</LinkButton>} />;
        return (
          <>
            <section className="dashboard-hero creator-dashboard-hero">
              <div><span className="workspace-kicker"><Icon name="wand" size={14} />CREATOR PULSE</span><h2>Your ideas are becoming playable.</h2><p>Keep the momentum going with a quick look at your games, players and next best action.</p></div>
              <LinkButton to="/creator/studio" variant="primary"><Icon name="plus" size={18} />Create a game</LinkButton>
            </section>
            <section className="creator-next-actions"><div><span className="small muted">NEXT BEST MOVES</span><h2>Keep the loop moving.</h2></div><div className="creator-action-links"><Link to="/creator/games"><Icon name="gamepad" size={17} /><span><b>Review your games</b><small>Check versions and feedback</small></span></Link><Link to="/creator/studio"><Icon name="sparkles" size={17} /><span><b>Start an idea</b><small>Turn a prompt into a game</small></span></Link><Link to="/creator/statements"><Icon name="trophy" size={17} /><span><b>See your statements</b><small>Track simulated points</small></span></Link></div></section>
            <div className="grid-cards">
              {[['Sessions', d.current.sessions, d.previous.sessions, 'Rounds started. One player can start many.', 'gamepad'], ['Distinct players', d.current.distinctPlayers, d.previous.distinctPlayers, 'Different people who played.', 'users'], ['Returning players', d.current.returningPlayers, d.previous.returningPlayers, 'People who played on two or more days.', 'heart']].map(([l, c, p, h, icon]) => (
                <div key={l as string} className="card metric-card stack-sm"><span className="metric-icon"><Icon name={icon as string} size={17} /></span><span className="small muted">{l}</span><b className="metric-value num">{c as number}</b><Delta cur={c as number} prev={p as number} /><span className="tiny muted">{h}</span></div>))}
              <div className="card metric-card stack-sm"><span className="metric-icon"><Icon name="shareNodes" size={17} /></span><span className="small muted">Invitations sent</span><b className="metric-value num">{d.current.invitationsSent}</b><span className="tiny muted"><span className="num">{d.current.invitedPlayersCompleted}</span> invited players finished a round</span></div>
              <div className="card metric-card stack-sm"><span className="metric-icon"><Icon name="trophy" size={17} /></span><span className="small muted">Creator fund points ({d.period})</span><b className="metric-value num">{d.fundPointsThisMonth}</b><span className="tiny muted">Estimated until the month is closed.</span></div>
            </div>
            <section className="stack-sm"><h2>Your games</h2><div className="row">{Object.entries(d.gamesByStatus as Record<string, number>).map(([k, v]) => <span key={k} className="row" style={{ gap: 6 }}><StatusBadge status={k} /><b className="num">{v}</b></span>)}</div><div className="row"><LinkButton to="/creator/games">Open my games</LinkButton><LinkButton to="/creator/studio" variant="primary">New game with a prompt</LinkButton></div></section>
            <section className="stack-sm"><h2>Recent statements</h2>{d.statements.length === 0 ? <p className="text2">No statements yet. Statements appear after each month is calculated.</p> : d.statements.map((x: any) => <div key={x.id} className="card row between"><span><b>{x.period}</b> {x.simulated && <Badge tone="info">Simulated</Badge>}</span><span className="num">{x.points} points · {money(x.payoutCents)}</span><StatusBadge status={x.status} /></div>)}<Link to="/creator/statements" className="small">All statements</Link></section>
          </>);
      }}</Async>
    </div>
  );
}

function Library() {
  usePageTitle('My games'); const nav = useNavigate(); const { run } = useAction();
  const s = useAsync(() => get('/creator/games'), []); const [fb, setFb] = useState<any>(null);
  const act = async (fn: () => Promise<unknown>, ok: string) => { const r = await run(fn, ok); if (r !== undefined) s.reload(); };
  return (
    <div className="creator-library-page stack-lg">
      <header className="creator-library-heading"><div><span className="eyebrow"><Icon name="gamepad" size={15} /> Your game shelf</span><h1>My games</h1><p className="lead">Every idea, version, review, and release in one calm workspace.</p></div><LinkButton to="/creator/builder" variant="primary"><Icon name="plus" size={18} />New game</LinkButton></header>
      <Async state={s}>{(d) => d.games.length === 0 ? <EmptyState title="No games yet" body="Your drafts, submissions and published games will be listed here." action={<LinkButton to="/creator/builder" variant="primary">Create a game</LinkButton>} /> : (
        <div className="stack">{d.games.map((g: any) => (
          <article key={g.id} className="creator-game-card card stack-sm">
            <div className="creator-game-card-head"><div><span className="small muted">GAME PROJECT</span><h2>{g.title}</h2><span className="tiny muted">{g.versions.length} version{g.versions.length === 1 ? '' : 's'} in your workspace</span></div><span className="creator-game-card-links"><StatusBadge status={g.status} />{g.status === 'PUBLISHED' && <Link to={`/g/${g.slug}`} className="small">View public page</Link>}<Link to={`/creator/analytics/${g.id}`} className="small">Analytics</Link></span></div>
            <div className="table-wrap"><table className="table"><thead><tr><th>Version</th><th>Status</th><th>Latest review</th><th>Actions</th></tr></thead><tbody>
              {g.versions.map((v: any) => (
                <tr key={v.id}><td>v{v.number}{g.publishedVersionId === v.id && <> <Badge tone="success">Live</Badge></>}</td><td><StatusBadge status={v.status} /></td>
                  <td>{v.lastReview ? <button className="btn ghost sm" onClick={() => setFb({ ...v.lastReview, title: `${g.title} v${v.number}` })}>{String(v.lastReview.decision).replace('_', ' ').toLowerCase()}: view feedback</button> : <span className="muted">None yet</span>}</td>
                  <td><div className="row" style={{ gap: 6 }}>
                    {['DRAFT', 'TESTING'].includes(v.status) && <Button size="sm" onClick={() => nav(`/creator/builder/${g.id}/${v.id}`)}>Edit</Button>}
                    {['DRAFT', 'TESTING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(v.status) && <Button size="sm" onClick={() => nav(`/creator/builder/${g.id}/${v.id}?step=test`)}>Preview and test</Button>}
                    {v.status === 'SUBMITTED' && <Button size="sm" onClick={() => act(() => post(`/creator/versions/${v.id}/transition`, { to: 'DRAFT' }), 'Withdrawn to draft')}>Withdraw</Button>}
                    {v.status === 'APPROVED' && <Button size="sm" variant="primary" onClick={() => act(() => post(`/creator/versions/${v.id}/transition`, { to: 'PUBLISHED' }), 'Published')}>Publish</Button>}
                    {g.publishedVersionId === v.id && v.status === 'PUBLISHED' && !g.versions.some((x: any) => ['DRAFT', 'TESTING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(x.status)) && <Button size="sm" onClick={async () => { const r = await run(() => post(`/creator/games/${g.id}/versions`)); if (r) nav(`/creator/builder/${g.id}/${r.versionId}`); }}>New version</Button>}
                    {['DRAFT', 'REJECTED', 'PUBLISHED'].includes(v.status) && <Button size="sm" variant="danger" onClick={() => act(() => post(`/creator/versions/${v.id}/transition`, { to: 'ARCHIVED' }), 'Archived')}>Archive</Button>}
                    {v.status === 'REJECTED' && <Button size="sm" onClick={() => act(() => post(`/creator/versions/${v.id}/transition`, { to: 'DRAFT' }), 'Back to draft')}>Revise</Button>}
                  </div></td></tr>))}
            </tbody></table></div>
          </article>))}</div>)}</Async>
      {fb && <Dialog title={`Review feedback: ${fb.title}`} onClose={() => setFb(null)}><p><b>{String(fb.decision).replace('_', ' ').toLowerCase()}</b> <span className="muted">· {ago(fb.at)}</span></p><p className="text2">{fb.reason || 'No comment was left.'}</p></Dialog>}
    </div>
  );
}

function Statements() {
  usePageTitle('Statements'); const s = useAsync(() => get('/creator/statements'), []); const [dsp, setDsp] = useState<any>(null); const [note, setNote] = useState(''); const { run, busy } = useAction();
  return (
    <div className="stack-lg"><h1>Statements</h1>
      <Notice>Statements are calculated from real return visits. Right now every statement is a <b>simulation</b>: no money moves. You can see each step of the calculation and dispute anything that looks wrong before it is final.</Notice>
      <Async state={s}>{(d) => d.statements.length === 0 ? <EmptyState title="No statements yet" body="After a month closes, your points and calculation will appear here." /> : d.statements.map((x: any) => (
        <article key={x.id} className="card stack-sm"><div className="row between"><h2 style={{ fontSize: '1.2rem' }}>{x.period}</h2><span className="row">{x.simulated && <Badge tone="info">Simulated</Badge>}<StatusBadge status={x.status} /></span></div>
          <div className="stats"><div className="stat"><span className="small muted">Your points</span><b className="num">{x.points}</b></div><div className="stat"><span className="small muted">All points</span><b className="num">{x.totalPoints}</b></div><div className="stat"><span className="small muted">Fund</span><b className="num">{money(x.fundCents)}</b></div><div className="stat"><span className="small muted">Your share</span><b className="num">{money(x.payoutCents)}</b></div></div>
          <details><summary>How this was calculated</summary><ol className="small text2">{x.calculation.steps.map((st: string) => <li key={st}>{st}</li>)}</ol></details>
          {x.disputeNote && <p className="small"><b>Your dispute:</b> {x.disputeNote}</p>}
          {x.status === 'ISSUED' && <div><Button size="sm" onClick={() => setDsp(x)}>Dispute this statement</Button></div>}</article>))}</Async>
      {dsp && <Dialog title={`Dispute ${dsp.period}`} onClose={() => setDsp(null)} busy={busy}><Field label="What looks wrong?" hint="At least 10 characters.">{(p) => <textarea {...p} className="textarea" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={() => setDsp(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={note.trim().length < 10} onClick={async () => { const r = await run(() => post(`/creator/statements/${dsp.id}/dispute`, { note }), 'Dispute sent'); if (r) { setDsp(null); setNote(''); s.reload(); } }}>Send dispute</Button></div></Dialog>}
    </div>
  );
}

function Analytics() {
  const { gameId } = useParams(); usePageTitle('Game analytics'); const s = useAsync(() => get(`/creator/games/${gameId}/analytics`), [gameId]);
  return (
    <div className="stack-lg"><div className="row between"><h1>Game analytics</h1><LinkButton to="/creator/games">Back to my games</LinkButton></div>
      <Async state={s}>{(d) => (
        <>
          <div className="grid-cards">
            {[['Sessions', d.totals.sessions, 'Every round started. One player can create many.'], ['Unique players', d.totals.uniquePlayers, 'Different people who played at least once.'], ['Returning players', d.totals.returningPlayers, 'People who played on two or more days.'], ['Completion rate', pct(d.totals.completionRate), 'Rounds that finished, out of rounds started.'], ['Invitation conversion', pct(d.invitations.conversionRate), 'Invitations sent that led to a friend joining.'], ['Fund points this month', d.fundPointsThisMonth, 'Estimated until the month is closed.']].map(([l, v, h]) => <div key={l as string} className="card stack-sm"><span className="small muted">{l}</span><b style={{ font: '800 1.9rem var(--font-display)' }} className="num">{v as any}</b><span className="tiny muted">{h}</span></div>)}
          </div>
          <section className="card stack-sm"><h2>Path to a round</h2><div className="stats"><div className="stat"><span className="small muted">Page views</span><b className="num">{d.funnel.views}</b></div><div className="stat"><span className="small muted">Play clicks</span><b className="num">{d.funnel.playClicks}</b></div><div className="stat"><span className="small muted">Rooms created</span><b className="num">{d.funnel.roomsCreated}</b></div><div className="stat"><span className="small muted">Shares</span><b className="num">{d.funnel.shares}</b></div></div></section>
          <section className="card stack-sm"><h2>Sessions per day (last 30 days)</h2>{d.daily.length === 0 ? <p className="text2">No sessions yet.</p> : <table className="table"><tbody>{d.daily.map((x: any) => <tr key={x.day}><td>{x.day}</td><td className="num">{x.sessions}</td></tr>)}</tbody></table>}</section>
          <Notice>{d.feedback.note} Test rounds are never counted in these numbers.</Notice>
        </>)}</Async>
    </div>
  );
}
