import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkPrompt, TEMPLATES } from '@dopamine/core';
import { AuthProvider } from '../src/lib/auth';
import { KineticHeadline, Marquee } from '../src/motion';
import PromptsHome, { PromptCard, SiteFooter, TemplateDialog } from '../src/pages/Prompts';
import Landing from '../src/pages/Landing';
import { AcademyGuide, AcademyHome, AcademyRedirect } from '../src/pages/Academy';
import Contact from '../src/pages/Contact';
import About from '../src/pages/About';
import { AreaShell, PlayerShell } from '../src/Shell';
import { MapPreview } from '../src/art';
import { applyTheme } from '../src/lib/theme';
import { Route, Routes } from 'react-router-dom';
import { PricingPlans } from '../src/pages/Pricing';
import { composePrompt, GUIDE, PromptComposer } from '../src/pages/PromptStudio';
import { ToastProvider } from '../src/ui';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const billing = (mode: 'test' | 'disabled', priceCents: number | null = null) => ({ mode, priceCents });
const wrap = (ui: React.ReactNode) => render(<MemoryRouter><AuthProvider><ToastProvider>{ui}</ToastProvider></AuthProvider></MemoryRouter>);
const studio = (o: Record<string, any> = {}) => ({
  plan: 'FREE', usage: { generationsLeft: 4, generationsLimit: 5, generationsUsed: 1, activeGames: 0, activeGamesLimit: 2 },
  difficulties: [{ id: 'EASY', label: 'Easy', description: '3 turns', allowed: true }, { id: 'STANDARD', label: 'Standard', description: '3 turns', allowed: true }, { id: 'HARD', label: 'Hard', description: '4 turns', allowed: false }, { id: 'EXPERT', label: 'Expert', description: '5 turns', allowed: false }],
  templates: [], ...o,
});
const GOOD = 'A night market full of narrow lanes. One friend drives, the other navigates and calls out which shutters close, so together they escape through the exit before the gate drops.';
function Host({ s = studio(), initial = '', onSpec = vi.fn() }: { s?: any; initial?: string; onSpec?: any }) {
  const [p, setP] = useState(initial);
  return <PromptComposer studio={s} prompt={p} setPrompt={setP} setTemplateId={() => {}} onSpec={onSpec} />;
}
const mockFetch = (fn: (url: string, init?: RequestInit) => { status?: number; body: unknown }) => vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { const r = fn(url, init); return new Response(JSON.stringify(r.body), { status: r.status ?? 200 }); }));

describe('featured games landing section', () => {
  it('shows the three illustrative cards, clear play modes, browse CTA, and placeholder note', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false, templates: [] } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    expect(screen.getByText('FEATURED GAMES')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Your next obsession is one game away.' })).toBeInTheDocument();
    expect(screen.getByText('Explore original experiences made by independent creators.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse all games' })).toHaveAttribute('href', '/explore');
    for (const title of ['Getaway Plan', 'Precision Rush', 'Hidden Signals']) expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    for (const mode of ['CO-OP', 'SOLO', 'MULTIPLAYER']) expect(screen.getByText(mode)).toBeInTheDocument();
    expect(screen.getByText(/Getaway Plan is a client concept/)).toHaveTextContent(/creator labels are placeholders pending verified listings/);
    const cards = document.querySelectorAll('.featured-game-card');
    expect(cards).toHaveLength(3);
    expect([...cards].map((card) => (card as HTMLAnchorElement).getAttribute('href'))).toEqual(['/explore', '/explore', '/explore']);
    expect(document.querySelector('.featured-games-cards')?.textContent).not.toMatch(/players|ratings|popularity|prizes/i);
  });
});

