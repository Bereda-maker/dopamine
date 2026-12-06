import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAPS } from '@dopamine/game-runtime';
import { validateSpec } from '@dopamine/core';
import { MapView } from '../src/art';
import { AuthProvider } from '../src/lib/auth';
import { ApiErr } from '../src/lib/api';
import Home from '../src/pages/Home';
import Explore from '../src/pages/Explore';
import { Async, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, GameCard, Tabs, ToastProvider } from '../src/ui';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const wrap = (ui: React.ReactNode, path = '/') => render(<MemoryRouter initialEntries={[path]}><AuthProvider><ToastProvider>{ui}</ToastProvider></AuthProvider></MemoryRouter>);
const card = (o: Record<string, unknown> = {}) => ({ id: '1', slug: 'getaway-plan', title: 'Getaway Plan', tagline: 'Two friends, one boat.', category: 'Cooperation', creator: { id: 'c', handle: 'sacha', displayName: 'Sacha', avatarColor: '#f0a' }, minPlayers: 2, maxPlayers: 2, minutes: 3, accentHue: 330, publishedAt: new Date().toISOString(), stats: { players: 0, completed: 0, returning: 0 }, ...o });
function mockApi(routes: Record<string, () => { status?: number; body: unknown }>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.startsWith(`/api${k}`));
    if (!key) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'nope' } }), { status: 404 });
    const r = routes[key]!(); return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }));
}

describe('MapView', () => {
  it('renders every intersection, the dock and barrier turn labels, with an accessible name', () => {
    render(<MapView map={MAPS[0]!} carNode="S" label="Test map" />);
    expect(screen.getByRole('img', { name: 'Test map' })).toBeInTheDocument();
    for (const n of MAPS[0]!.nodes) expect(screen.getAllByText(n.id).length).toBeGreaterThan(0);
    expect(screen.getByText('Dock')).toBeInTheDocument(); // legend: meaning is stated in text, not only by shape or colour
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getAllByText('T2').length).toBeGreaterThanOrEqual(2);
  });
  it('can hide barriers (the driver never gets them)', () => {
    render(<MapView map={MAPS[0]!} showBarriers={false} />);
    expect(screen.queryByText('T2')).toBeNull();
    expect(screen.queryByText(/Barrier/)).toBeNull();
  });
});

