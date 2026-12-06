import { hashSeed, mulberry32, type GetawayMap } from '@dopamine/game-runtime';
import { DIFFICULTY, generateMap, winningRoute, type Difficulty, type MapLayout } from '@dopamine/core';

/** Procedural cover art: a tiny stylised road map derived from the game's slug and accent hue. */
export function Cover({ slug, hue, className = 'cover', title }: { slug: string; hue: number; className?: string; title?: string }) {
  const r = mulberry32(hashSeed(slug));
  const pts: [number, number][] = [[30, 160]];
  let x = 30, y = 160;
  for (let i = 0; i < 4; i++) { if (i % 2 === 0) y = 30 + Math.floor(r() * 90); else x += 50 + Math.floor(r() * 60); pts.push([x, y]); }
  pts.push([Math.min(x + 40, 290), pts[pts.length - 1]![1]]);
  const roads: string[] = [];
  for (let i = 0; i < 5; i++) { const ry = 20 + Math.floor(r() * 150); const rx = 20 + Math.floor(r() * 280); roads.push(`M0 ${ry}H320`, `M${rx} 0V200`); }
  const last = pts[pts.length - 1]!;
  return (
    <svg className={className} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label={title ? `${title} cover art` : undefined} aria-hidden={title ? undefined : true}>
      <rect width="320" height="200" fill={`hsl(${hue} 42% 15%)`} />
      <circle cx={260 - r() * 60} cy={40 + r() * 20} r={80 + r() * 30} fill={`hsl(${hue} 85% 60%)`} opacity=".22" />
      <circle cx={40 + r() * 50} cy={170} r={50} fill={`hsl(${(hue + 70) % 360} 85% 62%)`} opacity=".22" />
      <path d={roads.join('')} stroke={`hsl(${hue} 30% 38%)`} strokeWidth="6" fill="none" opacity=".55" />
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={`hsl(${hue} 95% 70%)`} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="1 11" />
      <circle cx={pts[0]![0]} cy={pts[0]![1]} r="9" fill={`hsl(${(hue + 70) % 360} 90% 70%)`} />
      <rect x={last[0] - 9} y={last[1] - 9} width="18" height="18" rx="4" fill="#fff" />
    </svg>
  );
}

