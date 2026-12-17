import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DIFFICULTY, TEMPLATE_CATEGORIES, type Difficulty } from '@dopamine/core';
import { MapPreview } from '../art';
import { Icon } from '../icons';
import { ApiErr, get, post, useAsync } from '../lib/api';
import { useAuth } from '../lib/auth';
import { templateVisual } from '../lib/templateImages';
import { Reveal, RollingHeadline } from '../motion';
import { Async, Badge, Button, CardSkeletons, Dialog, EmptyState, LinkButton, Logo, Tabs, useToast, usePageTitle } from '../ui';
import { PricingPlans } from './Pricing';
import { GUIDES } from '../lib/academy';

export interface Tpl { id: string; title: string; category: string; tier: 'FREE' | 'PREMIUM'; difficulty: Difficulty; summary: string; tags: string[]; layout: 'grid' | 'corridor' | 'tower' | 'sprawl'; density: number; seconds: number | null; featured: boolean; order: number; uses: number; locked: boolean; prompt: string | null }
export const LAYOUT_NAME: Record<Tpl['layout'], string> = { grid: 'City grid', corridor: 'Long corridor', tower: 'Tall tower', sprawl: 'Wide sprawl' };

export async function copyPrompt(t: Tpl, toast: (m: string, k?: 'ok' | 'err') => void) {
  if (!t.prompt) return;
  try { await navigator.clipboard.writeText(t.prompt); toast('Prompt copied'); } catch { toast('Copy failed. Open the prompt and select the text.', 'err'); }
}

/** Gallery card. The preview plays when the card is hovered or focused. */
export function PromptCard({ t, onOpen, selected }: { t: Tpl; onOpen: (t: Tpl) => void; selected?: boolean }) {
  const toast = useToast();
  const d = DIFFICULTY[t.difficulty]; const visual = templateVisual(t);
  return (
      <article className={`pcard ${t.locked ? 'locked' : ''}`}>
      <div className="pcard-frame">
      <button type="button" className="pcard-media" aria-label={`${t.title}${t.locked ? ' (Premium)' : ''}: open details`} aria-pressed={selected} onClick={() => onOpen(t)}>
        <img className="pcard-photo" src={visual.src} alt={visual.alt} loading="lazy" decoding="async" />
        <span className="pcard-image-shade" aria-hidden="true" />
        <span className="scene-note"><span className="scene-note-dot" />GAME WORLD <i aria-hidden="true">↗</i></span>
        <span className="pcard-tags"><Badge>{t.category}</Badge>{t.tier === 'PREMIUM' ? <Badge tone="brand"><Icon name={t.locked ? 'lock' : 'check'} size={13} />Premium</Badge> : <Badge tone="success">Free</Badge>}</span>
      </button>
      <div className="pcard-actions">
        {t.locked ? <Link className="btn sm" to="/prompts#pricing"><Icon name="lock" size={15} />Go Premium</Link> : <Button size="sm" onClick={() => void copyPrompt(t, toast)}><Icon name="copy" size={15} />Copy prompt</Button>}
        <Button size="sm" onClick={() => onOpen(t)}>Open</Button>
      </div>
      </div>
      <div className="pcard-title"><b>{t.title}</b><span>{d.label} · {d.turns} turns</span></div>
      {t.uses > 0 && <span className="tiny muted">{t.uses} {t.uses === 1 ? 'game' : 'games'} generated from this</span>}
    </article>
  );
}

