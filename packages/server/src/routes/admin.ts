import { Hono } from 'hono';
import { computeFund, type GameStatus } from '@dopamine/core';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Hub } from '../hub.js';
import { createRoom } from '../rooms.js';
import { ApiError, audit, needRole, notify, parseBody, parseQuery, type Env } from '../lib.js';
import { loadFundInputs, loadVersion, transitionVersion } from '../creator.js';

const uuid = z.string().uuid();
const REVIEW: Record<string, { to: GameStatus; reason: boolean }> = {
  START_REVIEW: { to: 'UNDER_REVIEW', reason: false }, APPROVE: { to: 'APPROVED', reason: false }, REJECT: { to: 'REJECTED', reason: true },
  REQUEST_CHANGES: { to: 'DRAFT', reason: true }, SUSPEND: { to: 'SUSPENDED', reason: true }, UNSUSPEND: { to: 'PUBLISHED', reason: false },
};
const CONFIG_KEYS: Record<string, z.ZodTypeAny> = {
  'billing.premiumPriceCents': z.number().int().min(0).max(100000).nullable(),
  featuredGameSlug: z.string().max(80),
  'chat.blockedTerms': z.array(z.string().min(1).max(40)).max(500),
  'fund.config': z.object({ creatorShareBps: z.number().int().min(0).max(5000), maxPointsPerPlayerTitlePerMonth: z.literal(1) }),
  'fund.excludedUserIds': z.array(uuid).max(5000),
  'fund.linkedAccountGroups': z.array(z.array(uuid).min(2).max(20)).max(1000),
};

