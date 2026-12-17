import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../icons';
import { del, get, patch, post, uploadAvatar, useAsync, type GameCardData } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Async, Avatar, Badge, Button, ConfirmDialog, Dialog, EmptyState, Field, GameCard, LinkButton, Notice, Section, Tabs, ago, useAction, usePageTitle, useToast, CardSkeletons } from '../ui';
import { ReportDialog } from './GameDetail';

export function NotFound() { usePageTitle('Not found'); return <EmptyState title="Page not found" body="That page does not exist or has moved." action={<LinkButton to="/" variant="primary">Go home</LinkButton>} />; }

export function Following() {
  usePageTitle('Following'); const { run } = useAction();
  const s = useAsync(() => get('/following'), []);
  return (
    <div className="stack-lg"><h1>Following</h1>
      <Async state={s} skeleton={<CardSkeletons />}>{(d) => d.creators.length === 0 ? (
        <EmptyState title="You are not following anyone yet" body="Follow creators to see their latest releases here and never miss a new game." action={<LinkButton to="/explore?sort=creatorFavorites" variant="primary">Find creators to follow</LinkButton>} />
      ) : (
        <>
          <Section title="Creators you follow"><div className="grid-cards">{d.creators.map((c: any) => (
            <div key={c.id} className="card row between nowrap"><Link to={`/c/${c.handle}`} className="row nowrap" style={{ textDecoration: 'none', color: 'var(--text)' }}><Avatar name={c.displayName} color={c.avatarColor} image={c.avatarUrl} size={44} /><span><b>{c.displayName}</b><br /><span className="small muted">{c.latest ? `Latest: ${c.latest}` : 'No games yet'}</span></span></Link>
              <Button size="sm" onClick={async () => { await run(() => del(`/creators/${c.id}/follow`), `Unfollowed ${c.displayName}`); s.reload(); }}>Unfollow</Button></div>))}</div></Section>
          <Section title="Latest releases">{d.latestReleases.length ? <div className="grid-cards">{d.latestReleases.map((g: GameCardData) => <GameCard key={g.id} g={g} />)}</div> : <EmptyState title="No releases yet" body="When the creators you follow publish a game, it will show up here." />}</Section>
        </>
      )}</Async>
    </div>
  );
}