export function TemplateDialog({ t, onClose, onUse }: { t: Tpl; onClose: () => void; onUse?: (t: Tpl) => void }) {
  const { me } = useAuth(); const toast = useToast(); const nav = useNavigate(); const isCreator = !!me?.roles.includes('creator'); const d = DIFFICULTY[t.difficulty]; const visual = templateVisual(t);
  const use = () => { if (onUse) return onUse(t); onClose(); nav(!me ? `/auth?next=${encodeURIComponent(`/creator/studio?template=${t.id}`)}` : isCreator ? `/creator/studio?template=${t.id}` : '/creator/apply'); };
  return (
    <Dialog title={t.title} onClose={onClose}>
      <div className="dlg-preview dlg-photo"><img src={visual.src} alt={visual.alt} /></div>
      <p className="tiny muted">A glimpse of this game world. Your game gets its own map when you generate it.</p>
      <div className="row"><Badge>{t.category}</Badge><Badge tone={t.tier === 'PREMIUM' ? 'brand' : 'success'}>{t.tier === 'PREMIUM' ? 'Premium' : 'Free'}</Badge>{t.tags.map((x) => <Badge key={x}>{x}</Badge>)}</div>
      <p className="text2">{t.summary}</p>
      <div className="facts card"><div><span className="small muted">Difficulty</span><b>{d.label}</b></div><div><span className="small muted">Turns</span><b className="num">{d.turns}</b></div><div><span className="small muted">Seconds per turn</span><b className="num">{t.seconds ?? d.turnSeconds}</b></div><div><span className="small muted">Map style</span><b>{LAYOUT_NAME[t.layout]}</b></div></div>
      <div style={{ position: 'relative' }}>
        <div className={`promptbox ${t.locked ? 'blur' : ''}`} aria-label="Prompt text">{t.prompt ?? 'This prompt is part of the Premium library. Premium creators can read it, copy it and generate from it in Prompt Studio. The map style, timing and difficulty shown above are what the template builds.'}</div>
        {t.locked && <div className="row" style={{ position: 'absolute', inset: 0, justifyContent: 'center' }}><Badge tone="brand"><Icon name="lock" size={14} />Premium prompt</Badge></div>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {t.locked ? <LinkButton to="/prompts#pricing" variant="primary">Go Premium →</LinkButton> : <><Button onClick={() => void copyPrompt(t, toast)}><Icon name="copy" size={16} />Copy prompt</Button><Button variant="primary" onClick={use}>{me && !isCreator ? 'Become a creator to use it' : 'Use in Prompt Studio'}</Button></>}
      </div>
    </Dialog>
  );
}

const PAGE = 18;
const TABS = [{ id: 'featured', label: 'Featured' }, { id: 'popular', label: 'Popular' }, { id: 'recent', label: 'Recent' }] as const;
/** Featured / Popular / Recent tabs, category chips and search over the whole prompt library. */
export function PromptGallery({ templates, onOpen, selectedId }: { templates: Tpl[]; onOpen: (t: Tpl) => void; selectedId?: string }) {
  const [tab, setTab] = useState<'featured' | 'popular' | 'recent'>('featured'); const [chip, setChip] = useState('All'); const [q, setQ] = useState(''); const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [tab, chip, q]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let l = templates.filter((t) => (chip === 'All' || t.category === chip || (chip === 'Free' && t.tier === 'FREE') || (chip === 'Premium' && t.tier === 'PREMIUM')) && (!needle || `${t.title} ${t.summary} ${t.category} ${t.tags.join(' ')}`.toLowerCase().includes(needle)));
    l = [...l].sort(tab === 'featured' ? (a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order : tab === 'popular' ? (a, b) => b.uses - a.uses || Number(b.featured) - Number(a.featured) || a.order - b.order : (a, b) => b.order - a.order);
    return l;
  }, [templates, tab, chip, q]);
  const chips = ['All', ...TEMPLATE_CATEGORIES, 'Free', 'Premium'];
  return (
    <section className="filters" aria-label="Prompt library">
      <div className="bar"><Tabs label="Sort prompts" value={tab} onChange={setTab} tabs={TABS.map((x) => ({ id: x.id, label: x.label }))} />
        <div className="field" style={{ minWidth: 220 }}><label htmlFor="pq" className="sr-only">Search prompts</label><input id="pq" className="input" type="search" placeholder="Search prompts" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <div className="chips" role="group" aria-label="Categories">{chips.map((c) => <button key={c} className="chip" aria-pressed={chip === c} onClick={() => setChip(c)}>{c}</button>)}</div>
      <p className="small muted" role="status">{list.length} {list.length === 1 ? 'prompt' : 'prompts'}{tab === 'popular' && !templates.some((t) => t.uses > 0) ? ' · no games generated yet, showing the featured order' : ''}</p>
      {list.length === 0 ? <EmptyState title="No prompts match" body="Try another word or category." action={<Button onClick={() => { setQ(''); setChip('All'); }}>Clear filters</Button>} /> : (
        <><div className="pgrid">{list.slice(0, shown).map((t) => <PromptCard key={t.id} t={t} onOpen={onOpen} selected={selectedId === t.id} />)}</div>
          {shown < list.length && <div className="row" style={{ justifyContent: 'center' }}><Button onClick={() => setShown((s) => s + PAGE)}>Show more ({list.length - shown} left)</Button></div>}</>
      )}
    </section>
  );
}

