import { Link, Navigate, useParams } from 'react-router-dom';
import { GUIDES, guideBySlug } from '../lib/academy';
import { Badge, EmptyState, LinkButton, usePageTitle } from '../ui';
import { SiteFooter } from './Prompts';

export function AcademyHome() {
  usePageTitle('How it works');
  return <div className="page-wide stack-lg">
    <header className="stack-sm" style={{ paddingTop: 'var(--s6)' }}>
      <span className="landing-kicker">PLAY TOGETHER, MAKE SOMETHING NEW</span>
      <h1>How it works</h1>
      <p className="lead">Start with a game, team up with a friend, or learn how to create one of your own.</p>
    </header>
    <section className="landing-section landing-how" aria-labelledby="play-steps-title">
      <div className="landing-section-head"><div><span className="landing-kicker">FOR PLAYERS</span><h2 id="play-steps-title">Easy to start. Better together.</h2><p>Three small steps between “what should we play?” and your next shared win.</p></div></div>
      <div className="landing-steps">
        <article className="landing-step"><span className="step-index">01</span><span className="step-icon"><span aria-hidden="true">↗</span></span><h3>Pick a game</h3><p>Find a published game that sounds fun, or browse prompts that spark new worlds.</p></article>
        <article className="landing-step"><span className="step-index">02</span><span className="step-icon"><span aria-hidden="true">◎</span></span><h3>Bring a friend</h3><p>Start a room and share its invite link. You and your teammate can plan and play together.</p></article>
        <article className="landing-step"><span className="step-index">03</span><span className="step-icon"><span aria-hidden="true">✦</span></span><h3>Make your move</h3><p>Trade what you know, choose a route, and see where your teamwork takes you.</p></article>
      </div>
      <div className="row"><LinkButton to="/explore" variant="primary">Explore games <span aria-hidden="true">→</span></LinkButton><LinkButton to="/help">Visit Help</LinkButton></div>
    </section>
    <section className="section-xl" aria-labelledby="creator-guides-title">
      <div className="landing-section-head"><div><span className="landing-kicker">FOR CREATORS</span><h2 id="creator-guides-title">Creator guides</h2><p>Short guides to writing prompts, testing games and getting them published.</p></div><Link to="/prompts" className="landing-text-link">Browse prompts <span aria-hidden="true">→</span></Link></div>
      <div className="guides">{GUIDES.map((g) => <Link key={g.slug} to={`/how-it-works/${g.slug}`} className="guide"><Badge>{g.minutes} min read</Badge><h3>{g.title}</h3><p className="text2 small">{g.summary}</p></Link>)}</div>
    </section>
    <SiteFooter />
  </div>;
}

export function AcademyGuide() {
  const { slug = '' } = useParams(); const g = guideBySlug(slug); usePageTitle(g?.title ?? 'Creator guide');
  if (!g) return <EmptyState title="We could not find that guide" action={<LinkButton to="/how-it-works" variant="primary">How it works</LinkButton>} />;
  const i = GUIDES.indexOf(g); const next = GUIDES[(i + 1) % GUIDES.length]!;
  return <div className="page-wide"><article className="article" style={{ paddingTop: 'var(--s6)' }}>
    <Link to="/how-it-works" className="small">How it works</Link><span className="landing-kicker">CREATOR GUIDE</span><h1 style={{ fontSize: 'clamp(1.8rem, 4.5vw, 2.8rem)' }}>{g.title}</h1><p className="muted">{g.minutes} min read</p>
    {g.blocks.map((b, k) => <div key={k} className="stack-sm">{b.h && <h2 style={{ fontSize: '1.4rem' }}>{b.h}</h2>}{b.p && <p>{b.p}</p>}{b.ex && <p className="ex">{b.ex}</p>}{b.ul && <ul>{b.ul.map((x) => <li key={x}>{x}</li>)}</ul>}{b.ol && <ol>{b.ol.map((x) => <li key={x}>{x}</li>)}</ol>}</div>)}
    <div className="row between" style={{ marginTop: 'var(--s5)' }}><LinkButton to="/prompts" variant="primary">Browse prompts</LinkButton><Link to={`/how-it-works/${next.slug}`}>Next: {next.title}</Link></div>
  </article><SiteFooter /></div>;
}

export function AcademyRedirect() {
  const { slug } = useParams();
  return <Navigate to={slug ? `/how-it-works/${slug}` : '/how-it-works'} replace />;
}
