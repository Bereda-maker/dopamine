import type { Direction, GetawayMap, MapBarrier } from './types.js';

export function nodeOf(map: GetawayMap, id: string) {
  const n = map.nodes.find((x) => x.id === id);
  if (!n) throw new Error(`Unknown node ${id}`);
  return n;
}

export function directionBetween(map: GetawayMap, from: string, to: string): Direction {
  const a = nodeOf(map, from);
  const b = nodeOf(map, to);
  if (a.x === b.x && a.y !== b.y) return b.y < a.y ? 'N' : 'S';
  if (a.y === b.y && a.x !== b.x) return b.x > a.x ? 'E' : 'W';
  throw new Error(`Edge ${from}-${to} is not axis-aligned`);
}

/** Roads leaving `node`, keyed by direction. */
export function roadsFrom(map: GetawayMap, node: string): Map<Direction, string> {
  const out = new Map<Direction, string>();
  for (const e of map.edges) {
    if (e.a === node) out.set(directionBetween(map, node, e.b), e.b);
    else if (e.b === node) out.set(directionBetween(map, node, e.a), e.a);
  }
  return out;
}

export function barrierFor(map: GetawayMap, a: string, b: string): MapBarrier | undefined {
  return map.barriers.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}

export function isBlocked(map: GetawayMap, a: string, b: string, turn: number): boolean {
  const bar = barrierFor(map, a, b);
  return !!bar && turn >= bar.closesAtTurn;
}

/** Structural validation used by tests and by (future) creator-spec validation. */
export function validateMap(map: GetawayMap): string[] {
  const problems: string[] = [];
  const ids = new Set(map.nodes.map((n) => n.id));
  if (ids.size !== map.nodes.length) problems.push('duplicate node ids');
  if (!ids.has(map.start)) problems.push('start missing');
  if (!ids.has(map.dock)) problems.push('dock missing');
  for (const e of map.edges) {
    if (!ids.has(e.a) || !ids.has(e.b)) { problems.push(`edge ${e.a}-${e.b} references unknown node`); continue; }
    try { directionBetween(map, e.a, e.b); } catch { problems.push(`edge ${e.a}-${e.b} not axis-aligned`); }
  }
  for (const n of map.nodes) {
    const dirs = new Set<string>();
    for (const e of map.edges) {
      const other = e.a === n.id ? e.b : e.b === n.id ? e.a : null;
      if (!other || !ids.has(other)) continue;
      try {
        const d = directionBetween(map, n.id, other);
        if (dirs.has(d)) problems.push(`node ${n.id} has two roads going ${d}`);
        dirs.add(d);
      } catch { /* reported above */ }
    }
  }
  for (const b of map.barriers) {
    if (!map.edges.some((e) => (e.a === b.a && e.b === b.b) || (e.a === b.b && e.b === b.a))) {
      problems.push(`barrier ${b.a}-${b.b} is not on a road`);
    }
  }
  return problems;
}

/** Counts move sequences that reach the dock within `turns` turns, honoring barriers. */
export function countWinningPlans(map: GetawayMap, turns: number): string[][] {
  const wins: string[][] = [];
  const walk = (node: string, turn: number, dirs: string[]) => {
    if (node === map.dock) { wins.push(dirs); return; }
    if (turn > turns) return;
    for (const [dir, next] of roadsFrom(map, node)) {
      if (isBlocked(map, node, next, turn)) continue;
      walk(next, turn + 1, [...dirs, dir]);
    }
  };
  walk(map.start, 1, []);
  return wins;
}