export function SiteFooter() {
  const siteUrl = typeof window === 'undefined' ? 'https://dopamine-ashen.vercel.app/' : window.location.origin;
  const shareUrl = encodeURIComponent(siteUrl);
  const shareText = encodeURIComponent('Discover original games on Dopamine. Bring your people and make a story.');
  return (
    <footer className="footer2 site-footer">
      <div className="footer-upper">
        <div className="footer-brand-block">
          <Logo />
          <p>Discover original games. Bring your people. Make a story.</p>
          <div className="footer-brand-badges">
            <span><Icon name="gamepad" size={15} /> Made for shared play</span>
            <span><Icon name="shield" size={15} /> 18+ · adults only</span>
          </div>
        </div>
        <div className="footer-discovery-card">
          <span className="footer-card-kicker"><i aria-hidden="true" /> YOUR NEXT GAME NIGHT</span>
          <strong>Find a world worth sharing.</strong>
          <p>Pick an original game and invite a friend into the story.</p>
          <Link to="/explore" className="footer-discovery-link">Explore games <span aria-hidden="true">→</span></Link>
          <span className="footer-card-sparkle" aria-hidden="true">✦</span>
        </div>
      </div>

      <div className="footer-link-groups">
        <nav className="footer-link-group" aria-label="Explore">
          <h3>Explore</h3>
          <Link to="/explore">Browse games</Link>
          <Link to="/how-it-works">How it works</Link>
          <Link to="/prompts">Game prompts</Link>
        </nav>
        <nav className="footer-link-group" aria-label="Create">
          <h3>Create</h3>
          <Link to="/creator/apply">Become a creator</Link>
          <Link to="/creator/studio">Prompt Studio</Link>
          <Link to="/about">About Dopamine</Link>
        </nav>
        <nav className="footer-link-group" aria-label="Help and support">
          <h3>Help &amp; support</h3>
          <Link to="/help">Help Center</Link>
          <Link to="/contact">Contact us</Link>
          <Link to="/help#safety">Responsible play</Link>
        </nav>
        <nav className="footer-link-group" aria-label="Policies">
          <h3>Policies</h3>
          <Link to="/help#eligibility">Eligibility</Link>
          <Link to="/help#terms">Terms of use (draft)</Link>
          <Link to="/help#privacy">Privacy policy (draft)</Link>
        </nav>
      </div>

      <div className="footer-community-row">
        <div className="footer-community-copy">
          <h3>Pass the game on</h3>
          <p>Know someone who’d love a new game night? Share Dopamine with them.</p>
        </div>
        <nav className="footer-social-links" aria-label="Share Dopamine">
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} target="_blank" rel="noreferrer" aria-label="Share Dopamine on Facebook"><SocialMark name="facebook" /> Facebook</a>
          <a href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`} target="_blank" rel="noreferrer" aria-label="Share Dopamine on X"><SocialMark name="x" /> X</a>
          <a href={`https://wa.me/?text=${shareText}%20${shareUrl}`} target="_blank" rel="noreferrer" aria-label="Share Dopamine on WhatsApp"><SocialMark name="whatsapp" /> WhatsApp</a>
        </nav>
        <button className="footer-top-button" type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth' })}>
          <span aria-hidden="true">↑</span> Back to top
        </button>
      </div>

      <div className="footer-bottom">
        <p>© 2026 Dopamine · For adults aged 18 and over.</p>
        <p className="footer-play-note"><Icon name="info" size={15} /> Every round is free. Results are simulated. No prizes or cash-outs.</p>
      </div>
    </footer>
  );
}