describe('How It Works landing section', () => {
  it('shows the Discover, Play, Share sequence with concise copy and directional connectors', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false, templates: [] } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    expect(screen.getByText('HOW IT WORKS')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Three steps. Endless possibilities.' })).toBeInTheDocument();
    expect(screen.getByText('Jump in and experience a whole new way to play, create and connect.')).toBeInTheDocument();
    for (const [title, description] of [
      ['01. Discover', 'Find original games created by independent developers.'],
      ['02. Play', 'Jump into a game solo or invite your friends.'],
      ['03. Share', 'Share memorable moments and bring friends into your next session.'],
    ] as const) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
      expect(screen.getByText(description)).toBeInTheDocument();
    }
    expect(document.querySelectorAll('.landing-step')).toHaveLength(3);
    expect(document.querySelectorAll('.step-connector')).toHaveLength(2);
    expect(document.querySelector('.landing-coop')).not.toBeInTheDocument();
    expect(document.querySelector('.landing-creators')).not.toBeInTheDocument();
  });
});

describe('Multiplayer + Social landing section', () => {
  it('follows How It Works, shows supported social features, and labels the lobby as a concept', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    const how = document.querySelector('#how-it-works');
    const social = document.querySelector('#play-together');
    const faq = document.querySelector('#faq');
    expect(how).toBeTruthy(); expect(social).toBeTruthy(); expect(faq).toBeTruthy();
    expect(how!.compareDocumentPosition(social!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(social!.compareDocumentPosition(faq!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('PLAY TOGETHER')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Your friends are the best part of the game.' })).toBeInTheDocument();
    for (const feature of [
      'Share a room invite link',
      'Invite friends by username',
      'See who’s connected and ready in the lobby',
      'Chat together in the lobby',
      'Follow your favorite creators',
    ]) expect(screen.getByText(feature)).toBeInTheDocument();
    expect(screen.getByText(/Concept preview only/)).toHaveTextContent(/not a live room/);
    expect(document.querySelector('.social-room-art img')).toHaveAttribute('src', '/images/social-gaming-friends.jpg');
    expect(document.querySelector('.social-quote')).toHaveTextContent('Let’s play together!');
    expect(document.querySelector('.social-start-game')).toHaveTextContent('Start Game');
    expect(document.querySelector('#play-together')?.textContent).not.toMatch(/shareable clips/i);
  });
});

describe('creator ecosystem and rewards trust band', () => {
  it('follows the social section, explains current capabilities, and uses an honest profile fallback', async () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    const social = document.querySelector('#play-together');
    const trust = document.querySelector('#creator-ecosystem');
    const faq = document.querySelector('#faq');
    expect(social).toBeTruthy(); expect(trust).toBeTruthy(); expect(faq).toBeTruthy();
    expect(social!.compareDocumentPosition(trust!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(trust!.compareDocumentPosition(faq!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Made for players. Built by creators.' })).toBeInTheDocument();
    expect(await screen.findByText('PROFILE PREVIEW · CONCEPT')).toBeInTheDocument();
    expect(screen.getByText('CREATOR STUDIO · CURRENT FLOW')).toBeInTheDocument();
    expect(screen.getByText(/Playtest, submit for review, then publish if approved/)).toBeInTheDocument();
    expect(screen.getByText(/Creator-fund statements are simulations; no money moves/)).toBeInTheDocument();
    for (const pillar of ['Original experiences', 'Social by design', 'Creator-powered', 'Clear play']) {
      expect(screen.getByRole('heading', { level: 3, name: pillar })).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 3, name: 'Know what’s at stake.' })).toBeInTheDocument();
    expect(trust).toHaveTextContent('Every round is free. Results are simulated. No real prizes are awarded.');
    expect(screen.getByRole('link', { name: 'Learn more' })).toHaveAttribute('href', '/help#eligibility');
    expect(screen.getAllByRole('link', { name: 'Responsible play' }).map((link) => link.getAttribute('href'))).toEqual(['/help#safety', '/help#safety']);
    expect(trust?.textContent).not.toMatch(/cash[- ]?out|guaranteed win|eligible earnings|real prize experiences/i);
  });

  it('renders creator identity, bio, published game, and working profile/follow link from public catalog data', async () => {
    const game = {
      id: 'game-1', slug: 'catalog-game', title: 'Published Co-op Game', tagline: 'A small teamwork test.', category: 'COOP',
      creator: { id: 'creator-1', handle: 'catalog-maker', displayName: 'Catalog Creator', avatarColor: '#9c8cff' },
      minPlayers: 2, maxPlayers: 2, minutes: 8, accentHue: 278, publishedAt: '2026-12-01T00:00:00.000Z',
      stats: { players: 0, completed: 0, returning: 0 },
    };
    mockFetch((url) => url.startsWith('/api/games?')
      ? { body: { total: 1, games: [game], hasMore: false } }
      : url === '/api/creators/catalog-maker'
        ? { body: { creator: { id: 'creator-1', handle: 'catalog-maker', displayName: 'Catalog Creator', avatarColor: '#9c8cff', bio: 'A short bio from the public creator profile.' }, games: [game], following: false } }
        : { body: {} });
    render(<MemoryRouter><Landing /></MemoryRouter>);
    expect(await screen.findByText('A short bio from the public creator profile.')).toBeInTheDocument();
    expect(screen.getByText('@catalog-maker')).toBeInTheDocument();
    expect(screen.getByText('Catalog Creator')).toBeInTheDocument();
    expect(document.querySelector('.trust-published-game')).toHaveAttribute('href', '/g/catalog-game');
    expect(screen.getByRole('link', { name: 'View profile & follow' })).toHaveAttribute('href', '/c/catalog-maker');
  });
});

describe('landing FAQ', () => {
  it('shows clear, categorized answers in accessible native accordions', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false, templates: [] } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 2, name: 'Curious? We’ve got you.' })).toBeInTheDocument();
    expect(screen.getByText('THE SHORT VERSION')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Visit the Help Center/ })).toHaveAttribute('href', '/help');
    const items = document.querySelectorAll<HTMLDetailsElement>('.faq-item');
    expect(items).toHaveLength(4);
    expect(items[0]!.open).toBe(true);
    expect([...document.querySelectorAll('.faq-category')].map((item) => item.textContent)).toEqual([
      'PLAY', 'WITH FRIENDS', 'CREATOR TOOLS', 'AGE & ACCESS',
    ]);
    expect(items[0]!).toHaveTextContent('Every round is free. Results are simulated, and no real prizes or cash-outs are available.');
    expect(screen.getByRole('link', { name: /Read the eligibility details/ })).toHaveAttribute('href', '/help#eligibility');
    expect(screen.getByText(/Playtest it, submit it for review, and publish if approved/)).toBeInTheDocument();
  });
});

