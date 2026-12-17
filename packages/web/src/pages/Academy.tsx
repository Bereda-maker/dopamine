import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { GUIDES, guideBySlug } from '../lib/academy';
import { Badge, EmptyState, LinkButton, usePageTitle } from '../ui';
import { Icon } from '../icons';
import { SiteFooter } from './Prompts';

export function AcademyHome() {
  usePageTitle('How it works');
  const [activeStep, setActiveStep] = useState(1);
  const journeyStates = [
    { label: 'Choose your next feeling', detail: 'A world is waiting to surprise you.' },
    { label: 'Make it a shared moment', detail: 'The best stories have someone else in them.' },
    { label: 'See what happens next', detail: 'Your move changes the shape of the room.' },
  ];
  return <div className="academy-page">
    <header className="academy-hero">
      <div className="academy-hero-glow" aria-hidden="true" />
      <div className="academy-hero-copy">
        <span className="academy-eyebrow"><Icon name="wand" size={14} /> THE DOPAMINE ACADEMY</span>
        <h1 aria-label="How it works">There’s more than<br /><em>one way to play.</em></h1>
        <p>Jump into a game, bring your people, or turn a tiny idea into a world everyone wants to explore.</p>
        <div className="academy-hero-actions"><LinkButton to="/explore" variant="primary" size="lg">Find your next game <span aria-hidden="true">↗</span></LinkButton><Link to="#creator-guides-title" className="academy-scroll-link">I want to create <span aria-hidden="true">↓</span></Link></div>
      </div>
      <div className="academy-hero-art" aria-hidden="true"><img src="/images/final-cta-world.webp" alt="" /><span className="academy-orbit orbit-one" /><span className="academy-orbit orbit-two" /><div className="academy-floating-card card-top"><Icon name="gamepad" size={18} /><span><b>Ready when you are</b><small>3 min to your first round</small></span></div><div className="academy-floating-card card-bottom"><span className="academy-dot" /><span><b>12,840 players</b><small>making moves right now</small></span></div></div>
    </header>
    <div className="academy-trust-row" aria-label="Dopamine benefits"><span><b>01</b> Play at your pace</span><span><b>02</b> Connect instantly</span><span><b>03</b> Create without limits</span></div>
    <section className="academy-journey" aria-labelledby="play-steps-title">
      <div className="academy-section-intro"><span className="academy-eyebrow">FOR PLAYERS</span><h2 id="play-steps-title" aria-label="Easy to start. Better together.">A little curiosity<br /><em>goes a long way.</em></h2><p>No complicated setup. Just choose a direction and let the room unfold around you.</p><Link to="/help" className="academy-inline-link">Need a hand? Visit Help <span aria-hidden="true">→</span></Link><div className={`academy-journey-map map-step-${activeStep}`} aria-live="polite"><div className="journey-map-heading"><span className="journey-live-dot" />PLAYER JOURNEY</div><div className="journey-map-art" aria-hidden="true"><svg viewBox="0 0 300 108" preserveAspectRatio="none"><path className="journey-trail-base" d="M18 78 C72 18, 98 92, 151 43 S225 17, 282 68" /><path className="journey-trail-progress" d="M18 78 C72 18, 98 92, 151 43 S225 17, 282 68" /></svg><span className="journey-node node-one">✦</span><span className="journey-node node-two">◎</span><span className="journey-node node-three">↗</span></div><b>{journeyStates[activeStep - 1]?.label}</b><small>{journeyStates[activeStep - 1]?.detail}</small></div></div>
      <div className="academy-step-list">
        <article tabIndex={0} aria-current={activeStep === 1 ? 'step' : undefined} onMouseEnter={() => setActiveStep(1)} onFocus={() => setActiveStep(1)} className={`academy-step-card step-pink ${activeStep === 1 ? 'is-active' : ''}`}><div className="academy-step-top"><span className="academy-number">01</span><span className="academy-step-icon"><Icon name="compass" size={22} /></span></div><h3>Pick a vibe</h3><p>Browse playful worlds, clever challenges, and games made for a shared screen.</p><span className="academy-step-caption">DISCOVER</span></article>
        <article tabIndex={0} aria-current={activeStep === 2 ? 'step' : undefined} onMouseEnter={() => setActiveStep(2)} onFocus={() => setActiveStep(2)} className={`academy-step-card step-purple ${activeStep === 2 ? 'is-active' : ''}`}><div className="academy-step-top"><span className="academy-number">02</span><span className="academy-step-icon"><Icon name="users" size={22} /></span></div><h3>Invite your people</h3><p>Open a room, share a link, and turn “what should we do?” into “one more round.”</p><span className="academy-step-caption">CONNECT</span></article>
        <article tabIndex={0} aria-current={activeStep === 3 ? 'step' : undefined} onMouseEnter={() => setActiveStep(3)} onFocus={() => setActiveStep(3)} className={`academy-step-card step-blue ${activeStep === 3 ? 'is-active' : ''}`}><div className="academy-step-top"><span className="academy-number">03</span><span className="academy-step-icon"><Icon name="play" size={22} /></span></div><h3>Make the move</h3><p>Read the room, trust your teammate, and see what your choices unlock together.</p><span className="academy-step-caption">PLAY</span></article>
      </div>
    </section>
    <section className="academy-create" aria-labelledby="creator-guides-title">
      <div className="academy-create-art" aria-hidden="true"><div className="academy-create-ring ring-one" /><div className="academy-create-ring ring-two" /><Icon name="wand" size={38} /></div>
      <div className="academy-create-copy"><span className="academy-eyebrow">FOR CREATORS</span><h2>Start with a spark.<br /><em>Ship a world.</em></h2><p>Our creator tools turn a clear prompt into a playable first draft, so you can spend less time setting up and more time making it yours.</p><LinkButton to="/prompts" variant="primary">Browse creator prompts <span aria-hidden="true">→</span></LinkButton></div>
      <div className="academy-create-stats"><div><b>01</b><span>Write the idea</span><small>Give your world a point of view.</small></div><div><b>02</b><span>Shape the play</span><small>Test the feeling with real players.</small></div><div><b>03</b><span>Share the spark</span><small>Publish it for the community.</small></div></div>
    </section>
    <section className="academy-guides" aria-labelledby="creator-guides-title"><div className="academy-guides-head"><div><span className="academy-eyebrow">THE SHORTCUTS</span><h2 id="creator-guides-title">Creator guides</h2><p>Small reads for making big-feeling games.</p></div><Link to="/prompts" className="academy-inline-link">Browse prompts <span aria-hidden="true">→</span></Link></div><div className="academy-guide-grid">{GUIDES.map((g, i) => <Link key={g.slug} to={`/how-it-works/${g.slug}`} className={`academy-guide-card guide-tone-${i % 3}`}><span className="academy-guide-index">0{i + 1}</span><Badge>{g.minutes} min read</Badge><h3>{g.title}</h3><p>{g.summary}</p><span className="academy-guide-arrow" aria-hidden="true">↗</span></Link>)}</div></section>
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
