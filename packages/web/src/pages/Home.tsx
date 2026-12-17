import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Cover } from '../art';
import { Icon } from '../icons';
import { get, post, useAsync, type GameCardData } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Avatar, Badge, Button, CardSkeletons, ErrorState, EmptyState, GameCard, LinkButton, Section, Skeleton, Tabs, ago, useAction, usePageTitle } from '../ui';

const TAB_SORT = { featured: 'recommended', popular: 'popular', recent: 'newest' } as const;
/** Featured / Popular / Recent gallery with category chips. */
function Gallery() {
  const [tab, setTab] = useState<'featured' | 'popular' | 'recent'>('featured'); const [cat, setCat] = useState('');
  const cats = useAsync(() => get('/categories'), []);
  const list = useAsync(() => get(`/games?sort=${TAB_SORT[tab]}&limit=8${cat ? `&category=${encodeURIComponent(cat)}` : ''}`), [tab, cat]);
  return (
    <section className="stack" aria-label="Game gallery">
      <div className="section-head"><h2>Games to play</h2><Link to={`/explore?sort=${TAB_SORT[tab]}${cat ? `&category=${encodeURIComponent(cat)}` : ''}`} className="small">See all</Link></div>
      <Tabs label="Gallery" value={tab} onChange={setTab} tabs={[{ id: 'featured', label: 'Featured' }, { id: 'popular', label: 'Popular' }, { id: 'recent', label: 'Recent' }]} />
      <div className="row" role="group" aria-label="Categories"><button className="chip" aria-pressed={!cat} onClick={() => setCat('')}>All</button>{cats.data?.categories.map((c: any) => <button key={c.name} className="chip" aria-pressed={cat === c.name} onClick={() => setCat(c.name)}>{c.name}</button>)}</div>
      {list.loading && !list.data ? <CardSkeletons n={4} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data?.games.length ? <div className="grid-cards">{list.data.games.map((g: GameCardData) => <GameCard key={g.id} g={g} hint={tab === 'recent' && Date.now() - new Date(g.publishedAt).getTime() < 14 * 86400000 ? 'New' : undefined} />)}</div> : <EmptyState title="No games in this category yet" action={<button className="btn" onClick={() => setCat('')}>Show all games</button>} />}
    </section>
  );
}

