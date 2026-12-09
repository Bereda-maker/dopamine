import { canTransition, computeFund, DEFAULT_FUND_CONFIG, validateSpec, type FundConfig, type GameSpec, type GameStatus, type LifecycleActor } from '@dopamine/core';
import type { Db } from './db.js';
import { ApiError, audit, notify, slugify } from './lib.js';

export async function categoryId(db: Db, name: string): Promise<number> {
  const r = await db.query<{ id: number }>('INSERT INTO game_categories (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id', [name]);
  return r.rows[0]!.id;
}
export const hueFor = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };

export async function uniqueSlug(db: Db, title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  for (let i = 0; i < 6; i++) {
    if (!(await db.query('SELECT 1 FROM games WHERE slug=$1', [slug])).rows.length) return slug;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

/** Copy catalog-facing columns from a spec onto the game row. */
export async function syncGameFromSpec(db: Db, gameId: string, spec: GameSpec) {
  const cat = await categoryId(db, spec.meta.category);
  await db.query('UPDATE games SET title=$2, tagline=$3, category_id=$4, min_players=2, max_players=2, est_minutes=$5 WHERE id=$1',
    [gameId, spec.meta.title, spec.meta.tagline, cat, spec.meta.estimatedMinutes]);
}

interface VersionRow { id: string; game_id: string; status: GameStatus; spec: GameSpec; version_number: number; creator_user_id: string; creator_id: string; published_version_id: string | null; game_status: GameStatus; slug: string; title: string }
export async function loadVersion(db: Db, versionId: string): Promise<VersionRow> {
  const r = (await db.query<VersionRow>(
    `SELECT v.id, v.game_id, v.status, v.spec, v.version_number, c.user_id AS creator_user_id, c.id AS creator_id, g.published_version_id, g.status AS game_status, g.slug, g.title
     FROM game_versions v JOIN games g ON g.id=v.game_id JOIN creators c ON c.id=g.creator_id WHERE v.id::text=$1`, [versionId])).rows[0];
  if (!r) throw new ApiError(404, 'VERSION_NOT_FOUND', 'We could not find that game version.');
  return r;
}

export async function transitionVersion(db: Db, versionId: string, to: GameStatus, actor: LifecycleActor, by: string, opts: { decision?: string; reason?: string } = {}) {
  const v = await loadVersion(db, versionId);
  if (!canTransition(v.status, to, actor)) throw new ApiError(409, 'ILLEGAL_TRANSITION', `A version that is ${v.status.toLowerCase().replace('_', ' ')} cannot move to ${to.toLowerCase().replace('_', ' ')}.`);
  if ((v.status === 'DRAFT' && to === 'TESTING') || (v.status === 'TESTING' && to === 'SUBMITTED')) {
    const ok = validateSpec(v.spec);
    if (!ok.ok) throw new ApiError(422, 'SPEC_INVALID', 'Fix the validation errors before continuing.', ok.errors);
  }
  if (v.status === 'TESTING' && to === 'SUBMITTED') {
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM game_sessions WHERE version_id=$1 AND is_test AND status='COMPLETED'`, [v.id])).rows[0]!.n;
    if (n < 1) throw new ApiError(409, 'TEST_REQUIRED', 'Complete at least one test round before submitting for review.');
  }
  if (to === 'PUBLISHED' && v.status === 'APPROVED') {
    const cr = (await db.query<{ status: string }>('SELECT status FROM creators WHERE id=$1', [v.creator_id])).rows[0];
    if (cr?.status !== 'ACTIVE') throw new ApiError(403, 'CREATOR_SUSPENDED', 'Your creator account cannot publish right now.');
  }
  let firstPublish = false;
  await db.tx(async (t) => {
    await t.query(`UPDATE game_versions SET status=$2, submitted_at = CASE WHEN $2='SUBMITTED' THEN now() ELSE submitted_at END, published_at = CASE WHEN $2='PUBLISHED' AND published_at IS NULL THEN now() ELSE published_at END WHERE id=$1`, [v.id, to]);
    const isLive = v.published_version_id === v.id;
    if (to === 'PUBLISHED') {
      if (v.published_version_id && v.published_version_id !== v.id) await t.query(`UPDATE game_versions SET status='ARCHIVED' WHERE id=$1 AND status='PUBLISHED'`, [v.published_version_id]);
      firstPublish = v.published_version_id === null;
      await syncGameFromSpec(t, v.game_id, v.spec);
      await t.query(`UPDATE games SET status='PUBLISHED', published_version_id=$2, published_at=COALESCE(published_at, now()), accent_hue=$3 WHERE id=$1`, [v.game_id, v.id, hueFor(v.slug)]);
    } else if (!v.published_version_id) {
      await t.query('UPDATE games SET status=$2 WHERE id=$1', [v.game_id, to]);
      if (to === 'DRAFT' || to === 'TESTING') await syncGameFromSpec(t, v.game_id, v.spec);
    } else if (isLive && (to === 'SUSPENDED' || to === 'ARCHIVED')) {
      await t.query('UPDATE games SET status=$2 WHERE id=$1', [v.game_id, to]);
    }
    if (opts.decision) await t.query('INSERT INTO game_reviews (version_id, reviewer_id, decision, reason) VALUES ($1,$2,$3,$4)', [v.id, by, opts.decision, opts.reason ?? '']);
    await audit(t, by, `VERSION_${to}`, 'game_version', v.id, { from: v.status, actor, reason: opts.reason ?? null });
  });
  if (actor === 'ADMIN') {
    const text: Record<string, string> = { UNDER_REVIEW: 'is now under review', APPROVED: 'was approved. You can publish it.', REJECTED: 'was rejected', DRAFT: 'needs changes', SUSPENDED: 'was suspended', PUBLISHED: 'was restored', ARCHIVED: 'was archived' };
    await notify(db, v.creator_user_id, 'GAME_REVIEW', `${v.title} (v${v.version_number}) ${text[to] ?? 'was updated'}`, opts.reason ?? '', { gameId: v.game_id, versionId: v.id, status: to });
  }
  if (firstPublish) {
    const fs = await db.query<{ user_id: string }>('SELECT user_id FROM follows WHERE creator_id=$1', [v.creator_id]);
    for (const f of fs.rows) await notify(db, f.user_id, 'CREATOR_RELEASE', `New game: ${v.spec.meta.title}`, v.spec.meta.tagline, { gameSlug: v.slug });
  }
  return loadVersion(db, versionId);
}

/** Inputs for the creator-fund calculation, gathered from real play records. */
export async function loadFundInputs(db: Db) {
  const plays = (await db.query<{ playerId: string; gameId: string; day: string }>(
    `SELECT gp.user_id::text AS "playerId", s.game_id::text AS "gameId", to_char(s.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
     FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id WHERE NOT s.is_test`)).rows;
  const verified = new Set((await db.query<{ user_id: string }>(
    `SELECT user_id::text FROM eligibility_records WHERE kind IN ('AGE','IDENTITY') AND status='VERIFIED' GROUP BY user_id HAVING count(*)=2`)).rows.map((r) => r.user_id));
  const excluded = new Set<string>();
  for (const r of (await db.query<{ id: string }>(`SELECT id::text FROM users WHERE status IN ('SUSPENDED','DELETED')`)).rows) excluded.add(r.id);
  const flagged = (await db.query<{ value: string[] }>(`SELECT value FROM platform_config WHERE key='fund.excludedUserIds'`)).rows[0]?.value ?? [];
  flagged.forEach((x) => excluded.add(x));
  const linked = (await db.query<{ value: string[][] }>(`SELECT value FROM platform_config WHERE key='fund.linkedAccountGroups'`)).rows[0]?.value ?? [];
  linked.flat().forEach((x) => excluded.add(x));
  const gc = new Map((await db.query<{ id: string; creator_id: string }>('SELECT id::text, creator_id::text FROM games')).rows.map((r) => [r.id, r.creator_id]));
  const cfgRow = (await db.query<{ value: FundConfig }>(`SELECT value FROM platform_config WHERE key='fund.config'`)).rows[0]?.value;
  return { plays, verifiedAdultIds: verified, excludedPlayerIds: excluded, gameCreator: gc, config: { ...DEFAULT_FUND_CONFIG, ...cfgRow } };
}

export const currentPeriod = () => new Date().toISOString().slice(0, 7);

export async function estimatedPoints(db: Db, period = currentPeriod()) {
  const inputs = await loadFundInputs(db);
  return computeFund({ ...inputs, period, margin: { packSalesCents: 0, prizeCostCents: 0, variableCostCents: 0 } });
}

// ---------- plans and usage ----------
import { PLANS, type PlanId } from '@dopamine/core';

export async function planOf(db: Db, creatorId: string): Promise<PlanId> {
  const r = await db.query(`SELECT 1 FROM creator_subscriptions WHERE creator_id=$1 AND plan='PREMIUM' AND (current_period_end IS NULL OR current_period_end > now())`, [creatorId]);
  return r.rows.length ? 'PREMIUM' : 'FREE';
}
export async function usageOf(db: Db, creatorId: string, plan: PlanId) {
  const used = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM prompt_generations WHERE creator_id=$1 AND ok AND (created_at AT TIME ZONE 'UTC') >= date_trunc('month', now() AT TIME ZONE 'UTC')`, [creatorId])).rows[0]!.n;
  const active = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM games WHERE creator_id=$1 AND status <> 'ARCHIVED'`, [creatorId])).rows[0]!.n;
  const lim = PLANS[plan];
  return { generationsUsed: used, generationsLimit: lim.generationsPerMonth, generationsLeft: Math.max(0, lim.generationsPerMonth - used), activeGames: active, activeGamesLimit: lim.activeGames };
}
export async function subscriptionOf(db: Db, creatorId: string) {
  const r = (await db.query(`SELECT plan, status, source, started_at, current_period_end, canceled_at FROM creator_subscriptions WHERE creator_id=$1`, [creatorId])).rows[0];
  return r ? { plan: r.plan, status: r.status, source: r.source, startedAt: r.started_at, currentPeriodEnd: r.current_period_end, canceledAt: r.canceled_at } : null;
}

const locks = new Map<string, Promise<unknown>>();
/** Serialises work per key so concurrent requests cannot overspend a quota. */
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  try { return await next; } finally { if (locks.get(key) === next) locks.delete(key); }
}
