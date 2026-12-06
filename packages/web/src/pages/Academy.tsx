import { Link, useParams } from 'react-router-dom';
import { GUIDES, guideBySlug } from '../lib/academy';
import { Badge, EmptyState, LinkButton, usePageTitle } from '../ui';
import { SiteFooter } from './Prompts';

export function AcademyHome() {
  usePageTitle('Academy');
  return (
    <div className="page-wide stack-lg"><header className="stack-sm" style={{ paddingTop: 'var(--s6)' }}><h1>Academy</h1><p className="lead">Short guides to writing prompts, testing games and getting them published.</p></header>
      <div className="guides">{GUIDES.map((g) => <Link key={g.slug} to={`/academy/${g.slug}`} className="guide"><Badge>{g.minutes} min read</Badge><h3>{g.title}</h3><p className="text2 small">{g.summary}</p></Link>)}</div>
      <SiteFooter /></div>
  );
}
export function AcademyGuide() {
  const { slug = '' } = useParams(); const g = guideBySlug(slug); usePageTitle(g?.title ?? 'Guide');
  if (!g) return <EmptyState title="We could not find that guide" action={<LinkButton to="/academy" variant="primary">All guides</LinkButton>} />;
  const i = GUIDES.indexOf(g); const next = GUIDES[(i + 1) % GUIDES.length]!;
  return (
    <div className="page-wide"><article className="article" style={{ paddingTop: 'var(--s6)' }}>
      <Link to="/academy" className="small">Academy</Link><h1 style={{ fontSize: 'clamp(1.8rem, 4.5vw, 2.8rem)' }}>{g.title}</h1><p className="muted">{g.minutes} min read</p>
      {g.blocks.map((b, k) => <div key={k} className="stack-sm">{b.h && <h2 style={{ fontSize: '1.4rem' }}>{b.h}</h2>}{b.p && <p>{b.p}</p>}{b.ex && <p className="ex">{b.ex}</p>}{b.ul && <ul>{b.ul.map((x) => <li key={x}>{x}</li>)}</ul>}{b.ol && <ol>{b.ol.map((x) => <li key={x}>{x}</li>)}</ol>}</div>)}
      <div className="row between" style={{ marginTop: 'var(--s5)' }}><LinkButton to="/prompts" variant="primary">Browse prompts</LinkButton><Link to={`/academy/${next.slug}`}>Next: {next.title}</Link></div></article>
      <SiteFooter /></div>
  );
}