export default function Home() {
  usePageTitle('Home'); const { me } = useAuth(); const { run } = useAction();
  const s = useAsync(() => get('/home'), [me?.id]);
  if (s.loading && !s.data) return <div className="stack-lg"><Skeleton h={360} /><CardSkeletons n={4} /></div>;
  if (s.error && !s.data) return <ErrorState error={s.error} onRetry={s.reload} />;
  const d = s.data!; const f: GameCardData | null = d.featured;
  if (!f) return <EmptyState title="No games yet" body="New games are on the way. Check back soon." action={<LinkButton to="/explore">Explore</LinkButton>} />;
  return (
    <div className="stack-lg home-page">
      <section className="player-welcome">
        <div className="player-welcome-copy"><span className="workspace-kicker"><Icon name="sparkles" size={14} />PLAYER LOUNGE</span><h1>{me ? `Welcome back, ${me.profile.displayName.split(' ')[0]}.` : 'Ready for your next great round?'}</h1><p className="text2">Pick a game, invite someone you like, and make a memory together.</p><div className="home-quick-actions"><LinkButton to="/explore" variant="primary"><Icon name="compass" size={18} />Explore games</LinkButton>{me && <Link to="/following" className="home-secondary-action"><Icon name="heart" size={16} />See what friends follow</Link>}</div></div>
        <div className="player-welcome-orbit" aria-hidden><span><Icon name="gamepad" size={23} /></span><i /><i /><small>Find your next<br />favorite</small></div>
      </section>
      <section className="hero" aria-label="Featured game">
        <Cover slug={f.slug} hue={f.accentHue} />
        <div className="hero-body">
          <div className="row"><Badge>Featured</Badge>{f.category && <Badge>{f.category}</Badge>}</div>
          <h1>{f.title}</h1>
          <p className="text2" style={{ fontSize: '1.1rem' }}>{f.tagline}</p>
          <p className="small"><Link to={`/c/${f.creator.handle}`} style={{ color: '#fff' }}>by {f.creator.displayName}</Link>{f.stats.completed > 0 ? <> &nbsp;·&nbsp; <span className="num">{f.stats.completed}</span> rounds played</> : <> &nbsp;·&nbsp; Be among the first to play</>}</p>
          <div className="row"><LinkButton to={`/g/${f.slug}?play=1`} variant="primary" size="lg">Play</LinkButton><LinkButton to={`/g/${f.slug}`} size="lg">View game</LinkButton></div>
        </div>
      </section>

      {d.continuePlaying.length > 0 && (
        <Section title="Continue playing">
          <div className="scroller">{d.continuePlaying.map((x: any) => <div key={x.game.id} className="stack-sm"><GameCard g={x.game} hint={`Played ${ago(x.lastPlayedAt)}`} /><Link className="btn sm" to={`/g/${x.game.slug}?play=1`}>Play again</Link></div>)}</div>
        </Section>
      )}
      {me && d.friendsPlaying.length > 0 && (
        <Section title="Friends are playing">
          <div className="grid-cards">{d.friendsPlaying.map((x: any) => (
            <div key={x.roomCode} className="card stack-sm">
              <div className="row nowrap"><Avatar name={x.friend.displayName} color={x.friend.avatarColor} image={x.friend.avatarUrl} /><div><b>{x.friend.displayName}</b><div className="small muted">is hosting {x.game.title}</div></div></div>
              <Link to={`/g/${x.game.slug}`} className="small">{x.game.title} by {x.game.creator.displayName}</Link>
              <LinkButton to={`/join/${x.roomCode}`} variant="primary" size="sm">Join their room</LinkButton>
            </div>))}</div>
        </Section>
      )}
      {me && d.friendsPlaying.length === 0 && <div className="notice info"><div>No friends are in a room right now. <Link to="/activity">Add friends</Link> to see what they play.</div></div>}
      {me && d.recommendedFriends?.length > 0 && <Section title="People you may know" to="/activity?tab=f"><div className="home-people-grid">{d.recommendedFriends.map((p: any) => <div key={p.id} className="home-person-card card"><Link to={`/u/${p.username}`} className="row nowrap" style={{ textDecoration: 'none', color: 'var(--text)' }}><Avatar name={p.displayName} color={p.avatarColor} image={p.avatarUrl} size={44} /><span><b>{p.displayName}</b><br /><span className="small muted">@{p.username}</span></span></Link><div className="home-person-meta"><span>{p.rounds ? `${p.rounds} rounds played` : 'New to the lobby'}</span><Button size="sm" variant="primary" onClick={async () => { const r = await run(() => post('/friends/request', { username: p.username }), 'Friend request sent'); if (r) s.reload(); }}>Add friend</Button></div></div>)}</div></Section>}
      {me && d.creatorsToFollow?.length > 0 && <Section title="Creators to follow" to="/explore?sort=creatorFavorites"><div className="home-creators-row">{d.creatorsToFollow.map((c: any) => <div key={c.id} className="home-creator-card card"><Link to={`/c/${c.handle}`} className="home-creator-identity"><span className="following-avatar-ring"><Avatar name={c.displayName} color={c.avatarColor} image={c.avatarUrl} size={42} /></span><span><b>{c.displayName}</b><small>@{c.handle}</small></span></Link><p>{c.latest ? `Latest: ${c.latest}` : 'Exploring new ideas'}</p><Button size="sm" onClick={async () => { const r = await run(() => post(`/creators/${c.id}/follow`), `Following ${c.displayName}`); if (r) s.reload(); }}><Icon name="heart" size={14} />Follow</Button></div>)}</div></Section>}
      {me && <section className="home-tool-strip"><div><span className="workspace-kicker"><Icon name="sparkles" size={14} />MAKE IT YOURS</span><h2>Keep your next move close.</h2><p className="text2">Save games for later, catch up with friends, or tune your notification flow.</p></div><div className="home-tool-links"><Link to="/saved"><Icon name="bookmark" size={17} /><span><b>Saved games</b><small>Your play-later shelf</small></span></Link><Link to="/activity"><Icon name="bell" size={17} /><span><b>Activity</b><small>Invites and friend updates</small></span></Link><Link to="/settings"><Icon name="settings" size={17} /><span><b>Personalize</b><small>Make the app feel yours</small></span></Link></div></section>}
      <Gallery />
      {me && d.recommended.length > 0 && <Section title="Recommended for you" to="/explore"><div className="grid-cards">{d.recommended.map((g: GameCardData) => <GameCard key={g.id} g={g} />)}</div></Section>}
    </div>
  );
}
