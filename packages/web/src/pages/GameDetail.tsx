import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MAPS } from '@dopamine/game-runtime';
import { Cover, MapView } from '../art';
import { Icon } from '../icons';
import { ApiErr, del, get, post, useAsync, errMsg } from '../lib/api';
import { prefersReducedMotion, useAuth } from '../lib/auth';
import { Avatar, Badge, Button, Dialog, EmptyState, ErrorState, Field, GameCard, LinkButton, Notice, ShareButton, Skeleton, useAction, usePageTitle, useToast } from '../ui';

const STEPS = [
  { node: 'S', text: 'The round starts. The navigator sees the whole map. The driver only sees the roads at the car.' },
  { node: 'A', text: 'Navigator: “North!” The driver trusts it and takes the road.' },
  { node: 'E', text: 'Navigator: “North again. The side streets close next turn.”' },
  { node: 'D', text: 'Navigator: “East!” The car reaches the boat in time. Both players win.' },
];
const ROUTE = ['S', 'A', 'E', 'D'];

/** An illustrated example round. It is a scripted demonstration, not recorded footage. */
function PreviewPlayer({ onPlay }: { onPlay: () => void }) {
  const { me } = useAuth(); const reduce = prefersReducedMotion(me);
  const [i, setI] = useState(reduce ? 3 : 0); const [playing, setPlaying] = useState(!reduce); const sent = useRef(false);
  useEffect(() => { if (!playing) return; const t = setTimeout(() => setI((x) => (x + 1) % STEPS.length), i === 3 ? 3200 : 1800); return () => clearTimeout(t); }, [playing, i]);
  const map = MAPS[0]!;
  return (
    <section className="map-wrap stack-sm" aria-label="Example round">
      <div className="row between"><h3>See how a round plays</h3><Badge>Example round</Badge></div>
      <MapView map={map} carNode={ROUTE[i]} route={ROUTE.slice(0, i + 1)} label="Example round: the car travels from the start to the dock" />
      <p role="status" aria-live="polite" className="text2" style={{ minHeight: '3em' }}>{STEPS[i]!.text}</p>
      <div className="row">
        <Button size="sm" onClick={() => { setPlaying((p) => !p); if (!sent.current) { sent.current = true; onPlay(); } }}><Icon name={playing ? 'pause' : 'play'} size={16} />{playing ? 'Pause' : 'Play'} example</Button>
        <Button size="sm" variant="ghost" onClick={() => { setI((x) => (x + STEPS.length - 1) % STEPS.length); setPlaying(false); }}>Previous step</Button>
        <Button size="sm" variant="ghost" onClick={() => { setI((x) => (x + 1) % STEPS.length); setPlaying(false); }}>Next step</Button>
        <span className="tiny muted">Step {i + 1} of {STEPS.length}. A scripted illustration, not recorded footage.</span>
      </div>
    </section>
  );
}

function EntryDialog({ game, onClose }: { game: any; onClose: () => void }) {
  const nav = useNavigate(); const { busy, run } = useAction(); const [code, setCode] = useState(''); const [err, setErr] = useState('');
  const seen = (() => { try { return !!localStorage.getItem(`dp_seen_${game.slug}`); } catch { return true; } })();
  const create = async () => {
    setErr('');
    try { const r = await post('/rooms', { gameSlug: game.slug }); try { localStorage.setItem(`dp_seen_${game.slug}`, '1'); } catch { /* ignore */ } nav(`/play/${r.room.code}`); }
    catch (e) { setErr(errMsg(e)); }
  };
  void run; 
  return (
    <Dialog title={`Play ${game.title}`} onClose={onClose} busy={busy}>
      {!seen && <Notice>First time? One of you drives and the other navigates. Talk it through in the room chat or on a call, then the driver picks a road each turn.</Notice>}
      <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
        <li><b>Goal:</b> {game.objective}</li>
        <li><b>Length:</b> about {game.minutes} minutes, {game.rules.turns} turns of {game.rules.turnSeconds} seconds.</li>
        <li><b>Cost:</b> free. <b>Prize:</b> none. Results are simulated.</li>
      </ul>
      {err && <Notice tone="error">{err}</Notice>}
      <Button variant="primary" size="lg" block onClick={create}>Create a private room</Button>
      <p className="small muted" style={{ textAlign: 'center' }}>You will get a link to send to your friend.</p>
      <form className="row nowrap" onSubmit={(e) => { e.preventDefault(); if (/^[A-Za-z0-9]{6}$/.test(code)) nav(`/join/${code.toUpperCase()}`); else setErr('Room codes have 6 letters or numbers.'); }}>
        <input className="input" aria-label="Room code" placeholder="Have a room code?" value={code} maxLength={6} onChange={(e) => setCode(e.target.value)} style={{ textTransform: 'uppercase' }} /><Button type="submit">Join</Button>
      </form>
    </Dialog>
  );
}

