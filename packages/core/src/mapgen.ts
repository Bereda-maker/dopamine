import { countWinningPlans, hashSeed, isBlocked, mulberry32, roadsFrom, validateMap, type GetawayMap } from '@dopamine/game-runtime';

const COLS = 11, ROWS = 9;
export type MapLayout = 'grid' | 'corridor' | 'tower' | 'sprawl';
export interface MapOptions { layout?: MapLayout; /** Extra decoy barriers on roads that are not on the winning route. Never changes the solution. */ extraBarriers?: number }
const LETTERS = 'ABCDEFGHIJKLMNOPQRTUVWXYZ';

function shortestPaths(map: GetawayMap, from: string, turns: number): { dist: Map<string, number>; paths: (to: string) => string[][] } {
  const dist = new Map<string, number>([[from, 0]]); const q = [from];
  while (q.length) { const n = q.shift()!; for (const nx of roadsFrom(map, n).values()) if (!dist.has(nx)) { dist.set(nx, dist.get(n)! + 1); q.push(nx); } }
  const paths = (to: string) => {
    const out: string[][] = [];
    const walk = (n: string, acc: string[]) => {
      if (out.length >= 20) return;
      if (n === to) { out.push(acc); return; }
      for (const nx of roadsFrom(map, n).values()) if ((dist.get(nx) ?? 99) === (dist.get(n) ?? 0) + 1 && dist.get(nx)! <= turns) walk(nx, [...acc, nx]);
    };
    walk(from, [from]); return out;
  };
  return { dist, paths };
}
function winningNodePaths(map: GetawayMap, turns: number): string[][] {
  const out: string[][] = [];
  const walk = (n: string, turn: number, acc: string[]) => {
    if (n === map.dock) { out.push(acc); return; }
    if (turn > turns) return;
    for (const nx of roadsFrom(map, n).values()) { if (!isBlocked(map, n, nx, turn)) walk(nx, turn + 1, [...acc, nx]); }
  };
  walk(map.start, 1, [map.start]); return out;
}

/**
 * Builds a random map that is provably winnable and has exactly one winning route.
 * The dock is exactly `turns` moves from the start, so no winning plan can waste a move.
 * Barriers are added only to roads that are not on the intended route, closing off every alternative.
 */
export function generateMap(seed: string, turns: number, nodeCount: number, opts: MapOptions = {}): GetawayMap {
  for (let attempt = 0; attempt < 900; attempt++) {
    // Try the requested style first; fall back to a plain grid if the style cannot make this size.
    const layout: MapLayout = attempt < 450 ? (opts.layout ?? 'grid') : 'grid';
    const r = mulberry32(hashSeed(`${seed}:${attempt}`));
    // Nodes sit on a few shared rows and columns, like a street grid, so roads can actually connect them.
    const pick = (max: number, n: number) => { const all = Array.from({ length: max }, (_, i) => i); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j]!, all[i]!]; } return all.slice(0, n).sort((a, b) => a - b); };
    const side = Math.ceil(Math.sqrt(nodeCount));
    const [nx, ny] = layout === 'corridor' ? [Math.ceil(nodeCount / 2) + 1, 2] : layout === 'tower' ? [2, Math.ceil(nodeCount / 2) + 1] : layout === 'sprawl' ? [side + 2, side + 1] : [side + Math.floor(r() * 2), side + Math.floor(r() * 2)];
    const xs = pick(COLS, Math.min(COLS, nx));
    const ys = pick(ROWS, Math.min(ROWS, ny));
    const cand = xs.flatMap((x) => ys.map((y) => ({ x, y })));
    if (cand.length < nodeCount) continue;
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j]!, cand[i]!]; }
    const pts = cand.slice(0, nodeCount);
    const nodes = pts.map((p, i) => ({ id: LETTERS[i] ?? `N${i}`, ...p }));
    const edges: { a: string; b: string }[] = [];
    const link = (group: typeof nodes) => { for (let i = 0; i + 1 < group.length; i++) if (r() > 0.12) edges.push({ a: group[i]!.id, b: group[i + 1]!.id }); };
    for (let y = 0; y < ROWS; y++) link(nodes.filter((n) => n.y === y).sort((a, b) => a.x - b.x));
    for (let x = 0; x < COLS; x++) link(nodes.filter((n) => n.x === x).sort((a, b) => a.y - b.y));
    if (edges.length < nodeCount) continue;
    const base: GetawayMap = { id: `gen-${hashSeed(seed + attempt).toString(36)}`, name: 'Generated map', nodes, edges, barriers: [], start: nodes[0]!.id, dock: nodes[0]!.id };
    const starts = [...nodes].sort(() => r() - 0.5);
    let chosen: { s: string; d: string; path: string[] } | null = null;
    for (const s of starts) {
      const sp = shortestPaths(base, s.id, turns);
      const cands = nodes.filter((n) => sp.dist.get(n.id) === turns);
      if (cands.length) { const d = cands[Math.floor(r() * cands.length)]!; const ps = sp.paths(d.id); if (ps.length) { chosen = { s: s.id, d: d.id, path: ps[Math.floor(r() * ps.length)]! }; break; } }
    }
    if (!chosen) continue;
    const map: GetawayMap = { ...base, start: chosen.s, dock: chosen.d };
    const targetEdges = new Set(chosen.path.slice(1).map((n, i) => [chosen!.path[i], n].sort().join('|')));
    const targetKey = chosen.path.join('>');
    let solved = false;
    for (let i = 0; i < 60; i++) {
      const plans = winningNodePaths(map, turns);
      if (plans.length === 1) { solved = true; break; }
      const other = plans.find((p) => p.join('>') !== targetKey); if (!other) break;
      const free = other.slice(1).map((n, k) => ({ a: other[k]!, b: n, k })).filter((e) => !targetEdges.has([e.a, e.b].sort().join('|')) && !map.barriers.some((b) => (b.a === e.a && b.b === e.b) || (b.a === e.b && b.b === e.a)));
      if (!free.length) break;
      const e = free[Math.floor(r() * free.length)]!;
      map.barriers.push({ a: e.a, b: e.b, closesAtTurn: 1 + Math.floor(r() * (e.k + 1)) });
    }
    if (!solved || validateMap(map).length || countWinningPlans(map, turns).length !== 1) continue;
    if (attempt < 150 && map.barriers.length === 0) continue; // prefer maps where barriers matter
    // Decoy barriers: only on roads off the winning route, so the single solution is untouched.
    const spare = map.edges.filter((e) => !targetEdges.has([e.a, e.b].sort().join('|')) && !map.barriers.some((b) => (b.a === e.a && b.b === e.b) || (b.a === e.b && b.b === e.a)));
    for (let k = 0; k < (opts.extraBarriers ?? 0) && spare.length; k++) { const e = spare.splice(Math.floor(r() * spare.length), 1)[0]!; map.barriers.push({ a: e.a, b: e.b, closesAtTurn: 1 + Math.floor(r() * turns) }); }
    if (countWinningPlans(map, turns).length !== 1 || validateMap(map).length) continue;
    return map;
  }
  throw new Error('Could not generate a map. Try again.');
}

/** The node-by-node winning route of a generated map (the first and only one). */
export function winningRoute(map: GetawayMap, turns: number): string[] { return winningNodePaths(map, turns)[0] ?? [map.start]; }
