import type { Context } from 'hono';
import type { z } from 'zod';
import type { Db } from './db.js';

export class ApiError extends Error {
  constructor(public status: 400 | 401 | 402 | 403 | 404 | 409 | 410 | 422 | 429 | 500 | 503, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export interface AuthUser { id: string; username: string; status: string; roles: string[]; sessionId: string }
export type Env = { Variables: { user?: AuthUser } };

export async function parseBody<T extends z.ZodTypeAny>(c: Context, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try { raw = await c.req.json(); } catch { throw new ApiError(400, 'INVALID_JSON', 'The request body must be valid JSON.'); }
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw new ApiError(400, 'VALIDATION', r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '), r.error.issues);
  }
  return r.data;
}
export function parseQuery<T extends z.ZodTypeAny>(c: Context, schema: T): z.infer<T> {
  const r = schema.safeParse(c.req.query());
  if (!r.success) throw new ApiError(400, 'VALIDATION', r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  return r.data;
}

export const need = (c: Context<Env>): AuthUser => {
  const u = c.get('user');
  if (!u) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return u;
};
export const needActive = (c: Context<Env>): AuthUser => {
  const u = need(c);
  if (u.status === 'SUSPENDED') throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended. You can appeal from your safety settings.');
  return u;
};
/** Restricted accounts can browse and play but cannot chat, invite or create rooms. */
export const needUnrestricted = (c: Context<Env>): AuthUser => {
  const u = needActive(c);
  if (u.status === 'RESTRICTED') throw new ApiError(403, 'ACCOUNT_RESTRICTED', 'Your account is restricted, so this action is unavailable.');
  return u;
};
export const needRole = (c: Context<Env>, ...roles: string[]): AuthUser => {
  const u = needActive(c);
  if (!roles.some((r) => u.roles.includes(r))) throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to do this.');
  return u;
};

export async function audit(db: Db, actorId: string | null, action: string, targetType: string, targetId: string, meta: Record<string, unknown> = {}) {
  await db.query('INSERT INTO audit_logs (actor_id, action, target_type, target_id, meta) VALUES ($1,$2,$3,$4,$5::jsonb)', [actorId, action, targetType, targetId, JSON.stringify(meta)]);
}

/** Notification preference gating keeps "mute" settings real. */
export async function notify(db: Db, userId: string, type: string, title: string, body = '', data: Record<string, unknown> = {}) {
  const gate: Record<string, string> = { ROOM_INVITATION: 'invitations', FRIEND_REQUEST: 'friendRequests', CREATOR_RELEASE: 'creatorReleases' };
  const key = gate[type];
  if (key) {
    const r = await db.query<{ v: boolean | null }>(`SELECT (settings->'notifications'->>$2)::boolean AS v FROM user_settings WHERE user_id = $1`, [userId, key]);
    if (r.rows[0]?.v === false) return;
  }
  await db.query('INSERT INTO notifications (user_id, type, title, body, data) VALUES ($1,$2,$3,$4,$5::jsonb)', [userId, type, title, body, JSON.stringify(data)]);
}

export async function track(db: Db, event: string, userId: string | null, gameId: string | null, props: Record<string, unknown> = {}) {
  await db.query('INSERT INTO analytics_events (event, user_id, game_id, props) VALUES ($1,$2,$3,$4::jsonb)', [event, userId, gameId, JSON.stringify(props)]);
}

export const DEFAULT_SETTINGS = {
  notifications: { invitations: true, friendRequests: true, creatorReleases: true, emailProduct: false, emailSecurity: true },
  privacy: { friendDiscovery: true, invitesFrom: 'ANYONE', personalizedRecommendations: true },
  accessibility: { reducedMotion: 'SYSTEM', sound: true, textSize: 'NORMAL', captions: true, theme: 'DARK' },
};

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'game';

export const canonicalPair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

export async function isBlockedEitherWay(db: Db, a: string, b: string): Promise<boolean> {
  const r = await db.query('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1', [a, b]);
  return r.rows.length > 0;
}
