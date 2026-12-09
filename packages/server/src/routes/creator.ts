import { Hono } from 'hono';
import { checkPrompt, checkSpecAgainstPlan, createLimiter, DIFFICULTY, difficultyAllowed, PLANS, TEMPLATES, templateById, validateSpec, type Difficulty } from '@dopamine/core';
import { z } from 'zod';
import { AnthropicProvider, generateSpec, OfflineProvider, type LlmProvider } from '../ai.js';
import type { Config } from '../config.js';
import { createRoom } from '../rooms.js';
import type { Db } from '../db.js';
import type { Hub } from '../hub.js';
import { ApiError, audit, need, needActive, needRole, parseBody, track, type Env } from '../lib.js';
import { categoryId, currentPeriod, estimatedPoints, hueFor, loadVersion, planOf, subscriptionOf, syncGameFromSpec, transitionVersion, uniqueSlug, usageOf, withLock } from '../creator.js';

export function creatorRoutes(db: Db, hub: Hub, cfg: Config, provider?: LlmProvider, aiPerMinute = 6) {
  const app = new Hono<Env>();
  const llm: LlmProvider = provider ?? (cfg.anthropicApiKey ? new AnthropicProvider(cfg.anthropicApiKey, cfg.aiModel) : new OfflineProvider());
  const aiLimit = createLimiter(aiPerMinute, 60_000);
  void hub;

  async function me(c: Parameters<typeof needRole>[0]) {
    const u = needRole(c, 'creator');
    const cr = (await db.query<{ id: string; status: string; handle: string }>('SELECT id, status, handle FROM creators WHERE user_id=$1', [u.id])).rows[0];
    if (!cr || cr.status !== 'ACTIVE') throw new ApiError(403, 'FORBIDDEN', 'Your creator account is not active.');
    return { user: u, creatorId: cr.id };
  }
  async function ownedGame(creatorId: string, gameId: string) {
    const g = (await db.query('SELECT id FROM games WHERE id::text=$1 AND creator_id=$2', [gameId, creatorId])).rows[0];
    if (!g) throw new ApiError(404, 'GAME_NOT_FOUND', 'We could not find that game in your library.');
  }
  async function ownedVersion(creatorId: string, versionId: string) {
    const v = await loadVersion(db, versionId);
    if (v.creator_id !== creatorId) throw new ApiError(404, 'VERSION_NOT_FOUND', 'We could not find that game version.');
    return v;
  }

  // ---- onboarding ----
  app.post('/creator/apply', async (c) => {
    const u = needActive(c);
    if (u.roles.includes('creator')) throw new ApiError(409, 'ALREADY_CREATOR', 'You already have a creator account.');
    const b = await parseBody(c, z.object({
      displayName: z.string().trim().min(2).max(40), handle: z.string().regex(/^[a-z0-9_]{3,24}$/, '3-24 lowercase letters, numbers or underscores'),
      bio: z.string().trim().min(10).max(500), portfolioUrl: z.string().url().max(200).optional(), experience: z.string().trim().min(10).max(1000),
      agreementAccepted: z.literal(true, { errorMap: () => ({ message: 'You must accept the creator agreement' }) }),
    }));
    if ((await db.query('SELECT 1 FROM creators WHERE lower(handle)=lower($1)', [b.handle])).rows.length || (await db.query(`SELECT 1 FROM creator_applications WHERE lower(handle)=lower($1) AND status='PENDING'`, [b.handle])).rows.length) {
      throw new ApiError(409, 'HANDLE_TAKEN', 'That handle is already taken.');
    }
    if ((await db.query(`SELECT 1 FROM creator_applications WHERE user_id=$1 AND status='PENDING'`, [u.id])).rows.length) throw new ApiError(409, 'APPLICATION_PENDING', 'Your application is already under review.');
    await db.query(`INSERT INTO creator_applications (user_id, display_name, handle, bio, portfolio_url, experience, agreement_accepted_at) VALUES ($1,$2,$3,$4,$5,$6, now())`,
      [u.id, b.displayName, b.handle, b.bio, b.portfolioUrl ?? null, b.experience]);
    return c.json({ ok: true }, 201);
  });
  app.get('/creator/application', async (c) => {
    const u = need(c);
    const a = (await db.query(`SELECT id, display_name, handle, status, review_note, created_at FROM creator_applications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1`, [u.id])).rows[0] ?? null;
    return c.json({ application: a });
  });

  // ---- dashboard & library ----
  app.get('/creator/dashboard', async (c) => {
    const { creatorId } = await me(c);
    const range = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(c.req.query());
    const status = (await db.query<{ status: string; n: number }>('SELECT status, count(*)::int AS n FROM games WHERE creator_id=$1 GROUP BY status', [creatorId])).rows;
    const stats = async (from: string, to: string) => (await db.query(
      `SELECT count(DISTINCT s.id)::int AS sessions, count(DISTINCT gp.user_id)::int AS players,
         (SELECT count(*)::int FROM (SELECT gp2.user_id FROM game_players gp2 JOIN game_sessions s2 ON s2.id=gp2.session_id JOIN games g2 ON g2.id=s2.game_id
            WHERE g2.creator_id=$1 AND NOT s2.is_test AND s2.started_at >= ${from} AND s2.started_at < ${to} GROUP BY gp2.user_id HAVING count(DISTINCT s2.started_at::date) >= 2) r) AS returning,
         count(DISTINCT gp.user_id) FILTER (WHERE NOT gp.is_host AND s.status='COMPLETED')::int AS guests
       FROM game_sessions s JOIN games g ON g.id=s.game_id JOIN game_players gp ON gp.session_id=s.id
       WHERE g.creator_id=$1 AND NOT s.is_test AND s.started_at >= ${from} AND s.started_at < ${to}`, [creatorId, range.days])).rows[0]!;
    const cur = await stats(`now() - ($2 || ' days')::interval`, 'now() + interval \'1 day\'');
    const prev = await stats(`now() - ($2 * 2 || ' days')::interval`, `now() - ($2 || ' days')::interval`);
    const invites = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM analytics_events e JOIN games g ON g.id=e.game_id WHERE g.creator_id=$1 AND e.event='invite_sent' AND e.created_at > now() - ($2 || ' days')::interval`, [creatorId, range.days])).rows[0]!.n;
    const pts = (await estimatedPoints(db)).creators.find((x) => x.creatorId === creatorId)?.points ?? 0;
    const statements = (await db.query(`SELECT st.id, p.period, st.points, st.payout_cents, st.status, p.simulated FROM creator_statements st JOIN creator_fund_periods p ON p.id=st.period_id WHERE st.creator_id=$1 ORDER BY p.period DESC LIMIT 6`, [creatorId])).rows;
    return c.json({
      days: range.days, gamesByStatus: Object.fromEntries(status.map((s) => [s.status, s.n])),
      current: { sessions: cur.sessions, distinctPlayers: cur.players, returningPlayers: cur.returning, invitationsSent: invites, invitedPlayersCompleted: cur.guests },
      previous: { sessions: prev.sessions, distinctPlayers: prev.players, returningPlayers: prev.returning },
      fundPointsThisMonth: pts, period: currentPeriod(),
      statements: statements.map((s) => ({ id: s.id, period: s.period, points: s.points, payoutCents: s.payout_cents, status: s.status, simulated: s.simulated })),
    });
  });

  app.get('/creator/games', async (c) => {
    const { creatorId } = await me(c);
    const games = (await db.query(`SELECT g.id, g.slug, g.status, g.title, g.published_version_id, g.created_at FROM games g WHERE g.creator_id=$1 ORDER BY g.created_at DESC`, [creatorId])).rows;
    const versions = (await db.query(`SELECT v.id, v.game_id, v.version_number, v.status, v.created_at, v.published_at,
      (SELECT jsonb_build_object('decision', r.decision, 'reason', r.reason, 'at', r.created_at) FROM game_reviews r WHERE r.version_id=v.id ORDER BY r.created_at DESC LIMIT 1) AS last_review
      FROM game_versions v JOIN games g ON g.id=v.game_id WHERE g.creator_id=$1 ORDER BY v.version_number DESC`, [creatorId])).rows;
    return c.json({ games: games.map((g) => ({ id: g.id, slug: g.slug, status: g.status, title: g.title, publishedVersionId: g.published_version_id, versions: versions.filter((v) => v.game_id === g.id).map((v) => ({ id: v.id, number: v.version_number, status: v.status, createdAt: v.created_at, publishedAt: v.published_at, lastReview: v.last_review })) })) });
  });

  app.post('/creator/validate', async (c) => {
    await me(c);
    const b = await parseBody(c, z.object({ spec: z.unknown() }));
    const r = validateSpec(b.spec);
    return c.json(r.ok ? { ok: true } : { ok: false, errors: r.errors });
  });

  app.post('/creator/games', async (c) => {
    const { user, creatorId } = await me(c);
    const b = await parseBody(c, z.object({ spec: z.unknown() }));
    const v = validateSpec(b.spec);
    if (!v.ok) throw new ApiError(422, 'SPEC_INVALID', 'The game spec has problems.', v.errors);
    const plan = await planOf(db, creatorId);
    const over = checkSpecAgainstPlan(v.spec, plan);
    if (over.length) throw new ApiError(402, 'PLAN_LIMIT', over.join(' '), { upgrade: plan === 'FREE' });
    const u = await usageOf(db, creatorId, plan);
    if (u.activeGames >= u.activeGamesLimit) throw new ApiError(402, 'PLAN_LIMIT', `The ${PLANS[plan].label} plan allows ${u.activeGamesLimit} active games. Archive one${plan === 'FREE' ? ' or upgrade to Premium' : ''} to create another.`, { upgrade: plan === 'FREE' });
    const slug = await uniqueSlug(db, v.spec.meta.title);
    const { gameId, versionId } = await db.tx(async (t) => {
      const cat = await categoryId(t, v.spec.meta.category);
      const g = (await t.query<{ id: string }>(`INSERT INTO games (creator_id, slug, title, tagline, category_id, est_minutes, accent_hue) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [creatorId, slug, v.spec.meta.title, v.spec.meta.tagline, cat, v.spec.meta.estimatedMinutes, hueFor(slug)])).rows[0]!;
      const ver = (await t.query<{ id: string }>(`INSERT INTO game_versions (game_id, version_number, spec) VALUES ($1,1,$2::jsonb) RETURNING id`, [g.id, JSON.stringify(v.spec)])).rows[0]!;
      await audit(t, user.id, 'GAME_CREATED', 'game', g.id);
      return { gameId: g.id, versionId: ver.id };
    });
    return c.json({ gameId, versionId, slug }, 201);
  });

  app.get('/creator/games/:id', async (c) => {
    const { creatorId } = await me(c);
    await ownedGame(creatorId, c.req.param('id'));
    const g = (await db.query('SELECT id, slug, status, title, published_version_id FROM games WHERE id::text=$1', [c.req.param('id')])).rows[0]!;
    const versions = (await db.query('SELECT id, version_number, status, spec, created_at, submitted_at, published_at FROM game_versions WHERE game_id=$1 ORDER BY version_number DESC', [g.id])).rows;
    const reviews = (await db.query(`SELECT r.version_id, r.decision, r.reason, r.created_at FROM game_reviews r JOIN game_versions v ON v.id=r.version_id WHERE v.game_id=$1 ORDER BY r.created_at DESC`, [g.id])).rows;
    return c.json({ game: { id: g.id, slug: g.slug, status: g.status, title: g.title, publishedVersionId: g.published_version_id }, versions: versions.map((v) => ({ id: v.id, number: v.version_number, status: v.status, spec: v.spec, createdAt: v.created_at, submittedAt: v.submitted_at, publishedAt: v.published_at, reviews: reviews.filter((r) => r.version_id === v.id) })) });
  });

  app.put('/creator/versions/:vid', async (c) => {
    const { user, creatorId } = await me(c);
    const v = await ownedVersion(creatorId, c.req.param('vid'));
    if (v.status !== 'DRAFT' && v.status !== 'TESTING') throw new ApiError(409, 'VERSION_LOCKED', 'This version can no longer be edited. Create a new version instead.');
    const b = await parseBody(c, z.object({ spec: z.unknown() }));
    const r = validateSpec(b.spec);
    if (!r.ok) throw new ApiError(422, 'SPEC_INVALID', 'The game spec has problems.', r.errors);
    const plan = await planOf(db, creatorId);
    const over = checkSpecAgainstPlan(r.spec, plan);
    if (over.length) throw new ApiError(402, 'PLAN_LIMIT', over.join(' '), { upgrade: plan === 'FREE' });
    await db.tx(async (t) => {
      // Editing a tested version returns it to DRAFT so changes are re-tested.
      await t.query(`UPDATE game_versions SET spec=$2::jsonb, status='DRAFT' WHERE id=$1`, [v.id, JSON.stringify(r.spec)]);
      if (!v.published_version_id) { await t.query(`UPDATE games SET status='DRAFT' WHERE id=$1`, [v.game_id]); await syncGameFromSpec(t, v.game_id, r.spec); }
      await audit(t, user.id, 'VERSION_SAVED', 'game_version', v.id);
    });
    return c.json({ ok: true });
  });

  app.post('/creator/games/:id/versions', async (c) => {
    const { user, creatorId } = await me(c);
    await ownedGame(creatorId, c.req.param('id'));
    const open = await db.query(`SELECT 1 FROM game_versions WHERE game_id::text=$1 AND status IN ('DRAFT','TESTING','SUBMITTED','UNDER_REVIEW','APPROVED')`, [c.req.param('id')]);
    if (open.rows.length) throw new ApiError(409, 'VERSION_OPEN', 'Finish or archive the open version before starting a new one.');
    const latest = (await db.query<{ spec: object; version_number: number; game_id: string }>('SELECT spec, version_number, game_id FROM game_versions WHERE game_id::text=$1 ORDER BY version_number DESC LIMIT 1', [c.req.param('id')])).rows[0]!;
    const nv = (await db.query<{ id: string }>(`INSERT INTO game_versions (game_id, version_number, spec) VALUES ($1,$2,$3::jsonb) RETURNING id`, [latest.game_id, latest.version_number + 1, JSON.stringify(latest.spec)])).rows[0]!;
    await audit(db, user.id, 'VERSION_CREATED', 'game_version', nv.id);
    return c.json({ versionId: nv.id }, 201);
  });

  app.post('/creator/versions/:vid/transition', async (c) => {
    const { user, creatorId } = await me(c);
    const b = await parseBody(c, z.object({ to: z.enum(['DRAFT', 'TESTING', 'SUBMITTED', 'PUBLISHED', 'ARCHIVED']) }));
    const cur = await ownedVersion(creatorId, c.req.param('vid'));
    if (b.to === 'SUBMITTED') {
      const plan = await planOf(db, creatorId);
      const over = checkSpecAgainstPlan(cur.spec, plan);
      if (over.length) throw new ApiError(402, 'PLAN_LIMIT', over.join(' '), { upgrade: plan === 'FREE' });
    }
    const v = await transitionVersion(db, c.req.param('vid'), b.to, 'CREATOR', user.id);
    return c.json({ version: { id: v.id, status: v.status } });
  });

  app.post('/creator/versions/:vid/test', async (c) => {
    const { user, creatorId } = await me(c);
    const v = await ownedVersion(creatorId, c.req.param('vid'));
    if (!['DRAFT', 'TESTING', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(v.status)) throw new ApiError(409, 'VERSION_LOCKED', 'Test rooms can be created for versions that are not yet published.');
    const ok = validateSpec(v.spec);
    if (!ok.ok) throw new ApiError(422, 'SPEC_INVALID', 'Fix the validation errors before testing.', ok.errors);
    const id = await createRoom(db, { userId: user.id, gameId: v.game_id, versionId: v.id, isTest: true });
    if (v.status === 'DRAFT') await transitionVersion(db, v.id, 'TESTING', 'CREATOR', user.id);
    const snap = await hub.snapshot(id);
    return c.json({ room: snap }, 201);
  });

  // ---- analytics ----
  app.get('/creator/games/:id/analytics', async (c) => {
    const { creatorId } = await me(c);
    await ownedGame(creatorId, c.req.param('id'));
    const id = c.req.param('id');
    const s = (await db.query(
      `SELECT count(DISTINCT s.id)::int AS started, count(DISTINCT s.id) FILTER (WHERE s.status='COMPLETED')::int AS completed,
         count(DISTINCT s.id) FILTER (WHERE s.result->>'result'='WIN')::int AS wins, count(DISTINCT gp.user_id)::int AS players,
         count(DISTINCT gp.user_id) FILTER (WHERE NOT gp.is_host AND s.status='COMPLETED')::int AS guests
       FROM game_sessions s JOIN game_players gp ON gp.session_id=s.id WHERE s.game_id::text=$1 AND NOT s.is_test`, [id])).rows[0]!;
    const returning = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (SELECT gp.user_id FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id WHERE s.game_id::text=$1 AND NOT s.is_test GROUP BY gp.user_id HAVING count(DISTINCT s.started_at::date) >= 2) x`, [id])).rows[0]!.n;
    const ev = (await db.query<{ event: string; n: number }>(`SELECT event, count(*)::int AS n FROM analytics_events WHERE game_id::text=$1 GROUP BY event`, [id])).rows;
    const evt = (k: string) => ev.find((e) => e.event === k)?.n ?? 0;
    const daily = (await db.query(`SELECT to_char(s.started_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day, count(*)::int AS sessions FROM game_sessions s WHERE s.game_id::text=$1 AND NOT s.is_test AND s.started_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`, [id])).rows;
    const pts = (await estimatedPoints(db)).games.find((g) => g.gameId === id)?.points ?? 0;
    return c.json({
      totals: { sessions: s.started, completedSessions: s.completed, uniquePlayers: s.players, returningPlayers: returning, completionRate: s.started ? s.completed / s.started : null, winRate: s.completed ? s.wins / s.completed : null },
      invitations: { sent: evt('invite_sent'), accepted: evt('invite_accepted'), invitedPlayersCompleted: s.guests, conversionRate: evt('invite_sent') ? evt('invite_accepted') / evt('invite_sent') : null },
      funnel: { views: evt('game_view'), playClicks: evt('play_click'), roomsCreated: evt('room_created'), shares: evt('share') },
      feedback: { available: false, note: 'Player ratings are not collected yet.' },
      fundPointsThisMonth: pts, daily,
      glossary: { sessions: 'Every round started. One player can create many sessions.', uniquePlayers: 'Different people who played at least once.', returningPlayers: 'People who played on at least two different days.' },
    });
  });

  // ---- statements ----
  app.get('/creator/statements', async (c) => {
    const { creatorId } = await me(c);
    const r = await db.query(`SELECT st.id, p.period, st.points, st.payout_cents, st.status, st.dispute_note, st.calculation, p.simulated, p.fund_cents, p.total_points
      FROM creator_statements st JOIN creator_fund_periods p ON p.id=st.period_id WHERE st.creator_id=$1 ORDER BY p.period DESC`, [creatorId]);
    return c.json({ statements: r.rows.map((s) => ({ id: s.id, period: s.period, points: s.points, payoutCents: s.payout_cents, status: s.status, disputeNote: s.dispute_note, calculation: s.calculation, simulated: s.simulated, fundCents: s.fund_cents, totalPoints: s.total_points })) });
  });
  app.post('/creator/statements/:id/dispute', async (c) => {
    const { user, creatorId } = await me(c);
    const b = await parseBody(c, z.object({ note: z.string().trim().min(10).max(1000) }));
    const r = await db.query(`UPDATE creator_statements SET status='DISPUTED', dispute_note=$3 WHERE id::text=$1 AND creator_id=$2 AND status='ISSUED' RETURNING id`, [c.req.param('id'), creatorId, b.note]);
    if (!r.rows.length) throw new ApiError(409, 'NOT_DISPUTABLE', 'This statement cannot be disputed.');
    await audit(db, user.id, 'STATEMENT_DISPUTED', 'creator_statement', c.req.param('id'));
    return c.json({ ok: true });
  });

  // ---- Prompt Studio ----
  const useCounts = async () => new Map((await db.query<{ template_id: string; n: number }>(`SELECT template_id, count(*)::int AS n FROM prompt_generations WHERE ok AND template_id IS NOT NULL GROUP BY template_id`)).rows.map((r) => [r.template_id, r.n]));
  const maskTemplates = async (plan: 'FREE' | 'PREMIUM') => {
    const uses = await useCounts();
    return TEMPLATES.map((x) => {
      const locked = x.tier === 'PREMIUM' && !PLANS[plan].premiumTemplates;
      return { id: x.id, title: x.title, category: x.category, tier: x.tier, difficulty: x.difficulty, summary: x.summary, tags: x.tags, layout: x.layout, density: x.density, seconds: x.seconds ?? null, featured: x.featured, order: x.order, uses: uses.get(x.id) ?? 0, locked, prompt: locked ? null : x.prompt };
    });
  };
  const priceOf = async () => ((await db.query<{ value: number | null }>(`SELECT value FROM platform_config WHERE key='billing.premiumPriceCents'`)).rows[0]?.value ?? null);
  const plansInfo = () => ({ FREE: PLANS.FREE, PREMIUM: PLANS.PREMIUM });

  // Public: template gallery. Premium prompts are visible only to Premium creators.
  app.get('/prompt-templates', async (c) => {
    const u = c.get('user');
    let plan: 'FREE' | 'PREMIUM' = 'FREE';
    if (u) { const cr = (await db.query<{ id: string }>('SELECT id FROM creators WHERE user_id=$1', [u.id])).rows[0]; if (cr) plan = await planOf(db, cr.id); }
    return c.json({ templates: await maskTemplates(plan), plans: plansInfo(), billing: { mode: cfg.billingMode, priceCents: await priceOf() }, difficulties: (Object.keys(DIFFICULTY) as Difficulty[]).map((d) => ({ id: d, ...DIFFICULTY[d], allowed: difficultyAllowed(d, plan) })) });
  });

  app.get('/creator/studio', async (c) => {
    const { creatorId } = await me(c);
    const plan = await planOf(db, creatorId);
    return c.json({
      plan, limits: PLANS[plan], plans: plansInfo(), usage: await usageOf(db, creatorId, plan), subscription: await subscriptionOf(db, creatorId),
      templates: await maskTemplates(plan), difficulties: (Object.keys(DIFFICULTY) as Difficulty[]).map((d) => ({ id: d, ...DIFFICULTY[d], allowed: difficultyAllowed(d, plan) })),
      billing: { mode: cfg.billingMode, priceCents: await priceOf() },
      format: { name: 'Two-player cooperative getaway', note: 'Prompts shape the story, tone, difficulty and map. More game formats are planned.' },
    });
  });

  app.post('/creator/prompts/check', async (c) => {
    await me(c);
    const b = await parseBody(c, z.object({ prompt: z.string().max(5000) }));
    return c.json({ check: checkPrompt(b.prompt) });
  });

  app.post('/creator/ai/generate', async (c) => {
    const { user, creatorId } = await me(c);
    const b = await parseBody(c, z.object({ prompt: z.string().max(5000), difficulty: z.enum(['EASY', 'STANDARD', 'HARD', 'EXPERT']).default('STANDARD'), templateId: z.string().max(60).optional() }));
    const plan = await planOf(db, creatorId);
    const check = checkPrompt(b.prompt);
    if (!check.ok) throw new ApiError(422, 'PROMPT_INVALID', check.issues[0]!.message, check.issues);
    if (!difficultyAllowed(b.difficulty, plan)) throw new ApiError(402, 'PLAN_LIMIT', `${DIFFICULTY[b.difficulty].label} difficulty is part of the Premium plan.`, { upgrade: true });
    let tplTuning: { layout?: any; density?: number; seconds?: number } = {};
    if (b.templateId) {
      const tpl = templateById(b.templateId);
      if (!tpl) throw new ApiError(400, 'VALIDATION', 'Unknown template.');
      if (tpl.tier === 'PREMIUM' && !PLANS[plan].premiumTemplates) throw new ApiError(402, 'PLAN_LIMIT', 'That template is part of the Premium plan.', { upgrade: true });
      tplTuning = { layout: tpl.layout, density: tpl.density, seconds: tpl.seconds };
    }
    if (!aiLimit(user.id)) throw new ApiError(429, 'RATE_LIMITED', 'You are generating too quickly. Wait a minute and try again.');
    return withLock(`gen:${creatorId}`, async () => {
      const usage = await usageOf(db, creatorId, plan);
      if (usage.generationsLeft <= 0) throw new ApiError(402, 'PLAN_LIMIT', `You have used all ${usage.generationsLimit} generations for this month${plan === 'FREE' ? '. Upgrade to Premium for more' : ''}.`, { upgrade: plan === 'FREE', usage });
      let out;
      try { out = await generateSpec(llm, b.prompt, b.difficulty, tplTuning); }
      catch { throw new ApiError(503, 'AI_UNAVAILABLE', 'Generation is unavailable right now. Nothing was used from your quota. You can still build by hand.'); }
      // Only successful generations use quota.
      await db.query(`INSERT INTO prompt_generations (creator_id, template_id, difficulty, prompt, ok, provider, prompt_version, input_tokens, output_tokens, error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [creatorId, b.templateId ?? null, b.difficulty, check.ok ? b.prompt.slice(0, 1500) : '', out.ok, out.usage.provider, out.usage.promptVersion, out.usage.inputTokens, out.usage.outputTokens, out.ok ? null : (out.errors ?? []).join('; ').slice(0, 500)]);
      await track(db, 'ai_generation', user.id, null, { ...out.usage, ok: out.ok, difficulty: b.difficulty });
      if (!out.ok) throw new ApiError(422, 'AI_INVALID', 'The generated game did not pass validation. Nothing was used from your quota. Try rewording your idea.', out.errors);
      return c.json({ spec: out.spec, provider: out.usage.provider, validated: true, promptScore: check.score, usage: await usageOf(db, creatorId, plan) });
    });
  });

  // ---- subscription ----
  app.get('/creator/subscription', async (c) => {
    const { creatorId } = await me(c);
    const plan = await planOf(db, creatorId);
    return c.json({ plan, subscription: await subscriptionOf(db, creatorId), billing: { mode: cfg.billingMode, priceCents: await priceOf() }, usage: await usageOf(db, creatorId, plan), plans: plansInfo() });
  });
  app.post('/creator/subscription/upgrade', async (c) => {
    const { user, creatorId } = await me(c);
    if (cfg.billingMode !== 'test') throw new ApiError(409, 'BILLING_UNAVAILABLE', 'Premium billing is not open yet. No payment can be taken right now.');
    await db.query(`INSERT INTO creator_subscriptions (creator_id, plan, status, source, started_at, current_period_end, canceled_at) VALUES ($1,'PREMIUM','ACTIVE','TEST', now(), now() + interval '30 days', NULL)
      ON CONFLICT (creator_id) DO UPDATE SET plan='PREMIUM', status='ACTIVE', source='TEST', started_at=now(), current_period_end=now() + interval '30 days', canceled_at=NULL`, [creatorId]);
    await audit(db, user.id, 'SUBSCRIPTION_UPGRADED', 'creator', creatorId, { source: 'TEST', note: 'Test mode, no payment taken' });
    return c.json({ plan: await planOf(db, creatorId), subscription: await subscriptionOf(db, creatorId) });
  });
  app.post('/creator/subscription/cancel', async (c) => {
    const { user, creatorId } = await me(c);
    const r = await db.query(`UPDATE creator_subscriptions SET status='CANCELED', canceled_at=now(), current_period_end = COALESCE(current_period_end, now()) WHERE creator_id=$1 AND plan='PREMIUM' AND status='ACTIVE' RETURNING creator_id`, [creatorId]);
    if (!r.rows.length) throw new ApiError(409, 'NO_SUBSCRIPTION', 'You do not have an active Premium subscription.');
    await audit(db, user.id, 'SUBSCRIPTION_CANCELED', 'creator', creatorId);
    return c.json({ plan: await planOf(db, creatorId), subscription: await subscriptionOf(db, creatorId) });
  });
  return app;
}