describe('landing final call to action', () => {
  it('pairs the atmospheric game-world art with accessible copy and working actions', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false, templates: [] } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    const section = document.querySelector('.landing-final');
    expect(section).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Ready to play something different?' })).toBeInTheDocument();
    expect(section?.querySelector('.final-world-image')).toHaveAttribute('src', '/images/final-cta-world.webp');
    expect(section?.querySelector('.final-world-image')).toHaveAttribute('alt', '');
    expect(section?.querySelector('.final-actions a[href="/explore"]')).toBeInTheDocument();
    expect(section?.querySelector('.final-actions a[href="/auth?mode=up"]')).toBeInTheDocument();
    expect(section).toHaveTextContent('Free to play');
    expect(section).toHaveTextContent('Better together');
    expect(section).toHaveTextContent('Creator-made games');
  });
});

describe('shared site footer', () => {
  it('organizes real destinations and highlights discovery, creator access, and transparent play', () => {
    render(<MemoryRouter><SiteFooter /></MemoryRouter>);
    expect(screen.getByRole('contentinfo')).toHaveClass('site-footer');
    for (const group of ['Explore', 'Create', 'Help and support', 'Policies']) {
      expect(screen.getByRole('navigation', { name: group })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: /Browse games/ })).toHaveAttribute('href', '/explore');
    expect(screen.getByRole('link', { name: /Become a creator/ })).toHaveAttribute('href', '/creator/apply');
    expect(screen.getByRole('link', { name: /Responsible play/ })).toHaveAttribute('href', '/help#safety');
    expect(screen.getByText(/Every round is free\. Results are simulated\. No prizes or cash-outs\./)).toBeInTheDocument();
  });

  it('offers working social-share destinations and a reduced-motion-aware Back to top control', () => {
    render(<MemoryRouter><SiteFooter /></MemoryRouter>);
    const shares = screen.getByRole('navigation', { name: 'Share Dopamine' });
    const facebook = shares.querySelector<HTMLAnchorElement>('a[aria-label="Share Dopamine on Facebook"]');
    const x = shares.querySelector<HTMLAnchorElement>('a[aria-label="Share Dopamine on X"]');
    const whatsapp = shares.querySelector<HTMLAnchorElement>('a[aria-label="Share Dopamine on WhatsApp"]');
    expect(facebook?.href).toContain('facebook.com/sharer/sharer.php');
    expect(x?.href).toContain('twitter.com/intent/tweet');
    expect(whatsapp?.href).toContain('wa.me/?text=');
    for (const link of [facebook, x, whatsapp]) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noreferrer');
    }

    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {}, media: query }));
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Back to top' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });
});

