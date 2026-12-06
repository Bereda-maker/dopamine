import { z } from 'zod';
import { countWinningPlans, validateMap } from '@dopamine/game-runtime';
import type { GetawayMap } from '@dopamine/game-runtime';

export const CATEGORIES = ['Adventure', 'Strategy', 'Puzzle', 'Party', 'Cooperation', 'Competition', 'Arcade', 'Casual', 'Mystery', 'Simulation'] as const;
const text = (max: number, min = 1) => z.string().min(min).max(max).refine((s) => !/[<>]/.test(s), 'HTML is not allowed');

const mapSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: text(40),
  nodes: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9]{1,4}$/), x: z.number().int().min(0).max(20), y: z.number().int().min(0).max(20) }).strict()).min(3).max(25),
  edges: z.array(z.object({ a: z.string(), b: z.string() }).strict()).min(2).max(60),
  barriers: z.array(z.object({ a: z.string(), b: z.string(), closesAtTurn: z.number().int().min(1).max(5) }).strict()).max(20),
  start: z.string(),
  dock: z.string(),
}).strict();

/** Game spec v1. Pure data: no scripts, no URLs, no prize fields. Unknown keys are rejected. */
export const specSchema = z.object({
  schemaVersion: z.literal(1),
  template: z.literal('getaway-plan'),
  meta: z.object({
    title: text(60, 3),
    tagline: text(120, 3),
    description: text(600, 10),
    objective: text(240, 5),
    howToPlay: text(800, 10),
    category: z.enum(CATEGORIES),
    tags: z.array(text(24)).max(8),
    estimatedMinutes: z.number().int().min(1).max(30),
  }).strict(),
  roles: z.object({
    driver: z.object({ label: text(24), description: text(200) }).strict(),
    navigator: z.object({ label: text(24), description: text(200) }).strict(),
  }).strict(),
  rules: z.object({
    turns: z.number().int().min(2).max(5),
    turnSeconds: z.number().int().min(10).max(120),
    maxCallsPerTurn: z.number().int().min(1).max(10),
  }).strict(),
  map: mapSchema,
}).strict();
export type GameSpec = z.infer<typeof specSchema>;

export type SpecResult = { ok: true; spec: GameSpec } | { ok: false; errors: string[] };
export function validateSpec(raw: unknown): SpecResult {
  const parsed = specSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'spec'}: ${i.message}`) };
  }
  const spec = parsed.data;
  const errors = validateMap(spec.map as GetawayMap);
  for (const b of spec.map.barriers) if (b.closesAtTurn > spec.rules.turns) errors.push(`barrier ${b.a}-${b.b} closes after the last turn`);
  if (!errors.length) {
    const wins = countWinningPlans(spec.map as GetawayMap, spec.rules.turns);
    if (wins.length === 0) errors.push('map is not winnable within the configured turns');
  }
  return errors.length ? { ok: false, errors } : { ok: true, spec };
}

export function specToRuntime(spec: GameSpec) {
  return {
    map: spec.map as GetawayMap,
    config: { turns: spec.rules.turns, turnMs: spec.rules.turnSeconds * 1000, maxCallsPerTurn: spec.rules.maxCallsPerTurn },
  };
}