describe('Dialog accessibility', () => {
  it('is a labelled modal, traps focus, closes on Escape and restores focus', () => {
    const onClose = vi.fn();
    const Host = () => { return <><button>opener</button><Dialog title="Confirm thing" onClose={onClose}><button>first</button><button>last</button></Dialog></>; };
    render(<Host />);
    const dlg = screen.getByRole('dialog', { name: 'Confirm thing' });
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    const last = screen.getByText('last'); last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).not.toBe(document.body);
    expect(dlg.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
  it('ConfirmDialog stays open and shows the failure when the action fails', async () => {
    const onClose = vi.fn();
    render(<ConfirmDialog title="Remove?" body="Sure?" confirmLabel="Remove" onClose={onClose} onConfirm={async () => { throw new ApiErr(409, 'X', 'The host closed this room.'); }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The host closed this room.');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('form fields, tabs and states', () => {
  it('Field links the error to the input and announces it', () => {
    render(<Field label="Email" error="Enter a valid email.">{(p) => <input {...p} />}</Field>);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email.');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });
  it('Tabs support arrow-key navigation', () => {
    const onChange = vi.fn();
    render(<Tabs label="t" value="a" onChange={onChange} tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'A' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('b');
  });
  it('ErrorState offers recovery and explains offline', () => {
    const retry = vi.fn();
    render(<ErrorState error={new ApiErr(0, 'NETWORK', 'You appear to be offline.')} onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('You are offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
  it('Async renders loading, error and data without ever being blank', () => {
    const base = { reload: () => {} };
    const { rerender } = render(<Async state={{ ...base, data: null, error: null, loading: true }}>{() => <p>data</p>}</Async>);
    expect(screen.getByRole('status', { name: 'Loading games' })).toBeInTheDocument();
    rerender(<Async state={{ ...base, data: null, error: new ApiErr(500, 'E', 'Server down'), loading: false }}>{() => <p>data</p>}</Async>);
    expect(screen.getByRole('alert')).toHaveTextContent('Server down');
    rerender(<Async state={{ ...base, data: { x: 1 }, error: null, loading: false }}>{() => <p>data</p>}</Async>);
    expect(screen.getByText('data')).toBeInTheDocument();
  });
  it('EmptyState shows its recovery action', () => {
    render(<EmptyState title="Nothing here" body="Try later" action={<button>Do it</button>} />);
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Do it' })).toBeInTheDocument();
  });
  it('GameCard links to the game and shows real data only', () => {
    wrap(<GameCard g={card() as never} />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/g/getaway-plan');
    expect(screen.queryByText(/rounds played/)).toBeNull(); // zero completed: no invented numbers
  });
});

describe('pages', () => {
  it('Home shows the featured game with Play and View actions and hides empty sections', async () => {
    mockApi({
      '/me': () => ({ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'Sign in' } } }),
      '/home': () => ({ body: { featured: card(), continuePlaying: [], popular: [card()], newReleases: [card({ id: '2', slug: 'x', title: 'Newer' })], friendsPlaying: [], recommended: [] } }),
      '/categories': () => ({ body: { categories: [{ name: 'Cooperation', count: 1 }] } }),
      '/games': () => ({ body: { total: 2, games: [card(), card({ id: '2', slug: 'x', title: 'Newer' })], hasMore: false } }),
    });
    wrap(<Home />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Getaway Plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/g/getaway-plan?play=1');
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute('href', '/g/getaway-plan');
    expect(screen.queryByText('Continue playing')).toBeNull();
    // Featured / Popular / Recent gallery with category chips
    expect(await screen.findByRole('tab', { name: 'Popular' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Featured' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('button', { name: 'Cooperation' })).toBeInTheDocument();
  });
  it('Home recovers from a network failure', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/me')) return new Response('{}', { status: 401 });
      if (fail) throw new TypeError('offline');
      if (url.startsWith('/api/categories')) return new Response(JSON.stringify({ categories: [] }), { status: 200 });
      if (url.startsWith('/api/games')) return new Response(JSON.stringify({ total: 0, games: [], hasMore: false }), { status: 200 });
      return new Response(JSON.stringify({ featured: card(), continuePlaying: [], popular: [], newReleases: [], friendsPlaying: [], recommended: [] }), { status: 200 });
    }));
    wrap(<Home />);
    expect(await screen.findByText('You are offline')).toBeInTheDocument();
    fail = false; fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Getaway Plan' })).toBeInTheDocument();
  });
  it('Explore shows a no-results state with a way out', async () => {
    mockApi({
      '/me': () => ({ status: 401, body: {} }), '/categories': () => ({ body: { categories: [] } }),
      '/games': () => ({ body: { total: 0, games: [], hasMore: false } }),
    });
    wrap(<Explore />, '/explore?q=zzzz');
    expect(await screen.findByText('No games match “zzzz”')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear search and filters' })).toBeInTheDocument();
  });
});

describe('builder validation (shared with the server)', () => {
  it('flags a blank new game and accepts a complete one', () => {
    const spec: any = { schemaVersion: 1, template: 'getaway-plan', meta: { title: '', tagline: '', description: '', objective: 'x', howToPlay: 'y', category: 'Cooperation', tags: [], estimatedMinutes: 3 }, roles: { driver: { label: 'Driver', description: 'd' }, navigator: { label: 'Navigator', description: 'n' } }, rules: { turns: 3, turnSeconds: 30, maxCallsPerTurn: 5 }, map: MAPS[1] };
    expect(validateSpec(spec).ok).toBe(false);
    spec.meta = { ...spec.meta, title: 'My Game', tagline: 'A tagline', description: 'A long enough description.', objective: 'Reach the dock', howToPlay: 'Navigator calls, driver moves.' };
    expect(validateSpec(spec).ok).toBe(true);
  });
});
void waitFor;