export function Activity() {
  usePageTitle('Activity'); const { refresh } = useAuth(); const nav = useNavigate(); const { run } = useAction();
  const [tab, setTab] = useState<'n' | 'i' | 'f'>('n');
  const n = useAsync(() => get('/notifications'), []); const inv = useAsync(() => get('/invitations'), []); const fr = useAsync(() => get('/friends'), []);
  const [uname, setUname] = useState(''); const [blockU, setBlockU] = useState<any>(null);
  const open = async (x: any) => { if (!x.read) { await post(`/notifications/${x.id}/read`).catch(() => {}); n.reload(); void refresh(); } if (x.data?.code) nav(`/join/${x.data.code}`); else if (x.data?.gameSlug) nav(`/g/${x.data.gameSlug}`); else if (x.type === 'FRIEND_REQUEST') setTab('f'); else if (x.type === 'MODERATION') nav('/settings?tab=safety'); };
  return (
    <div className="stack" style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="row between"><h1>Activity</h1><Link to="/settings?tab=notifications" className="small">Notification settings</Link></div>
      <Tabs label="Activity" value={tab} onChange={setTab} tabs={[{ id: 'n', label: `Notifications${n.data?.unread ? ` (${n.data.unread})` : ''}` }, { id: 'i', label: `Invitations${inv.data?.invitations.length ? ` (${inv.data.invitations.length})` : ''}` }, { id: 'f', label: 'Friends' }]} />
      {tab === 'n' && <Async state={n} skeleton={<CardSkeletons n={3} />}>{(d) => d.notifications.length === 0 ? <EmptyState title="Nothing new" body="Invitations, creator releases and account notices will appear here." /> : (
        <div className="stack-sm"><div className="row" style={{ justifyContent: 'flex-end' }}><Button size="sm" disabled={!d.unread} onClick={async () => { await run(() => post('/notifications/read-all')); n.reload(); void refresh(); }}>Mark all as read</Button></div>
          {d.notifications.map((x: any) => (
            <button key={x.id} className="card row between nowrap" style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit', borderColor: x.read ? undefined : 'var(--primary)' }} onClick={() => open(x)}>
              <span><b>{x.title}</b>{x.body && <><br /><span className="small text2">{x.body}</span></>}<br /><span className="tiny muted">{ago(x.createdAt)}</span></span>
              {!x.read && <Badge tone="brand">New</Badge>}
            </button>))}</div>)}</Async>}
      {tab === 'i' && <Async state={inv} skeleton={<CardSkeletons n={2} />}>{(d) => d.invitations.length === 0 ? <EmptyState title="No invitations" body="When a friend invites you to a room, you can join from here." /> : (
        <div className="stack-sm">{d.invitations.map((i: any) => <div key={i.id} className="card row between"><span><b>{i.from.displayName}</b> invited you to <b>{i.gameTitle}</b><br /><span className="tiny muted">{ago(i.createdAt)}</span></span>
          <span className="row"><LinkButton to={`/join/${i.code}`} variant="primary" size="sm">Join</LinkButton><Button size="sm" onClick={async () => { await run(() => post(`/invitations/${i.id}/decline`)); inv.reload(); }}>Decline</Button></span></div>)}</div>)}</Async>}
      {tab === 'f' && (
        <div className="stack">
          <form className="row nowrap" onSubmit={async (e) => { e.preventDefault(); if (!uname.trim()) return; const r = await run(() => post('/friends/request', { username: uname.trim() }), 'Friend request sent'); if (r) { setUname(''); fr.reload(); } }}>
            <input className="input" aria-label="Add a friend by username" placeholder="Add a friend by username" value={uname} onChange={(e) => setUname(e.target.value)} maxLength={20} /><Button type="submit" variant="primary">Add</Button></form>
          <Async state={fr} skeleton={<CardSkeletons n={2} />}>{(d) => (
            <div className="stack">
              {d.incoming.length > 0 && <Section title="Requests">{d.incoming.map((p: any) => <div key={p.id} className="card row between"><span className="row nowrap"><Avatar name={p.displayName} color={p.avatarColor} image={p.avatarUrl} /><b>{p.displayName}</b></span><span className="row"><Button size="sm" variant="primary" onClick={async () => { await run(() => post(`/friends/${p.id}/accept`)); fr.reload(); }}>Accept</Button><Button size="sm" onClick={async () => { await run(() => del(`/friends/${p.id}`)); fr.reload(); }}>Decline</Button></span></div>)}</Section>}
              <Section title="Friends">{d.friends.length === 0 ? <EmptyState title="No friends yet" body="Add a friend by username to invite them to a room in one tap." /> : d.friends.map((p: any) => <div key={p.id} className="card row between"><Link to={`/u/${p.username}`} className="row nowrap" style={{ textDecoration: 'none', color: 'var(--text)' }}><Avatar name={p.displayName} color={p.avatarColor} image={p.avatarUrl} /><span><b>{p.displayName}</b><br /><span className="small muted">@{p.username}</span></span></Link><span className="row"><Button size="sm" onClick={async () => { await run(() => del(`/friends/${p.id}`), 'Friend removed'); fr.reload(); }}>Remove</Button><Button size="sm" variant="danger" onClick={() => setBlockU(p)}>Block</Button></span></div>)}</Section>
              {d.outgoing.length > 0 && <p className="small muted">Waiting for: {d.outgoing.map((p: any) => p.displayName).join(', ')}</p>}
            </div>)}</Async>
        </div>
      )}
      {blockU && <ConfirmDialog title={`Block ${blockU.displayName}?`} body="They will be removed from your friends and cannot invite you or join your rooms." confirmLabel="Block" danger onConfirm={async () => { await post('/blocks', { userId: blockU.id }); fr.reload(); }} onClose={() => setBlockU(null)} />}
    </div>
  );
}