describe('prompt composer', () => {
  it('every guided combination produces a prompt that passes validation', () => {
    for (const setting of GUIDE.SETTINGS) for (const tone of GUIDE.TONES) for (const obstacle of GUIDE.OBSTACLES) for (const goal of GUIDE.GOALS) {
      const r = checkPrompt(composePrompt({ setting, tone, obstacle, goal })); if (!r.ok || r.score < 85) throw new Error(`${setting} / ${tone} / ${obstacle} / ${goal}: ${JSON.stringify(r.issues)} ${r.score}`);
    }
  });
  it('blocks generation for an invalid prompt and explains why, then enables it for a good one', () => {
    wrap(<Host initial="Two friends win real money cash prizes by reaching the dock" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Prizes and money are set by the platform/);
    expect(screen.getByRole('button', { name: /Generate my game/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Describe your game'), { target: { value: GOOD } });
    expect(screen.getByRole('button', { name: /Generate my game/ })).toBeEnabled();
    expect(screen.getByRole('meter', { name: 'Brief quality' })).toHaveAttribute('aria-valuenow', '100');
  });
  it('shows what is missing using text, not just colour', () => {
    wrap(<Host initial="Something fun with cars and stuff for people." />);
    expect(screen.getByText(/Place:/).textContent).toMatch(/not mentioned yet/);
    expect(screen.getByRole('meter', { name: 'Brief quality' })).toHaveAttribute('aria-valuenow', '40');
  });
  it('helps write a prompt from choices', () => {
    wrap(<Host />);
    fireEvent.click(screen.getByRole('button', { name: /Help me write it/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Write my prompt from these' }));
    expect((screen.getByLabelText('Describe your game') as HTMLTextAreaElement).value).toMatch(/Two friends cooperate/);
    expect(screen.getByRole('button', { name: /Generate my game/ })).toBeEnabled();
  });
  it('locked difficulties explain Premium instead of silently failing', () => {
    wrap(<Host initial={GOOD} />);
    fireEvent.click(screen.getByRole('radio', { name: /Hard/ }));
    expect(screen.getByRole('dialog', { name: 'This is part of Premium' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/creator/plans');
    expect(screen.getByRole('radio', { name: /Standard/ })).toHaveAttribute('aria-checked', 'true');
  });
  it('replaces the generate button with an upgrade path when the quota is used up', () => {
    wrap(<Host initial={GOOD} s={studio({ usage: { generationsLeft: 0, generationsLimit: 5, generationsUsed: 5, activeGames: 0, activeGamesLimit: 2 } })} />);
    expect(screen.queryByRole('button', { name: /Generate my game/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'See Premium' })).toBeInTheDocument();
  });
  it('sends the difficulty and hands the validated spec back', async () => {
    const onSpec = vi.fn(); let sent: any;
    mockFetch((url, init) => { sent = JSON.parse(String(init?.body)); return { body: { spec: { meta: { title: 'X' } }, provider: 'offline-template', usage: {} } }; });
    wrap(<Host initial={GOOD} onSpec={onSpec} />);
    fireEvent.click(screen.getByRole('radio', { name: /Easy/ }));
    fireEvent.click(screen.getByRole('button', { name: /Generate my game/ }));
    await waitFor(() => expect(onSpec).toHaveBeenCalled());
    expect(sent).toMatchObject({ prompt: GOOD, difficulty: 'EASY' });
  });
  it('turns a server plan-limit response into an upgrade prompt, and server prompt errors into readable messages', async () => {
    mockFetch(() => ({ status: 402, body: { error: { code: 'PLAN_LIMIT', message: 'Hard difficulty is part of the Premium plan.' } } }));
    wrap(<Host initial={GOOD} />);
    fireEvent.click(screen.getByRole('button', { name: /Generate my game/ }));
    expect(await screen.findByRole('dialog', { name: 'This is part of Premium' })).toHaveTextContent('Hard difficulty is part of the Premium plan.');
  });
  it('shows a generation failure with the reasons and offers another try', async () => {
    mockFetch(() => ({ status: 422, body: { error: { code: 'AI_INVALID', message: 'The generated game did not pass validation. Nothing was used from your quota.', details: ['map is not winnable'] } } }));
    wrap(<Host initial={GOOD} />);
    fireEvent.click(screen.getByRole('button', { name: /Generate my game/ }));
    expect(await screen.findByText(/Nothing was used from your quota/)).toBeInTheDocument();
    expect(screen.getByText('map is not winnable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate my game/ })).toBeEnabled();
  });
});

describe('pricing plans', () => {
  it('tells guests to sign in and creators-to-be to apply', () => {
    const { unmount } = wrap(<PricingPlans billing={billing('disabled')} plan={null} role="guest" />);
    expect(screen.getAllByRole('link', { name: 'Sign in to start' }).length).toBe(2); unmount();
    wrap(<PricingPlans billing={billing('disabled')} plan={null} role="player" />);
    expect(screen.getByRole('link', { name: 'Apply as a creator' })).toBeInTheDocument();
  });
  it('never offers a purchase when billing is not connected, and does not invent a price', () => {
    mockFetch(() => ({ body: { subscription: null } }));
    wrap(<PricingPlans billing={billing('disabled')} plan="FREE" role="creator" />);
    expect(screen.getByRole('button', { name: 'Premium opens soon' })).toBeDisabled();
    expect(screen.getByText('Price to be announced')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[€$]\s?\d+\s*per month/);
  });
  it('labels test mode clearly and says no payment is taken', () => {
    mockFetch(() => ({ body: { subscription: null } }));
    wrap(<PricingPlans billing={billing('test', 900)} plan="FREE" role="creator" />);
    expect(screen.getByRole('button', { name: /Switch to Premium \(test mode\)/ })).toBeEnabled();
    expect(screen.getByText(/does not take any payment/)).toBeInTheDocument();
    expect(screen.getByText(/9[.,]00/)).toBeInTheDocument();
  });
  it('states that plans never affect ranking, review order or the fund', () => {
    wrap(<PricingPlans billing={billing('disabled')} plan={null} role="guest" />);
    expect(screen.getByText(/never change how games are ranked/)).toBeInTheDocument();
  });
});

describe('landing page and motion', () => {
  it('KineticHeadline exposes one readable heading to screen readers', () => {
    render(<KineticHeadline lines={['Make a game.', 'Send a link.']} />);
    expect(screen.getByRole('heading', { name: 'Make a game. Send a link.' })).toBeInTheDocument();
  });
  it('Marquee hides its duplicate copy from assistive tech and pauses nothing important', () => {
    wrap(<Marquee label="Games"><a href="/x">One</a></Marquee>);
    expect(screen.getAllByText('One').length).toBe(2);
    expect(document.querySelector('[aria-hidden="true"] a')).toBeTruthy();
  });
  it('Marquee becomes a plain scrollable row when the player asked for less motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {}, media: q }));
    wrap(<Marquee label="Games"><a href="/x">One</a></Marquee>);
    expect(screen.getAllByText('One').length).toBe(1);
    expect(screen.getByRole('region', { name: 'Games' })).toHaveClass('static');
  });
});

const tplData = (over: (t: any) => any = (x) => x) => TEMPLATES.map((x, i) => over({ ...x, uses: 0, locked: x.tier === 'PREMIUM', prompt: x.tier === 'PREMIUM' ? null : x.prompt }));
const countLine = () => document.querySelector('.filters p[role="status"]') as HTMLElement;
const mockLibrary = (templates = tplData(), me = false) => mockFetch((url) => url.startsWith('/api/me') ? (me ? { body: { me: {} } } : { status: 401, body: {} }) : url.startsWith('/api/prompt-templates') ? { body: { templates, billing: billing('disabled'), plans: {} } } : { body: {} });

describe('prompt library page', () => {
  it('shows the hero, a real prompt count, the three tabs and category chips', async () => {
    mockLibrary(); wrap(<PromptsHome />);
    expect(screen.getByRole('heading', { level: 1, name: 'Make your next game in minutes' })).toBeInTheDocument();
    expect(await screen.findByText(`${TEMPLATES.length} ready-to-use game prompts`)).toBeInTheDocument();
    for (const n of ['Featured', 'Popular', 'Recent']) expect(screen.getByRole('tab', { name: n })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mystery' })).toBeInTheDocument();
    expect(document.querySelector('a.cta-lg')).toHaveAttribute('href', '#pricing');
    expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/explore');
  });
  it('pages through the library and says how many are left', async () => {
    mockLibrary(); wrap(<PromptsHome />);
    expect(await screen.findByRole('button', { name: new RegExp(`Show more \\(${TEMPLATES.length - 18} left\\)`) })).toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBe(18);
    fireEvent.click(screen.getByRole('button', { name: /Show more/ }));
    expect(screen.getAllByRole('article').length).toBe(36);
  });
  it('filters by Free, Premium, category and search, and recovers from no results', async () => {
    mockLibrary(); wrap(<PromptsHome />);
    await screen.findByRole('button', { name: 'Premium' });
    fireEvent.click(screen.getByRole('button', { name: 'Premium' }));
    expect(countLine()).toHaveTextContent(`${TEMPLATES.filter((t) => t.tier === 'PREMIUM').length} prompts`);
    fireEvent.click(screen.getByRole('button', { name: 'Free' }));
    expect(countLine()).toHaveTextContent(`${TEMPLATES.filter((t) => t.tier === 'FREE').length} prompts`);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByLabelText('Search prompts'), { target: { value: 'airport' } });
    expect(screen.getAllByRole('article').length).toBe(1);
    fireEvent.change(screen.getByLabelText('Search prompts'), { target: { value: 'zzzzqqq' } });
    expect(screen.getByText('No prompts match')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByRole('article').length).toBe(18);
  });
  it('Popular uses real usage counts and is honest when there are none', async () => {
    mockLibrary(tplData((t) => (t.id === 'carnival-dash' ? { ...t, uses: 7 } : t))); wrap(<PromptsHome />);
    await screen.findByRole('tab', { name: 'Popular' });
    fireEvent.click(screen.getByRole('tab', { name: 'Popular' }));
    expect(screen.getAllByRole('article')[0]).toHaveTextContent('Carnival Dash');
    expect(screen.getByText('7 games generated from this')).toBeInTheDocument();
  });
  it('Popular says so when nothing has been generated yet', async () => {
    mockLibrary(); wrap(<PromptsHome />);
    await screen.findByRole('tab', { name: 'Popular' }); fireEvent.click(screen.getByRole('tab', { name: 'Popular' }));
    expect(countLine()).toHaveTextContent(/no games generated yet/);
  });
  it('Recent lists the newest additions first', async () => {
    mockLibrary(); wrap(<PromptsHome />);
    await screen.findByRole('tab', { name: 'Recent' }); fireEvent.click(screen.getByRole('tab', { name: 'Recent' }));
    expect(screen.getAllByRole('article')[0]).toHaveTextContent(TEMPLATES.at(-1)!.title);
  });
});

describe('prompt cards', () => {
  const free = () => ({ ...TEMPLATES.find((t) => t.tier === 'FREE')!, uses: 0, locked: false, prompt: TEMPLATES.find((t) => t.tier === 'FREE')!.prompt }) as any;
  const prem = () => ({ ...TEMPLATES.find((t) => t.tier === 'PREMIUM')!, uses: 0, locked: true, prompt: null }) as any;
  it('copies a free prompt to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    wrap(<PromptCard t={free()} onOpen={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Copy prompt/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(free().prompt));
    expect(await screen.findByText('Prompt copied')).toBeInTheDocument();
  });
  it('locked cards offer Go Premium instead of Copy, and never contain the prompt', () => {
    const t = prem(); const real = TEMPLATES.find((x) => x.id === t.id)!;
    wrap(<PromptCard t={t} onOpen={() => {}} />);
    expect(screen.queryByRole('button', { name: /Copy prompt/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Go Premium/ })).toHaveAttribute('href', '/prompts#pricing');
    expect(document.body.textContent).not.toContain(real.prompt);
    expect(screen.getByRole('button', { name: new RegExp(`${t.title} \\(Premium\\)`) })).toBeInTheDocument();
  });
  it('the dialog shows tuning facts, and for locked prompts hides the text and links to pricing', () => {
    const t = prem(); const real = TEMPLATES.find((x) => x.id === t.id)!;
    wrap(<TemplateDialog t={t} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: t.title })).toBeInTheDocument();
    expect(screen.getByText('Seconds per turn')).toBeInTheDocument(); expect(screen.getByText('Map style')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(real.prompt);
    expect(screen.getByRole('link', { name: /Go Premium/ })).toBeInTheDocument();
  });
  it('the dialog for a free prompt shows the full text and lets a guest sign in to use it', () => {
    wrap(<TemplateDialog t={free()} onClose={() => {}} />);
    expect(screen.getByLabelText('Prompt text')).toHaveTextContent(free().prompt.slice(0, 40));
    expect(screen.getByRole('button', { name: 'Use in Prompt Studio' })).toBeInTheDocument();
  });
});

describe('map preview', () => {
  const t = { id: 'harbor-rush', difficulty: 'EASY' as const, layout: 'corridor' as const, density: 1 };
  it('is a still image until it plays, then animates the car along the route', () => {
    const { container, rerender } = render(<MapPreview tpl={t} playing={false} />);
    expect(screen.getByRole('img', { name: /corridor map layout/ })).toBeInTheDocument();
    expect(container.querySelector('animateMotion')).toBeNull();
    rerender(<MapPreview tpl={t} playing />);
    expect(container.querySelector('animateMotion')).not.toBeNull();
  });
  it('is deterministic per template', () => {
    const a = render(<MapPreview tpl={t} playing={false} />).container.innerHTML; const b = render(<MapPreview tpl={t} playing={false} />).container.innerHTML;
    expect(a).toBe(b);
  });
});

describe('header, how it works, contact and theme', () => {
  it('shows the shared requested navigation and sign-up action for visitors', async () => {
    mockFetch((url) => (url.startsWith('/api/me') ? { status: 401, body: {} } : { body: {} }));
    render(<MemoryRouter initialEntries={['/prompts']}><AuthProvider><ToastProvider><Routes><Route element={<PlayerShell />}><Route path="prompts" element={<p>page</p>} /></Route></Routes></ToastProvider></AuthProvider></MemoryRouter>);
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Latest announcement' })).toBeInTheDocument();
    expect(document.querySelector('.logo-mark')).toHaveAttribute('src', '/images/dopamine-mark.png');
    for (const label of ['Home', 'Studio', 'How it works', 'Pricing', 'Help', 'Contact', 'About']) expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Studio' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Academy' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/auth?mode=up');
    expect(screen.queryByRole('navigation', { name: 'Primary' }) && document.querySelector('.bottom-nav')).toBeNull(); // no bottom bar for visitors
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('menuitem', { name: 'How it works' })).toHaveAttribute('href', '/how-it-works');
    expect(screen.getByRole('menuitem', { name: 'About' })).toHaveAttribute('href', '/about');
  });
  it('shows the announcement in creator and admin workspace pages too', () => {
    mockFetch((url) => (url.startsWith('/api/me') ? { status: 401, body: {} } : { body: {} }));
    render(<MemoryRouter initialEntries={['/admin']}><AuthProvider><ToastProvider><Routes><Route element={<AreaShell area="Admin" links={[]} />}><Route path="admin" element={<p>admin page</p>} /></Route></Routes></ToastProvider></AuthProvider></MemoryRouter>);
    expect(screen.getByRole('complementary', { name: 'Latest announcement' })).toBeInTheDocument();
  });
  it('combines player steps and creator guides, and renders guide content', () => {
    const { unmount } = render(<MemoryRouter><AcademyHome /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'How it works' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Easy to start. Better together.' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /min read/ }).length).toBeGreaterThanOrEqual(6); unmount();
    render(<MemoryRouter initialEntries={['/how-it-works/the-quality-meter']}><Routes><Route path="/how-it-works/:slug" element={<AcademyGuide />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'How the quality meter works' })).toBeInTheDocument();
    expect(screen.getByText(/starts at 40/)).toBeInTheDocument();
  });
  it('Academy shows a way out for an unknown guide', () => {
    render(<MemoryRouter initialEntries={['/how-it-works/nope']}><Routes><Route path="/how-it-works/:slug" element={<AcademyGuide />} /></Routes></MemoryRouter>);
    expect(screen.getByText('We could not find that guide')).toBeInTheDocument();
  });
  it('redirects legacy Academy guide links and includes a dedicated Contact page', async () => {
    render(<MemoryRouter initialEntries={['/academy/the-quality-meter']}><Routes><Route path="/academy/:slug" element={<AcademyRedirect />} /><Route path="/how-it-works/:slug" element={<AcademyGuide />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { level: 1, name: 'How the quality meter works' })).toBeInTheDocument();
    render(<MemoryRouter><Contact /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Contact Dopamine' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Safety and support options' })).toHaveAttribute('href', '/help#safety');
    render(<MemoryRouter><About /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: /Games are better when you’re in them together/ })).toBeInTheDocument();
  });
  it('theme: dark by default, light on request, device preference when asked', () => {
    applyTheme('DARK'); expect(document.documentElement.dataset.theme).toBe('dark');
    applyTheme('LIGHT'); expect(document.documentElement.dataset.theme).toBe('light');
    applyTheme('SYSTEM'); expect(document.documentElement.dataset.theme).toBeUndefined(); applyTheme('DARK');
  });
});


describe('landing section transitions', () => {
  it('uses varied decorative wave treatments between major homepage sections', () => {
    mockFetch(() => ({ body: { total: 0, games: [], hasMore: false } }));
    render(<MemoryRouter><Landing /></MemoryRouter>);
    const transitions = [...document.querySelectorAll<HTMLElement>('.section-transition')];
    expect(transitions.map((transition) => transition.className)).toEqual([
      'section-transition section-transition-layered',
      'section-transition section-transition-asymmetric',
      'section-transition section-transition-ribbon',
      'section-transition section-transition-flow',
      'section-transition section-transition-arc',
      'section-transition section-transition-layered',
    ]);
    expect(transitions.every((transition) => transition.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(transitions.every((transition) => transition.querySelectorAll('svg path').length === 3)).toBe(true);
    expect(document.querySelector('.landing-ribbon')?.nextElementSibling).toBe(transitions[0]);
    expect(document.querySelector('#featured-games')?.nextElementSibling).toBe(transitions[1]);
    expect(document.querySelector('#how-it-works')?.nextElementSibling).toBe(transitions[2]);
  });
});