export function ReportDialog({ targetType, targetId, label, onClose }: { targetType: 'USER' | 'GAME' | 'CHAT_MESSAGE'; targetId: string; label: string; onClose: () => void }) {
  const toast = useToast(); const { busy, run } = useAction(); const [reason, setReason] = useState('OTHER'); const [details, setDetails] = useState('');
  return (
    <Dialog title={`Report ${label}`} onClose={onClose} busy={busy}>
      <Field label="What is the problem?">{(p) => <select {...p} className="select" value={reason} onChange={(e) => setReason(e.target.value)}>{[['HARASSMENT', 'Harassment or abuse'], ['CHEATING', 'Cheating'], ['INAPPROPRIATE', 'Inappropriate content'], ['SPAM', 'Spam'], ['BROKEN_GAME', 'The game is broken'], ['OTHER', 'Something else']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
      <Field label="Details (optional)">{(p) => <textarea {...p} className="textarea" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />}</Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={async () => { const ok = await run(() => post('/reports', { targetType, targetId, reason, details })); if (ok) { toast('Thanks. Our team will take a look.'); onClose(); } }}>Send report</Button></div>
    </Dialog>
  );
}

export default function GameDetail() {
  const { slug } = useParams(); const { me } = useAuth(); const nav = useNavigate(); const [sp, setSp] = useSearchParams();
  const s = useAsync(() => get(`/games/${slug}`), [slug, me?.id]);
  const [entry, setEntry] = useState(false); const [report, setReport] = useState(false); const { run } = useAction(); const toast = useToast();
  const g = s.data?.game;
  usePageTitle(g?.title ?? 'Game');
  useEffect(() => { if (g) void post('/events', { event: 'game_view', gameId: g.id }).catch(() => {}); }, [g?.id]);
  useEffect(() => { if (g && sp.get('play') === '1') { if (!me) nav(`/auth?next=${encodeURIComponent(`/g/${g.slug}?play=1`)}`); else setEntry(true); sp.delete('play'); setSp(sp, { replace: true }); } }, [g?.id, me?.id]); // eslint-disable-line
  if (s.loading && !s.data) return <div className="stack-lg"><Skeleton h={260} /><Skeleton h={200} /></div>;
  if (s.error?.status === 410 || s.error?.status === 404) return <EmptyState title={s.error.status === 404 ? 'We could not find that game' : 'This game is not available right now'} body={s.error.message} action={<LinkButton to="/explore" variant="primary">Discover other games</LinkButton>} />;
  if (s.error && !s.data) return <ErrorState error={s.error} onRetry={s.reload} />;
  if (!g) return null;
  const v = s.data.viewer; const url = `${location.origin}/g/${g.slug}`;
  const toggle = (path: string, on: boolean, msg: string) => async () => {
    if (!me) return nav(`/auth?next=${encodeURIComponent(`/g/${g.slug}`)}`);
    await run(() => (on ? del(path) : post(path)), msg); s.reload();
  };
  const play = () => { void post('/events', { event: 'play_click', gameId: g.id }).catch(() => {}); if (!me) nav(`/auth?next=${encodeURIComponent(`/g/${g.slug}?play=1`)}`); else setEntry(true); };
  return (
    <div className="stack-lg">
      <div className="two-col">
        <div className="stack-lg">
          <header className="stack">
            <div style={{ borderRadius: 'var(--r-lg)', overflow: 'hidden', border: '1px solid var(--border)' }}><Cover slug={g.slug} hue={g.accentHue} title={g.title} className="cover" /></div>
            <div className="stack-sm"><div className="row">{g.category && <Badge>{g.category}</Badge>}<Badge>{g.maxPlayers} players</Badge><Badge>{g.minutes} min</Badge></div>
              <h1>{g.title}</h1><p className="text2" style={{ fontSize: '1.1rem' }}>{g.tagline}</p></div>
            <div className="row between"><Link to={`/c/${g.creator.handle}`} className="row nowrap" style={{ textDecoration: 'none', color: 'var(--text)' }}><Avatar name={g.creator.displayName} color={g.creator.avatarColor} image={g.creator.avatarUrl} /><span><b>{g.creator.displayName}</b><span className="small muted"> · {g.creator.followers} {g.creator.followers === 1 ? 'follower' : 'followers'}</span></span></Link>
              <Button size="sm" onClick={toggle(`/creators/${g.creator.id}/follow`, v.following, v.following ? 'Unfollowed' : `Following ${g.creator.displayName}`)}>{v.following ? 'Following' : 'Follow'}</Button></div>
          </header>
          <PreviewPlayer onPlay={() => void post('/events', { event: 'preview_play', gameId: g.id }).catch(() => {})} />
          <section className="stack" aria-label="About this game">
            <h2>About this game</h2><p className="text2">{g.description}</p>
            <dl className="stats" style={{ margin: 0 }}>
              <div className="stat"><dt className="small muted">Objective</dt><dd style={{ margin: 0 }}>{g.objective}</dd></div>
              <div className="stat"><dt className="small muted">Round length</dt><dd style={{ margin: 0 }}>About {g.minutes} min, {g.rules.turns} turns of {g.rules.turnSeconds}s</dd></div>
              <div className="stat"><dt className="small muted">Players</dt><dd style={{ margin: 0 }}>{g.minPlayers === g.maxPlayers ? g.maxPlayers : `${g.minPlayers} to ${g.maxPlayers}`} (two roles)</dd></div>
              <div className="stat"><dt className="small muted">Controls</dt><dd style={{ margin: 0 }}>Tap or click the buttons, or use arrow keys</dd></div>
            </dl>
            <h3>How to play</h3><p className="text2">{g.howToPlay}</p>
            <div className="grid-cards">{g.roles.map((r: any) => <div key={r.id} className="card"><h3>{r.label}</h3><p className="small text2">{r.description}</p></div>)}</div>
          </section>
          <section className="card stack-sm" aria-label="Rules and conditions" id="rules">
            <h2>Rules and conditions</h2>
            <dl className="stack-sm" style={{ margin: 0 }}>
              {[['Cost to play', g.conditions.participationCost], ['Prize', g.conditions.prize.message], ['Who can play', g.conditions.eligibility], ['How results are decided', g.conditions.outcome]].map(([k, val]) => <div key={k}><dt className="small muted">{k}</dt><dd style={{ margin: 0 }}>{val}</dd></div>)}
            </dl>
            <ul className="small text2" style={{ margin: 0, paddingLeft: 18 }}>{g.conditions.restrictions.map((r: string) => <li key={r}>{r}</li>)}</ul>
          </section>
        </div>
        <aside className="stack sticky" aria-label="Play">
          <div className="panel stack">
            <Button variant="primary" size="lg" block onClick={play}><Icon name="users" size={20} />Play with a friend</Button>
            <div className="row">
              <ShareButton title={g.title} url={url} onShared={(c) => void post('/events', { event: 'share', gameId: g.id, channel: c }).catch(() => {})} />
              <Button onClick={toggle(`/games/${g.id}/save`, v.saved, v.saved ? 'Removed from saved' : 'Saved')} aria-pressed={v.saved}><Icon name="bookmark" size={18} />{v.saved ? 'Saved' : 'Save'}</Button>
              <Button onClick={toggle(`/games/${g.id}/favorite`, v.favorite, v.favorite ? 'Removed from favorites' : 'Added to favorites')} aria-pressed={v.favorite}><Icon name="heart" size={18} />{v.favorite ? 'Favorite' : 'Favorite'}</Button>
            </div>
            <p className="small muted">Solo play is not available for this game. You need one friend.</p>
          </div>
          <div className="card stack-sm"><h3>Community</h3>
            {g.social.completedSessions > 0 ? <p><b className="num">{g.social.completedSessions}</b> rounds completed by <b className="num">{g.social.distinctPlayers}</b> players</p> : <p className="text2">No rounds have been completed yet. Be one of the first.</p>}
            <p className="tiny muted">Player ratings are not available yet.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => (me ? setReport(true) : toast('Sign in to report a game.', 'err'))}><Icon name="flag" size={16} />Report this game</Button>
        </aside>
      </div>
      {s.data.similar.length > 0 && <section className="stack-sm"><h2>Similar games</h2><div className="grid-cards">{s.data.similar.map((x: any) => <GameCard key={x.id} g={x} />)}</div></section>}
      {entry && <EntryDialog game={g} onClose={() => setEntry(false)} />}
      {report && <ReportDialog targetType="GAME" targetId={g.id} label={g.title} onClose={() => setReport(false)} />}
    </div>
  );
}
export const _x = ApiErr;