const SWATCHES = ['#FF5C8A', '#7B97FF', '#3DDC97', '#FFC857', '#C792FF', '#FF9F6B', '#6FD6E8', '#E8E26F'];
export function Profile({ self }: { self?: boolean }) {
  const { me, refresh } = useAuth(); const params = useParams(); const toast = useToast();
  const username = self ? me?.username : params.username;
  const s = useAsync(() => get(`/players/${username}`), [username]);
  const [edit, setEdit] = useState(false); const [rep, setRep] = useState(false); const [blk, setBlk] = useState(false); const { run } = useAction();
  usePageTitle(s.data?.player.displayName ?? 'Profile');
  return (
    <Async state={s} skeleton={<CardSkeletons n={3} />}>{(d) => { const p = d.player; const a = p.activity;
      return (
        <div className="stack-lg">
          <header className="panel row between"><div className="row nowrap"><Avatar name={p.displayName} color={p.avatarColor} image={p.avatarUrl} size={80} /><div><h1 style={{ fontSize: '1.8rem' }}>{p.displayName}</h1><p className="muted">@{p.username}{p.joinedAt && ` · joined ${new Date(p.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`}</p>{p.bio && <p className="text2" style={{ marginTop: 6 }}>{p.bio}</p>}</div></div>
            <div className="row">{p.self ? <><Button onClick={() => setEdit(true)}>Edit profile</Button><LinkButton to="/settings?tab=privacy">Privacy</LinkButton></> : me && !p.restricted ? <>
              {!p.friend && <Button variant="primary" onClick={() => run(() => post('/friends/request', { username: p.username }), 'Friend request sent')}>Add friend</Button>}<Button onClick={() => setRep(true)}><Icon name="flag" size={16} />Report</Button><Button variant="danger" onClick={() => setBlk(true)}>Block</Button></> : null}</div></header>
          {p.restricted ? <Notice>This profile is private.</Notice> : !a ? <Notice>{p.self ? '' : 'This player keeps their activity private.'}</Notice> : (
            <>
              <div className="stats card"><div className="stat"><span className="small muted">Rounds completed</span><b className="num">{a.stats.completedRounds}</b></div><div className="stat"><span className="small muted">Wins</span><b className="num">{a.stats.wins}</b></div></div>
              <Section title="Recently played">{a.recentlyPlayed.length ? <div className="grid-cards">{a.recentlyPlayed.map((x: any) => <GameCard key={x.game.id} g={x.game} hint={ago(x.lastPlayedAt)} />)}</div> : <EmptyState title="No games played yet" body={p.self ? 'Your recently played games will show up here.' : 'Nothing to show yet.'} action={p.self ? <LinkButton to="/explore" variant="primary">Find a game</LinkButton> : undefined} />}</Section>
              <Section title="Favorite games">{a.favorites.length ? <div className="grid-cards">{a.favorites.map((g: GameCardData) => <GameCard key={g.id} g={g} />)}</div> : <p className="text2">No favorites yet.</p>}</Section>
              <Section title="Followed creators">{a.followedCreators.length ? <div className="row">{a.followedCreators.map((c: any) => <Link key={c.handle} className="chip" to={`/c/${c.handle}`} style={{ textDecoration: 'none' }}>{c.displayName}</Link>)}</div> : <p className="text2">Not following any creators yet.</p>}</Section>
              <Section title="Achievements"><div className="grid-cards">{a.achievements.map((x: any) => <div key={x.id} className="card row nowrap" style={{ opacity: x.earned ? 1 : 0.6 }}><Icon name={x.earned ? 'check' : 'lock'} /><div><b>{x.title}</b> <Badge tone={x.earned ? 'success' : ''}>{x.earned ? 'Earned' : 'Locked'}</Badge><div className="small text2">{x.description}</div></div></div>)}</div></Section>
            </>)}
          {edit && me && <EditProfile onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void refresh(); s.reload(); }} />}
          {rep && <ReportDialog targetType="USER" targetId={p.id} label={p.displayName} onClose={() => setRep(false)} />}
          {blk && <ConfirmDialog title={`Block ${p.displayName}?`} body="They will not be able to invite you or join your rooms." confirmLabel="Block" danger onConfirm={async () => { await post('/blocks', { userId: p.id }); toast('Player blocked'); s.reload(); }} onClose={() => setBlk(false)} />}
        </div>);
    }}</Async>
  );
}
function EditProfile({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { me } = useAuth(); const { busy, run } = useAction(); const p = me!.profile;
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ displayName: p.displayName, bio: p.bio, avatarColor: p.avatarColor, avatarUrl: p.avatarUrl });
  const [preview, setPreview] = useState(p.avatarUrl);
  return (
    <Dialog title="Edit profile" onClose={onClose} busy={busy}>
      <div className="profile-photo-editor">
        <Avatar name={f.displayName} color={f.avatarColor} image={preview} size={88} />
        <div className="stack-sm"><b>Profile photo</b><span className="small muted">JPG, PNG, or WebP · up to 5 MB</span><input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; if (!file || file.size > 5 * 1024 * 1024) return; setPreview(URL.createObjectURL(file)); const uploaded = await run(() => uploadAvatar(file), 'Profile photo uploaded'); if (uploaded) setF((x) => ({ ...x, avatarUrl: uploaded.avatarUrl })); }} /><Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>Choose photo</Button></div>
      </div>
      <Field label="Display name">{(x) => <input {...x} className="input" maxLength={40} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} />}</Field>
      <Field label="Bio" hint={`${f.bio.length}/280`}>{(x) => <textarea {...x} className="textarea" maxLength={280} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />}</Field>
      <div className="field"><span className="label">Avatar colour</span><div className="row" role="radiogroup" aria-label="Avatar colour">{SWATCHES.map((c) => <button key={c} role="radio" aria-checked={f.avatarColor === c} aria-label={c} onClick={() => setF({ ...f, avatarColor: c })} style={{ width: 44, height: 44, borderRadius: '50%', background: c, border: f.avatarColor === c ? '4px solid var(--text)' : '2px solid var(--border)', cursor: 'pointer' }} />)}</div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!f.displayName.trim()} onClick={async () => { const r = await run(() => patch('/me/profile', f), 'Profile saved'); if (r) onSaved(); }}>Save</Button></div>
    </Dialog>
  );
}