export function adminRoutes(db: Db, hub: Hub) {
  const app = new Hono<Env>();
  const mod = (c: Parameters<typeof needRole>[0]) => needRole(c, 'admin', 'moderator');
  const adm = (c: Parameters<typeof needRole>[0]) => needRole(c, 'admin');
  const count = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0]!.n;

  app.get('/admin/overview', async (c) => {
    mod(c);
    return c.json({
      users: await count(`SELECT count(*)::int AS n FROM users WHERE status<>'DELETED'`),
      creators: await count(`SELECT count(*)::int AS n FROM creators`),
      publishedGames: await count(`SELECT count(*)::int AS n FROM games WHERE status='PUBLISHED'`),
      pendingSubmissions: await count(`SELECT count(*)::int AS n FROM game_versions WHERE status IN ('SUBMITTED','UNDER_REVIEW')`),
      pendingApplications: await count(`SELECT count(*)::int AS n FROM creator_applications WHERE status='PENDING'`),
      openReports: await count(`SELECT count(*)::int AS n FROM player_reports WHERE status='OPEN'`),
      openAppeals: await count(`SELECT count(*)::int AS n FROM appeals WHERE status='OPEN'`),
      sessionsLast7Days: await count(`SELECT count(*)::int AS n FROM game_sessions WHERE NOT is_test AND started_at > now() - interval '7 days'`),
      prizesEnabled: false,
    });
  });

  // ---- users & moderation ----
  app.get('/admin/users', async (c) => {
    mod(c);
    const q = parseQuery(c, z.object({ q: z.string().max(60).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }));
    const r = await db.query(`SELECT u.id, u.username, u.email, u.status, u.created_at, p.display_name, COALESCE((SELECT array_agg(role) FROM user_roles WHERE user_id=u.id), '{}') AS roles
      FROM users u JOIN user_profiles p ON p.user_id=u.id WHERE ($1::text IS NULL OR u.username ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%') ORDER BY u.created_at DESC LIMIT $2`, [q.q ?? null, q.limit]);
    return c.json({ users: r.rows });
  });
  app.post('/admin/users/:id/moderate', async (c) => {
    const actor = mod(c);
    const b = await parseBody(c, z.object({ action: z.enum(['WARN', 'RESTRICT', 'SUSPEND', 'RESTORE']), reason: z.string().trim().min(5).max(500), reportId: uuid.optional() }));
    const target = (await db.query<{ id: string; roles: string[] }>(`SELECT u.id, COALESCE((SELECT array_agg(role) FROM user_roles WHERE user_id=u.id), '{}') AS roles FROM users u WHERE u.id::text=$1 AND u.status<>'DELETED'`, [c.req.param('id')])).rows[0];
    if (!target) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'We could not find that user.');
    if (target.id === actor.id) throw new ApiError(400, 'VALIDATION', 'You cannot moderate yourself.');
    if (target.roles.includes('admin') || (target.roles.includes('moderator') && !actor.roles.includes('admin'))) throw new ApiError(403, 'FORBIDDEN', 'You cannot moderate this account.');
    const status = { WARN: null, RESTRICT: 'RESTRICTED', SUSPEND: 'SUSPENDED', RESTORE: 'ACTIVE' }[b.action];
    await db.tx(async (t) => {
      if (status) await t.query('UPDATE users SET status=$2 WHERE id=$1', [target.id, status]);
      await t.query('INSERT INTO moderation_actions (target_user_id, admin_id, action, reason, report_id) VALUES ($1,$2,$3,$4,$5)', [target.id, actor.id, b.action, b.reason, b.reportId ?? null]);
      await audit(t, actor.id, `USER_${b.action}`, 'user', target.id, { reason: b.reason });
    });
    await notify(db, target.id, 'MODERATION', { WARN: 'You received a warning', RESTRICT: 'Your account was restricted', SUSPEND: 'Your account was suspended', RESTORE: 'Your account was restored' }[b.action], b.reason);
    return c.json({ ok: true });
  });

  // ---- creators ----
  app.get('/admin/creators', async (c) => {
    adm(c);
    const apps = (await db.query(`SELECT a.id, a.user_id, a.display_name, a.handle, a.bio, a.portfolio_url, a.experience, a.status, a.review_note, a.created_at FROM creator_applications a ORDER BY (a.status='PENDING') DESC, a.created_at DESC LIMIT 100`)).rows;
    const creators = (await db.query(`SELECT id, handle, display_name, status, created_at FROM creators ORDER BY created_at DESC`)).rows;
    return c.json({ applications: apps, creators });
  });
  app.post('/admin/applications/:id/decide', async (c) => {
    const actor = adm(c);
    const b = await parseBody(c, z.object({ decision: z.enum(['APPROVE', 'REJECT']), note: z.string().max(500).default('') }));
    const a = (await db.query(`SELECT * FROM creator_applications WHERE id::text=$1 AND status='PENDING'`, [c.req.param('id')])).rows[0];
    if (!a) throw new ApiError(404, 'NOT_FOUND', 'That application is no longer pending.');
    if (b.decision === 'REJECT' && !b.note) throw new ApiError(400, 'VALIDATION', 'Give a reason when rejecting.');
    await db.tx(async (t) => {
      await t.query('UPDATE creator_applications SET status=$2, reviewed_by=$3, review_note=$4 WHERE id=$1', [a.id, b.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', actor.id, b.note]);
      if (b.decision === 'APPROVE') {
        await t.query('INSERT INTO creators (user_id, handle, display_name, bio, portfolio_url) VALUES ($1,$2,$3,$4,$5)', [a.user_id, a.handle, a.display_name, a.bio, a.portfolio_url]);
        await t.query(`INSERT INTO user_roles (user_id, role) VALUES ($1,'creator') ON CONFLICT DO NOTHING`, [a.user_id]);
      }
      await audit(t, actor.id, `CREATOR_APPLICATION_${b.decision}`, 'creator_application', a.id, { note: b.note });
    });
    await notify(db, a.user_id, 'CREATOR_APPLICATION', b.decision === 'APPROVE' ? 'Your creator application was approved' : 'Your creator application was not approved', b.note);
    return c.json({ ok: true });
  });

  app.post('/admin/creators/:id/subscription', async (c) => {
    const actor = adm(c);
    const b = await parseBody(c, z.object({ plan: z.enum(['FREE', 'PREMIUM']), days: z.number().int().min(1).max(366).optional() }));
    const cr = (await db.query<{ id: string }>('SELECT id FROM creators WHERE id::text=$1', [c.req.param('id')])).rows[0];
    if (!cr) throw new ApiError(404, 'NOT_FOUND', 'We could not find that creator.');
    await db.query(`INSERT INTO creator_subscriptions (creator_id, plan, status, source, current_period_end) VALUES ($1,$2,'ACTIVE','ADMIN', CASE WHEN $3::int IS NULL THEN NULL ELSE now() + ($3::int || ' days')::interval END)
      ON CONFLICT (creator_id) DO UPDATE SET plan=EXCLUDED.plan, status='ACTIVE', source='ADMIN', started_at=now(), current_period_end=EXCLUDED.current_period_end, canceled_at=NULL`, [cr.id, b.plan, b.days ?? null]);
    await audit(db, actor.id, 'SUBSCRIPTION_GRANTED', 'creator', cr.id, { plan: b.plan, days: b.days ?? null });
    return c.json({ ok: true });
  });

  // ---- games, submissions, review ----
  app.get('/admin/games', async (c) => {
    adm(c);
    const r = await db.query(`SELECT g.id, g.slug, g.title, g.status, cr.display_name AS creator, g.published_at,
      (SELECT count(*)::int FROM game_versions v WHERE v.game_id=g.id) AS versions FROM games g JOIN creators cr ON cr.id=g.creator_id ORDER BY g.created_at DESC LIMIT 200`);
    return c.json({ games: r.rows });
  });
  app.get('/admin/submissions', async (c) => {
    adm(c);
    const r = await db.query(`SELECT v.id, v.version_number, v.status, v.submitted_at, g.id AS game_id, g.title, g.slug, cr.display_name AS creator
      FROM game_versions v JOIN games g ON g.id=v.game_id JOIN creators cr ON cr.id=g.creator_id WHERE v.status IN ('SUBMITTED','UNDER_REVIEW') ORDER BY v.submitted_at`);
    return c.json({ submissions: r.rows });
  });
  app.get('/admin/versions/:vid', async (c) => {
    adm(c);
    const v = await loadVersion(db, c.req.param('vid'));
    const reviews = (await db.query(`SELECT r.decision, r.reason, r.created_at, u.username FROM game_reviews r JOIN users u ON u.id=r.reviewer_id WHERE r.version_id=$1 ORDER BY r.created_at`, [v.id])).rows;
    const tests = (await db.query(`SELECT count(*)::int AS n, count(*) FILTER (WHERE status='COMPLETED')::int AS completed FROM game_sessions WHERE version_id=$1 AND is_test`, [v.id])).rows[0];
    const all = (await db.query('SELECT id, version_number, status, created_at FROM game_versions WHERE game_id=$1 ORDER BY version_number DESC', [v.game_id])).rows;
    return c.json({ version: { id: v.id, number: v.version_number, status: v.status, spec: v.spec, game: { id: v.game_id, slug: v.slug, title: v.title, status: v.game_status } }, reviews, testSessions: tests, allVersions: all });
  });
  app.post('/admin/versions/:vid/review', async (c) => {
    const actor = adm(c);
    const b = await parseBody(c, z.object({ decision: z.enum(['START_REVIEW', 'APPROVE', 'REJECT', 'REQUEST_CHANGES', 'SUSPEND', 'UNSUSPEND']), reason: z.string().trim().max(1000).default('') }));
    const rule = REVIEW[b.decision]!;
    if (rule.reason && b.reason.length < 5) throw new ApiError(400, 'VALIDATION', 'Give the creator a clear reason (at least 5 characters).');
    const v = await transitionVersion(db, c.req.param('vid'), rule.to, 'ADMIN', actor.id, { decision: b.decision, reason: b.reason });
    return c.json({ version: { id: v.id, status: v.status } });
  });
  app.post('/admin/versions/:vid/test', async (c) => {
    const actor = adm(c);
    const v = await loadVersion(db, c.req.param('vid'));
    const id = await createRoom(db, { userId: actor.id, gameId: v.game_id, versionId: v.id, isTest: true });
    return c.json({ room: await hub.snapshot(id) }, 201);
  });

  // ---- reports & appeals ----
  app.get('/admin/reports', async (c) => {
    mod(c);
    const q = parseQuery(c, z.object({ status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).default('OPEN') }));
    const r = await db.query(`SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.snapshot, r.status, r.resolution, r.created_at, u.username AS reporter FROM player_reports r JOIN users u ON u.id=r.reporter_id WHERE r.status=$1 ORDER BY r.created_at LIMIT 100`, [q.status]);
    return c.json({ reports: r.rows });
  });
  app.post('/admin/reports/:id/resolve', async (c) => {
    const actor = mod(c);
    const b = await parseBody(c, z.object({ status: z.enum(['RESOLVED', 'DISMISSED']), resolution: z.string().trim().min(3).max(500), hideMessage: z.boolean().optional() }));
    const rep = (await db.query<{ id: string; target_type: string; target_id: string }>(`UPDATE player_reports SET status=$2, resolution=$3, resolved_by=$4 WHERE id::text=$1 AND status='OPEN' RETURNING id, target_type, target_id`, [c.req.param('id'), b.status, b.resolution, actor.id])).rows[0];
    if (!rep) throw new ApiError(404, 'NOT_FOUND', 'That report is no longer open.');
    if (b.hideMessage && rep.target_type === 'CHAT_MESSAGE') await db.query('UPDATE chat_messages SET hidden=true WHERE id::text=$1', [rep.target_id]);
    await audit(db, actor.id, `REPORT_${b.status}`, 'player_report', rep.id, { resolution: b.resolution });
    return c.json({ ok: true });
  });
  app.get('/admin/appeals', async (c) => {
    mod(c);
    const r = await db.query(`SELECT a.id, a.message, a.status, a.created_at, a.moderation_action_id, u.id AS user_id, u.username, u.status AS user_status, m.action, m.reason AS action_reason
      FROM appeals a JOIN users u ON u.id=a.user_id LEFT JOIN moderation_actions m ON m.id=a.moderation_action_id ORDER BY (a.status='OPEN') DESC, a.created_at DESC LIMIT 100`);
    return c.json({ appeals: r.rows });
  });
  app.post('/admin/appeals/:id/decide', async (c) => {
    const actor = mod(c);
    const b = await parseBody(c, z.object({ decision: z.enum(['UPHELD', 'OVERTURNED']), note: z.string().trim().min(5).max(500) }));
    const a = (await db.query<{ id: string; user_id: string }>(`UPDATE appeals SET status=$2, decision_note=$3, decided_by=$4 WHERE id::text=$1 AND status='OPEN' RETURNING id, user_id`, [c.req.param('id'), b.decision, b.note, actor.id])).rows[0];
    if (!a) throw new ApiError(404, 'NOT_FOUND', 'That appeal is no longer open.');
    if (b.decision === 'OVERTURNED') {
      await db.query(`UPDATE users SET status='ACTIVE' WHERE id=$1 AND status IN ('RESTRICTED','SUSPENDED')`, [a.user_id]);
      await db.query(`INSERT INTO moderation_actions (target_user_id, admin_id, action, reason) VALUES ($1,$2,'RESTORE',$3)`, [a.user_id, actor.id, `Appeal overturned: ${b.note}`]);
    }
    await notify(db, a.user_id, 'MODERATION', b.decision === 'OVERTURNED' ? 'Your appeal was successful' : 'Your appeal was reviewed', b.note);
    await audit(db, actor.id, `APPEAL_${b.decision}`, 'appeal', a.id, { note: b.note });
    return c.json({ ok: true });
  });

  // ---- audit, config ----
  app.get('/admin/audit', async (c) => {
    adm(c);
    const q = parseQuery(c, z.object({ limit: z.coerce.number().int().min(1).max(200).default(100), action: z.string().max(60).optional() }));
    const r = await db.query(`SELECT a.id, a.action, a.target_type, a.target_id, a.meta, a.created_at, u.username AS actor FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE ($1::text IS NULL OR a.action=$1) ORDER BY a.id DESC LIMIT $2`, [q.action ?? null, q.limit]);
    return c.json({ logs: r.rows });
  });
  app.get('/admin/config', async (c) => {
    adm(c);
    const r = await db.query<{ key: string; value: unknown }>('SELECT key, value FROM platform_config');
    return c.json({ config: Object.fromEntries(r.rows.map((x) => [x.key, x.value])), editableKeys: Object.keys(CONFIG_KEYS), locked: { prizesEnabled: false, reason: 'Real-prize features require written legal clearance and a reviewed code and schema change.' } });
  });
  app.put('/admin/config/:key', async (c) => {
    const actor = adm(c);
    const key = c.req.param('key');
    const schema = CONFIG_KEYS[key];
    if (!schema) throw new ApiError(400, 'VALIDATION', 'That setting cannot be edited here.');
    const b = await parseBody(c, z.object({ value: schema }));
    await db.query(`INSERT INTO platform_config (key, value, updated_by) VALUES ($1,$2::jsonb,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()`, [key, JSON.stringify(b.value), actor.id]);
    await audit(db, actor.id, 'CONFIG_UPDATED', 'platform_config', key, { value: b.value });
    return c.json({ ok: true });
  });

  // ---- creator fund (simulation only) ----
  app.get('/admin/fund', async (c) => {
    adm(c);
    const periods = (await db.query(`SELECT id, period, fund_cents, total_points, margin, simulated, computed_at FROM creator_fund_periods ORDER BY period DESC`)).rows;
    return c.json({ periods });
  });
  app.post('/admin/fund/run', async (c) => {
    const actor = adm(c);
    const b = await parseBody(c, z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), margin: z.object({ packSalesCents: z.number().int().min(0), prizeCostCents: z.number().int().min(0), variableCostCents: z.number().int().min(0) }) }));
    if ((await db.query('SELECT 1 FROM creator_fund_periods WHERE period=$1', [b.period])).rows.length) throw new ApiError(409, 'PERIOD_EXISTS', 'That period has already been calculated.');
    const inputs = await loadFundInputs(db);
    const res = computeFund({ ...inputs, period: b.period, margin: b.margin });
    await db.tx(async (t) => {
      const p = (await t.query<{ id: string }>(`INSERT INTO creator_fund_periods (period, config, margin, fund_cents, total_points, steps, simulated, computed_by) VALUES ($1,$2::jsonb,$3::jsonb,$4,$5,$6::jsonb,true,$7) RETURNING id`,
        [b.period, JSON.stringify(inputs.config), JSON.stringify(b.margin), res.fundCents, res.totalPoints, JSON.stringify(res.steps), actor.id])).rows[0]!;
      for (const g of res.games) await t.query('INSERT INTO creator_points (period_id, creator_id, game_id, points) VALUES ($1,$2,$3,$4)', [p.id, g.creatorId, g.gameId, g.points]);
      for (const cr of res.creators) {
        await t.query('INSERT INTO creator_statements (period_id, creator_id, points, payout_cents, calculation) VALUES ($1,$2,$3,$4,$5::jsonb)',
          [p.id, cr.creatorId, cr.points, cr.payoutCents, JSON.stringify({ steps: res.steps, fundCents: res.fundCents, totalPoints: res.totalPoints, games: res.games.filter((g) => g.creatorId === cr.creatorId), simulated: true })]);
      }
      await audit(t, actor.id, 'FUND_PERIOD_RUN', 'creator_fund_period', p.id, { period: b.period, simulated: true });
    });
    return c.json({ result: res, simulated: true }, 201);
  });
  return app;
}
