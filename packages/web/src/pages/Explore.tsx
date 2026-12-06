import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get, useAsync, errMsg, type GameCardData } from '../lib/api';
import { Button, CardSkeletons, Dialog, EmptyState, ErrorState, GameCard, LoadMore, SearchBox, Toggle, usePageTitle } from '../ui';

const SORTS = [['recommended', 'Recommended'], ['popular', 'Popular'], ['newest', 'Newest'], ['mostPlayed', 'Most played'], ['creatorFavorites', 'Creator favorites']] as const;
const LIMIT = 12;

export default function Explore() {
  usePageTitle('Explore');
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') ?? ''; const category = sp.get('category') ?? ''; const sort = sp.get('sort') ?? 'recommended';
  const players = sp.get('players') ?? ''; const duration = sp.get('duration') ?? ''; const multiplayer = sp.get('multiplayer') === 'true'; const fresh = sp.get('newlyReleased') === 'true';
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const [open, setOpen] = useState(false);
  const cats = useAsync(() => get('/categories'), []);
  const qs = (offset: number) => { const p = new URLSearchParams({ sort, limit: String(LIMIT), offset: String(offset) }); if (q) p.set('q', q); if (category) p.set('category', category); if (players) p.set('players', players); if (duration) p.set('duration', duration); if (multiplayer) p.set('multiplayer', 'true'); if (fresh) p.set('newlyReleased', 'true'); return p.toString(); };
  const first = useAsync(() => get(`/games?${qs(0)}`), [q, category, sort, players, duration, multiplayer, fresh]);
  const [extra, setExtra] = useState<GameCardData[]>([]); const [more, setMore] = useState(false); const [moreErr, setMoreErr] = useState('');
  useEffect(() => { setExtra([]); setMoreErr(''); }, [q, category, sort, players, duration, multiplayer, fresh]);
  const games: GameCardData[] = [...(first.data?.games ?? []), ...extra];
  const hasMore = first.data ? first.data.total > games.length : false;
  const activeFilters = [players, duration, multiplayer, fresh].filter(Boolean).length;
  const clear = () => setSp(new URLSearchParams(), { replace: true });
  const filters = (
    <div className="stack">
      <div className="field"><label htmlFor="f-players">Players</label><select id="f-players" className="select" value={players} onChange={(e) => set('players', e.target.value)}><option value="">Any</option><option value="2">2 players</option></select></div>
      <div className="field"><label htmlFor="f-dur">Round length</label><select id="f-dur" className="select" value={duration} onChange={(e) => set('duration', e.target.value)}><option value="">Any</option><option value="3">Up to 3 minutes</option><option value="5">Up to 5 minutes</option><option value="10">Up to 10 minutes</option></select></div>
      <Toggle label="Multiplayer only" checked={multiplayer} onChange={(v) => set('multiplayer', v ? 'true' : null)} />
      <Toggle label="Newly released" hint="Published in the last 14 days" checked={fresh} onChange={(v) => set('newlyReleased', v ? 'true' : null)} />
    </div>
  );
  return (
    <div className="stack-lg">
      <div className="stack"><h1>Explore</h1>
        <div className="row nowrap" style={{ alignItems: 'stretch' }}><div style={{ flex: 1 }}><SearchBox initial={q} autoFocus={sp.get('focus') === '1'} /></div>
          <Button onClick={() => setOpen(true)} aria-label="Filters">Filters{activeFilters > 0 && <span className="badge brand">{activeFilters}</span>}</Button></div>
        <div className="row" role="group" aria-label="Categories">
          <button className="chip" aria-pressed={!category} onClick={() => set('category', null)}>All</button>
          {cats.data?.categories.map((c: any) => <button key={c.name} className="chip" aria-pressed={category === c.name} onClick={() => set('category', c.name)}>{c.name} <span className="muted num">{c.count}</span></button>)}
        </div>
        <div className="row between"><p className="small muted" role="status">{first.data ? `${first.data.total} ${first.data.total === 1 ? 'game' : 'games'}${q ? ` for “${q}”` : ''}` : ' '}</p>
          <div className="row"><label htmlFor="sort" className="small muted">Sort by</label><select id="sort" className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => set('sort', e.target.value === 'recommended' ? null : e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div></div>
      </div>
      {first.loading && !first.data ? <CardSkeletons n={8} /> : first.error && !first.data ? <ErrorState error={first.error} onRetry={first.reload} /> : games.length === 0 ? (
        <EmptyState title={q ? `No games match “${q}”` : 'No games match these filters'} body="Try a different word, or clear your filters to see everything." action={<Button onClick={clear}>Clear search and filters</Button>} />
      ) : (
        <>
          <div className="grid-cards">{games.map((g) => <GameCard key={g.id} g={g} />)}</div>
          {moreErr && <p className="field-msg err" role="alert">{moreErr}</p>}
          <LoadMore hasMore={hasMore} loading={more} onClick={async () => { setMore(true); setMoreErr(''); try { const r = await get(`/games?${qs(games.length)}`); setExtra((x) => [...x, ...r.games]); } catch (e) { setMoreErr(errMsg(e)); } finally { setMore(false); } }} />
        </>
      )}
      {open && <Dialog title="Filters" drawer onClose={() => setOpen(false)}>{filters}<div className="row between"><Button variant="ghost" onClick={clear}>Reset</Button><Button variant="primary" onClick={() => setOpen(false)}>Show results</Button></div></Dialog>}
    </div>
  );
}