export function CreatorProfile() {
  const { handle } = useParams(); const { me } = useAuth(); const nav = useNavigate(); const { run } = useAction();
  const s = useAsync(() => get(`/creators/${handle}`), [handle, me?.id]); usePageTitle(s.data?.creator.displayName ?? 'Creator');
  return (
    <Async state={s} skeleton={<CardSkeletons n={3} />}>{(d) => { const c = d.creator; return (
      <div className="stack-lg">
        <header className="panel row between"><div className="row nowrap"><Avatar name={c.displayName} color={c.avatarColor} image={c.avatarUrl} size={80} /><div><h1 style={{ fontSize: '1.8rem' }}>{c.displayName}</h1><p className="muted">@{c.handle} · <span className="num">{c.followers}</span> {c.followers === 1 ? 'follower' : 'followers'}</p>{c.bio && <p className="text2">{c.bio}</p>}{c.portfolioUrl && <a href={c.portfolioUrl} target="_blank" rel="noopener noreferrer" className="small">Portfolio</a>}</div></div>
          <Button variant={d.following ? '' : 'primary'} onClick={async () => { if (!me) return nav(`/auth?next=/c/${c.handle}`); await run(() => (d.following ? del(`/creators/${c.id}/follow`) : post(`/creators/${c.id}/follow`)), d.following ? 'Unfollowed' : 'Following'); s.reload(); }} aria-pressed={d.following}>{d.following ? 'Following' : 'Follow'}</Button></header>
        <Section title="Games">{d.games.length ? <div className="grid-cards">{d.games.map((g: GameCardData) => <GameCard key={g.id} g={g} />)}</div> : <EmptyState title="No published games yet" body="Follow this creator to hear about their first release." />}</Section>
      </div>); }}</Async>
  );
}

