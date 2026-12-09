import type { GameSpec } from './spec.js';

export type PlanId = 'FREE' | 'PREMIUM';
export type Difficulty = 'EASY' | 'STANDARD' | 'HARD' | 'EXPERT';

export interface PlanLimits {
  label: string;
  generationsPerMonth: number;
  /** Games that are not archived. */
  activeGames: number;
  maxTurns: number;
  maxNodes: number;
  difficulties: Difficulty[];
  premiumTemplates: boolean;
}
/**
 * Creator plans. These limits control the creator TOOLS only. They never affect discovery ranking,
 * the creator fund, review priority or anything players see.
 */
export const PLANS: Record<PlanId, PlanLimits> = {
  FREE: { label: 'Free', generationsPerMonth: 5, activeGames: 2, maxTurns: 3, maxNodes: 10, difficulties: ['EASY', 'STANDARD'], premiumTemplates: false },
  PREMIUM: { label: 'Premium', generationsPerMonth: 100, activeGames: 25, maxTurns: 5, maxNodes: 25, difficulties: ['EASY', 'STANDARD', 'HARD', 'EXPERT'], premiumTemplates: true },
};

export interface DifficultyPreset { label: string; description: string; turns: number; turnSeconds: number; nodes: number; maxCallsPerTurn: number }
export const DIFFICULTY: Record<Difficulty, DifficultyPreset> = {
  EASY: { label: 'Easy', description: '3 turns, 45 seconds each, a small map', turns: 3, turnSeconds: 45, nodes: 7, maxCallsPerTurn: 6 },
  STANDARD: { label: 'Standard', description: '3 turns, 30 seconds each', turns: 3, turnSeconds: 30, nodes: 8, maxCallsPerTurn: 5 },
  HARD: { label: 'Hard', description: '4 turns, 25 seconds each, more barriers', turns: 4, turnSeconds: 25, nodes: 11, maxCallsPerTurn: 5 },
  EXPERT: { label: 'Expert', description: '5 turns, 20 seconds each, a large map', turns: 5, turnSeconds: 20, nodes: 14, maxCallsPerTurn: 4 },
};

/** Returns human-readable reasons why a spec exceeds a plan. Empty means it is allowed. */
export function checkSpecAgainstPlan(spec: Pick<GameSpec, 'rules' | 'map'>, plan: PlanId): string[] {
  const p = PLANS[plan]; const out: string[] = [];
  if (spec.rules.turns > p.maxTurns) out.push(`The ${p.label} plan allows up to ${p.maxTurns} turns. This game uses ${spec.rules.turns}.`);
  if (spec.map.nodes.length > p.maxNodes) out.push(`The ${p.label} plan allows up to ${p.maxNodes} intersections. This map has ${spec.map.nodes.length}.`);
  return out;
}
export const difficultyAllowed = (d: Difficulty, plan: PlanId) => PLANS[plan].difficulties.includes(d);
