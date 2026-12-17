import { Link, useNavigate, useParams } from 'react-router-dom';
import { Cover } from '../art';
import { get, post, useAsync } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Avatar, Button, EmptyState, ErrorState, LinkButton, Notice, Skeleton, useAction, usePageTitle } from '../ui';

const REASONS: Record<string, string> = { ROOM_EXPIRED: 'This invitation has expired. Ask your friend to create a new room.', ROOM_CLOSED: 'The host closed this room.', ROOM_NOT_FOUND: 'We could not find that room. Check the link or code.' };

export default function Join() {
  const { code = '' } = useParams(); const { me } = useAuth(); const nav = useNavigate(); const { busy, run } = useAction();
  usePageTitle('Join a game');
  const s = useAsync(() => get(`/invite/${code}`), [code]);
  const mine = useAsync(() => (me ? get('/rooms/active') : Promise.resolve({ rooms: [] })), [me?.id]);
  if (s.loading && !s.data) return <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}><Skeleton h={200} /><Skeleton h={120} /></div>;
  if (s.error) return <ErrorState error={s.error} onRetry={s.reload} />;
  const inv = s.data.invite;
  if (!inv.valid) return <EmptyState title="This invitation does not work" body={REASONS[inv.code] ?? inv.message} action={<LinkButton to="/explore" variant="primary">Discover games</LinkButton>} />;
  const alreadyIn = mine.data?.rooms.some((r: any) => r.code === inv.code);
  const next = `/join/${inv.code}`;
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div style={{ borderRadius: 'var(--r-lg)', overflow: 'hidden', border: '1px solid var(--border)' }}><Cover slug={inv.game.slug} hue={inv.game.accentHue} title={inv.game.title} /></div>
      <div className="row nowrap"><Avatar name={inv.host.displayName} color={inv.host.avatarColor} image={inv.host.avatarUrl} size={48} /><div><b>{inv.host.displayName}</b> invited you to play</div></div>
      <h1>{inv.game.title}</h1>
      <p className="text2">{inv.game.tagline} Made by {inv.game.creatorName}. Two players, about three minutes, free to play.</p>
      <Link to={`/g/${inv.game.slug}#rules`} className="small">Read the rules before you join</Link>
      {!inv.joinable && !alreadyIn && <Notice tone="warning">{inv.reason === 'ROOM_FULL' ? 'This room is already full.' : inv.reason === 'ROOM_IN_PROGRESS' ? 'A round is already in progress in this room.' : 'This is a private test room.'} <Link to={`/g/${inv.game.slug}`}>Create your own room instead.</Link></Notice>}
      {alreadyIn ? <LinkButton to={`/play/${inv.code}`} variant="primary" size="lg">Open the room</LinkButton>
        : inv.joinable && (me ? <Button variant="primary" size="lg" loading={busy} onClick={async () => { const r = await run(() => post(`/rooms/${inv.code}/join`)); if (r) nav(`/play/${inv.code}`); }}>Join {inv.host.displayName}</Button>
          : <div className="stack-sm"><LinkButton to={`/auth?next=${encodeURIComponent(next)}`} variant="primary" size="lg">Sign in or create an account to join</LinkButton><p className="small muted">It only takes a minute, and you will come straight back here.</p></div>)}
    </div>
  );
}