function SocialMark({ name }: { name: 'facebook' | 'x' | 'whatsapp' }) {
  if (name === 'facebook') return <svg className="social-mark facebook-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H8v3.1h2.8v8h3.4Z" /></svg>;
  if (name === 'x') return <svg className="social-mark x-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 4h3.7l3.6 4.8L16.8 4h2.1l-5.4 6.2L19.8 20h-3.7l-4-5.3L7.2 20H5.1l5.7-6.7L5.2 4Zm3 1.7H7.1l8.8 12.6h1.1L8.2 5.7Z" /></svg>;
  return <svg className="social-mark whatsapp-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2a8.7 8.7 0 0 0-7.5 13.1L3.2 21l4.9-1.3A8.7 8.7 0 1 0 12 3.2Z" /><path d="M8.7 8.1c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.2-.1.3 0 .5.5.9 1.2 1.6 2.1 2.1.2.1.3.1.5-.1l.7-.8c.2-.2.3-.2.6-.1l1.6.8c.2.1.3.3.2.6-.2.8-.8 1.4-1.5 1.6-.6.2-1.5 0-2.5-.4-1.4-.6-2.6-1.7-3.5-2.8-.8-1-1.3-2-1.3-2.9 0-.6.3-1.2.8-1.7Z" /></svg>;
}

/** The prompt-library home: hero, gallery, pricing, academy. Shown to visitors at / and to everyone at /prompts. */
export default function PromptsHome() {
  usePageTitle('Make your next game in minutes'); const tpl = useAsync(() => get('/prompt-templates'), []); const [open, setOpen] = useState<Tpl | null>(null); const { me } = useAuth();
  const total = tpl.data?.templates.length;
  return (
    <div className="page-wide">
      <section className="hero2" aria-label="Welcome">
        <div className="glow" aria-hidden />
        <div className="hero2-copy">
          <span className="pill-new">{total ? `${total} ready-to-use game prompts` : 'Ready-to-use game prompts'}</span>
          <RollingHeadline parts={[{ text: 'Make' }, { text: 'your', em: true }, { text: 'next game in minutes' }]} />
          <p className="lead" style={{ maxWidth: '52ch' }}>Pick a world, make it yours and build a two-player adventure. Playtest it with a friend, publish it, and send the link.</p>
          <div className="row hero2-actions"><a className="cta-lg" href="#pricing">Go Premium <span aria-hidden>→</span></a><LinkButton to="/explore" size="lg">Play a game</LinkButton></div>
          <p className="small muted">Free to start. Players never pay. {me ? '' : 'No card needed.'}</p>
        </div>
        <div className="hero-worlds" aria-label="A glimpse of the game worlds">
          <div className="hero-world hero-world-main"><img src="/images/templates/neon-city.webp" alt="Rainy neon city street at night" /><span className="hero-world-caption"><b>Neon after dark</b><small>01 — CITY ESCAPE</small></span></div>
          <div className="hero-world hero-world-side"><img src="/images/templates/canyon-road.webp" alt="Winding road through a red-rock canyon" loading="lazy" /><span className="hero-world-caption"><b>One last route</b><small>02 — OPEN ROAD</small></span></div>
          <div className="hero-world hero-world-stamp"><b>54</b><span>worlds<br />to explore</span></div>
        </div>
      </section>
      <Async state={tpl} skeleton={<CardSkeletons n={8} />}>{(d) => <PromptGallery templates={d.templates} onOpen={setOpen} />}</Async>

      <section className="section-xl" id="pricing" aria-label="Pricing"><Reveal><h2>Pricing</h2><p className="lead" style={{ marginTop: 12 }}>Free to start. Premium when you want more room.</p></Reveal>
        <Reveal><PricingPlans billing={tpl.data?.billing ?? { mode: 'disabled', priceCents: null }} plan={null} role={!me ? 'guest' : me.roles.includes('creator') ? 'creator' : 'player'} /></Reveal></section>

      <section className="section-xl" aria-label="Creator guides"><Reveal><div className="row between"><h2>Creator guides</h2><Link to="/how-it-works" className="small">How it works and all guides</Link></div></Reveal>
        <div className="guides">{GUIDES.slice(0, 3).map((g, i) => <Reveal key={g.slug} delay={i * 80}><Link to={`/how-it-works/${g.slug}`} className="guide"><Badge>{g.minutes} min read</Badge><h3>{g.title}</h3><p className="text2 small">{g.summary}</p></Link></Reveal>)}</div></section>
      <SiteFooter />
      {open && <TemplateDialog t={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
export const _u = [post, ApiErr];