const CELL = 60;
export interface MapViewProps {
  map: GetawayMap; carNode?: string; route?: string[]; showBarriers?: boolean; fixedBounds?: { w: number; h: number };
  selectedNode?: string | null; onNode?: (id: string) => void; onEdge?: (a: string, b: string) => void; onCell?: (x: number, y: number) => void; label?: string; carStep?: number; legend?: boolean;
}
export function MapLegend({ barriers = true }: { barriers?: boolean }) {
  return (
    <div className="legend" aria-label="Map key">
      <span><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><circle cx="11" cy="11" r="9" fill="none" stroke="var(--secondary)" strokeWidth="2" /><circle cx="11" cy="11" r="5.5" fill="var(--secondary)" /></svg>Start</span>
      <span><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><rect x="2" y="2" width="16" height="16" rx="4" fill="var(--success)" /></svg>Dock</span>
      <span><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="6" fill="var(--secondary)" stroke="#fff" strokeWidth="2" /></svg>Car</span>
      {barriers && <span><svg width="22" height="20" viewBox="0 0 22 20" aria-hidden><rect x="1" y="3" width="20" height="14" rx="7" fill="var(--error)" /><text x="11" y="13.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">T2</text></svg>Barrier, T2 means it closes on turn 2</span>}
    </div>
  );
}
/** Renders a Getaway map. Used by navigators, previews, results, the builder and admin review. Start and dock use different shapes, so meaning never relies on colour alone. */
export function MapView({ map, carNode, route, showBarriers = true, fixedBounds, selectedNode, onNode, onEdge, onCell, label, legend = true }: MapViewProps) {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const xs = map.nodes.map((n) => n.x), ys = map.nodes.map((n) => n.y);
  const ox = fixedBounds ? 0 : Math.min(...xs), oy = fixedBounds ? 0 : Math.min(...ys);
  const maxX = fixedBounds ? fixedBounds.w : Math.max(...xs), maxY = fixedBounds ? fixedBounds.h : Math.max(...ys);
  const W = Math.max(3, maxX - ox + 1) * CELL, H = Math.max(3, maxY - oy + 1) * CELL;
  const P = (x: number, y: number) => ({ x: CELL / 2 + (x - ox) * CELL, y: CELL / 2 + (y - oy) * CELL });
  const car = carNode ? byId.get(carNode) : undefined;
  const routeEdges = new Set<string>();
  route?.forEach((id, i) => { const nxt = route[i + 1]; if (nxt) routeEdges.add([id, nxt].sort().join('|')); });
  return (
    <>
    <svg className="map-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? `Map with ${map.nodes.length} intersections`}>
      {onCell && Array.from({ length: (maxX + 1) * (maxY + 1) }, (_, i) => {
        const gx = i % (maxX + 1), gy = Math.floor(i / (maxX + 1)); const p = P(gx, gy);
        return <g key={i}><circle cx={p.x} cy={p.y} r="2.5" fill="var(--border)" /><rect x={p.x - CELL / 2} y={p.y - CELL / 2} width={CELL} height={CELL} fill="transparent" onClick={() => onCell(gx, gy)} style={{ cursor: 'pointer' }} /></g>;
      })}
      {map.edges.map((e) => {
        const a = byId.get(e.a), b = byId.get(e.b); if (!a || !b) return null;
        const pa = P(a.x, a.y), pb = P(b.x, b.y); const bar = map.barriers.find((x) => (x.a === e.a && x.b === e.b) || (x.a === e.b && x.b === e.a));
        const inRoute = routeEdges.has([e.a, e.b].sort().join('|')); const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        return (
          <g key={`${e.a}-${e.b}`}>
            <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={inRoute ? 'var(--primary)' : 'var(--muted)'} strokeWidth={inRoute ? 11 : 9} strokeLinecap="round" opacity={inRoute ? 1 : 0.55} />
            {showBarriers && bar && (
              <g>
                <rect x={mx - 17} y={my - 10} width="34" height="20" rx="10" fill="var(--error)" stroke="var(--surface)" strokeWidth="2" />
                <text x={mx} y={my + 4.5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">T{bar.closesAtTurn}</text>
                <title>{`Barrier closes on turn ${bar.closesAtTurn}`}</title>
              </g>
            )}
            {onEdge && <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke="transparent" strokeWidth="26" style={{ cursor: 'pointer' }} onClick={() => onEdge(e.a, e.b)}><title>{`Road ${e.a} to ${e.b}`}</title></line>}
          </g>
        );
      })}
      {map.nodes.map((n) => {
        const p = P(n.x, n.y); const isStart = n.id === map.start, isDock = n.id === map.dock; const sel = selectedNode === n.id;
        return (
          <g key={n.id} onClick={onNode ? () => onNode(n.id) : undefined} style={onNode ? { cursor: 'pointer' } : undefined}>
            {isDock ? <rect x={p.x - 17} y={p.y - 17} width="34" height="34" rx="9" fill="var(--success)" stroke={sel ? 'var(--primary)' : 'var(--text)'} strokeWidth={sel ? 5 : 3} />
              : <><circle cx={p.x} cy={p.y} r="15" fill={isStart ? 'var(--secondary)' : 'var(--card)'} stroke={sel ? 'var(--primary)' : isStart ? 'var(--text)' : 'var(--text-2)'} strokeWidth={sel ? 5 : 3} />
                {isStart && <circle cx={p.x} cy={p.y} r="21" fill="none" stroke="var(--secondary)" strokeWidth="2.5" />}</>}
            <text x={p.x} y={p.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill={isDock ? 'var(--bg)' : isStart ? 'var(--on-secondary)' : 'var(--text)'}>{n.id}</text>
            <title>{`${n.id}${isStart ? ' (start)' : isDock ? ' (dock)' : ''}`}</title>
          </g>
        );
      })}
      {car && <g><circle cx={P(car.x, car.y).x} cy={P(car.x, car.y).y} r="9" fill="var(--secondary)" stroke="#fff" strokeWidth="3" /><title>Car</title></g>}
    </svg>
    {legend && <MapLegend barriers={showBarriers} />}
    </>
  );
}

export const hueOf = (s: string) => hashSeed(s) % 360;

export interface PreviewSpec { id: string; difficulty: Difficulty; layout: MapLayout; density: number }
const previewCache = new Map<string, { map: GetawayMap; route: string[] }>();
export function previewFor(t: PreviewSpec) {
  const hit = previewCache.get(t.id); if (hit) return hit;
  const d = DIFFICULTY[t.difficulty];
  const map = generateMap(`preview:${t.id}`, d.turns, d.nodes, { layout: t.layout, extraBarriers: t.density });
  const v = { map, route: winningRoute(map, d.turns) }; previewCache.set(t.id, v); return v;
}
/**
 * The card "video": a miniature of the kind of map this template builds, with the winning route and a car.
 * It plays on hover or focus. The real game gets its own random map when generated, so this is an example layout.
 */
export function MapPreview({ tpl, playing }: { tpl: PreviewSpec; playing: boolean }) {
  const { map, route } = previewFor(tpl); const hue = hashSeed(tpl.id) % 360;
  // Fit the whole map inside a fixed 16:10 frame, so tall and wide layouts are never cropped.
  const W = 640, H = 400, pad = 64;
  const xs = map.nodes.map((n) => n.x), ys = map.nodes.map((n) => n.y);
  const cw = Math.max(...xs) - Math.min(...xs), ch = Math.max(...ys) - Math.min(...ys);
  const u = Math.min((W - 2 * pad) / Math.max(cw, 1), (H - 2 * pad) / Math.max(ch, 1), 96);
  const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
  const P = (id: string) => { const n = map.nodes.find((x) => x.id === id)!; return { x: W / 2 + (n.x - mx) * u, y: H / 2 + (n.y - my) * u }; };
  const path = route.map((id, i) => `${i ? 'L' : 'M'}${P(id).x} ${P(id).y}`).join(' ');
  const start = P(map.start), dock = P(map.dock); const accent = `hsl(${(hue + 70) % 360} 90% 72%)`;
  return (
    <svg className="pv" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Example ${tpl.layout} map layout`}>
      <rect width={W} height={H} fill={`hsl(${hue} 38% 12%)`} />
      <circle cx={W * 0.84} cy={H * 0.12} r={H * 0.62} fill={`hsl(${hue} 80% 58%)`} opacity=".14" />
      <g strokeLinecap="round">
        {map.edges.map((e) => { const a = P(e.a), b = P(e.b); return <line key={e.a + e.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={`hsl(${hue} 22% 34%)`} strokeWidth="14" />; })}
        {map.barriers.map((b) => { const a = P(b.a), c = P(b.b); const x = (a.x + c.x) / 2, y = (a.y + c.y) / 2; return <rect key={b.a + b.b} x={x - 8} y={y - 8} width="16" height="16" rx="4" fill="#ff7a7a" transform={`rotate(45 ${x} ${y})`} />; })}
        <path d={path} fill="none" stroke={`hsl(${hue} 95% 70%)`} strokeWidth="7" strokeDasharray="1 16" opacity={playing ? 1 : 0.8}>{playing && <animate attributeName="stroke-dashoffset" from="0" to="-204" dur="2.4s" repeatCount="indefinite" />}</path>
      </g>
      {map.nodes.map((n) => <circle key={n.id} cx={P(n.id).x} cy={P(n.id).y} r="9" fill={`hsl(${hue} 30% 20%)`} stroke={`hsl(${hue} 40% 72%)`} strokeWidth="3" />)}
      <circle cx={start.x} cy={start.y} r="17" fill="none" stroke={accent} strokeWidth="4" />
      <rect x={dock.x - 15} y={dock.y - 15} width="30" height="30" rx="8" fill="#fff" />
      {playing ? <circle r="12" fill={accent} stroke="#fff" strokeWidth="3.5"><animateMotion dur="3.6s" repeatCount="indefinite" path={path} /></circle>
        : <circle cx={start.x} cy={start.y} r="9" fill={accent} stroke="#fff" strokeWidth="3" />}
    </svg>
  );
}

