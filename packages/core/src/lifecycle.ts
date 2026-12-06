export const GAME_STATUSES = ['DRAFT', 'TESTING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PUBLISHED', 'REJECTED', 'SUSPENDED', 'ARCHIVED'] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];
export type LifecycleActor = 'CREATOR' | 'ADMIN';

const T: Record<GameStatus, Partial<Record<GameStatus, LifecycleActor[]>>> = {
  DRAFT: { TESTING: ['CREATOR'], ARCHIVED: ['CREATOR'] },
  TESTING: { DRAFT: ['CREATOR'], SUBMITTED: ['CREATOR'], ARCHIVED: ['CREATOR'] },
  SUBMITTED: { UNDER_REVIEW: ['ADMIN'], DRAFT: ['CREATOR'] }, // creator may withdraw
  UNDER_REVIEW: { APPROVED: ['ADMIN'], REJECTED: ['ADMIN'], DRAFT: ['ADMIN'] }, // DRAFT = changes requested
  APPROVED: { PUBLISHED: ['CREATOR'], SUSPENDED: ['ADMIN'], DRAFT: ['CREATOR'] },
  PUBLISHED: { SUSPENDED: ['ADMIN'], ARCHIVED: ['CREATOR', 'ADMIN'] },
  REJECTED: { DRAFT: ['CREATOR'], ARCHIVED: ['CREATOR'] },
  SUSPENDED: { PUBLISHED: ['ADMIN'], ARCHIVED: ['ADMIN'] },
  ARCHIVED: {},
};

export function canTransition(from: GameStatus, to: GameStatus, actor: LifecycleActor): boolean {
  return T[from][to]?.includes(actor) ?? false;
}
export function allowedTransitions(from: GameStatus, actor: LifecycleActor): GameStatus[] {
  return (Object.keys(T[from]) as GameStatus[]).filter((to) => canTransition(from, to, actor));
}
/** Only these statuses allow the spec to change. Everything else is immutable. */
export const EDITABLE_STATUSES: readonly GameStatus[] = ['DRAFT', 'TESTING'];
export const isEditable = (s: GameStatus) => EDITABLE_STATUSES.includes(s);