export function Saved() {
  usePageTitle('Saved games'); const [tab, setTab] = useState<'SAVED' | 'FAVORITE'>('SAVED');
  const s = useAsync(() => get(`/me/library?kind=${tab}`), [tab]);
  return (
    <div className="stack"><h1>Saved games</h1><Tabs label="Library" value={tab} onChange={setTab} tabs={[{ id: 'SAVED', label: 'Saved' }, { id: 'FAVORITE', label: 'Favorites' }]} />
      <Async state={s}>{(d) => d.games.length ? <div className="grid-cards">{d.games.map((g: GameCardData) => <GameCard key={g.id} g={g} />)}</div> : <EmptyState title={tab === 'SAVED' ? 'Nothing saved yet' : 'No favorites yet'} body="Use the Save or Favorite buttons on a game page." action={<LinkButton to="/explore" variant="primary">Explore games</LinkButton>} />}</Async></div>
  );
}

export function Help() {
  usePageTitle('Help and support'); const email = import.meta.env.VITE_SUPPORT_EMAIL as string | undefined;
  const sec = (id: string, title: string, body: React.ReactNode) => <section id={id} className="card stack-sm"><h2>{title}</h2>{body}</section>;
  return (
    <div className="stack" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h1>Help and support</h1>
      <Notice tone="warning">The legal texts below are working drafts for product testing. They must be replaced by counsel-approved documents before any public launch.</Notice>
      {sec('how', 'How Dopamine works', <p className="text2">Open a game, create a private room, send the link to a friend and play together. Right now every round is free and results are simulated. No prizes are awarded.</p>)}
      {sec('safety', 'Staying safe', <ul className="text2" style={{ margin: 0, paddingLeft: 18 }}><li>Use Report on any player, message or game.</li><li>Block a player from the room menu or from Activity. Blocked players cannot invite you or join your rooms.</li><li>Chat is screened and links are not allowed. Never share passwords or personal details.</li><li>If your account is restricted, you can appeal from Settings, Safety.</li></ul>)}
      {sec('guidelines', 'Community guidelines (draft)', <p className="text2">Be kind. No harassment, hate, threats, cheating, spam or sharing of private information. Creators must not publish content that is unsafe, deceptive or infringes others’ rights.</p>)}
      {sec('rules', 'Game rules', <p className="text2">Each game page lists its own rules, cost and conditions before you play. The server decides every result.</p>)}
      {sec('eligibility', 'Regional eligibility', <p className="text2">Dopamine is for adults aged 18 and over. Real-prize play is not offered anywhere at the moment. If it is ever introduced, it will only be shown in places where it is legally approved, with the conditions explained first.</p>)}
      {sec('terms', 'Terms of use (draft)', <p className="text2">By using Dopamine you agree to use it lawfully and respectfully. These terms are a placeholder pending legal review.</p>)}
      {sec('privacy', 'Privacy policy (draft)', <p className="text2">We store your account details, your gameplay history and your settings so the product works. You control who sees your activity in Settings, Privacy, and you can delete your account at any time. This text is a placeholder pending legal review.</p>)}
      {sec('cookies', 'Cookies and storage (draft)', <p className="text2">Dopamine uses one essential cookie to keep you signed in. It is not used for advertising or tracking. Your browser also stores your theme choice, recent searches and which games you have seen the first-time tips for. No third-party analytics or advertising cookies are set. This text is a placeholder pending legal review.</p>)}
      {sec('support', 'Contact support', email ? <p>Email <a href={`mailto:${email}`}>{email}</a>, or visit the <Link to="/contact">Contact page</Link> for other support options.</p> : <><p className="text2">Use the Report buttons for safety issues. A support email is not configured for this deployment.</p><p className="text2">See the <Link to="/contact">Contact page</Link> for the available support routes.</p></>)}
    </div>
  );
}
