import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { createSession, hashPassword, SESSION_COOKIE, SESSION_DAYS, verifyPassword } from '../auth.js';
import type { Config } from '../config.js';
import type { Db } from '../db.js';
import { ApiError, audit, DEFAULT_SETTINGS, need, needActive, parseBody, type Env } from '../lib.js';
import { uploadProfileImage } from '../profile-images.js';

const username = z.string().regex(/^[a-zA-Z0-9_]{3,20}$/, '3-20 letters, numbers or underscores');
const password = z.string().min(10, 'Use at least 10 characters').max(128);
const visibility = z.enum(['PUBLIC', 'FRIENDS', 'PRIVATE']);

const settingsPatch = z.object({
  notifications: z.object({ invitations: z.boolean(), friendRequests: z.boolean(), creatorReleases: z.boolean(), emailProduct: z.boolean(), emailSecurity: z.boolean() }).partial().strict(),
  privacy: z.object({ friendDiscovery: z.boolean(), invitesFrom: z.enum(['ANYONE', 'FRIENDS', 'NOBODY']), personalizedRecommendations: z.boolean() }).partial().strict(),
  accessibility: z.object({ reducedMotion: z.enum(['SYSTEM', 'ON', 'OFF']), sound: z.boolean(), textSize: z.enum(['NORMAL', 'LARGE', 'XL']), captions: z.boolean(), theme: z.enum(['DARK', 'LIGHT', 'SYSTEM']) }).partial().strict(),
}).partial().strict();

export async function loadMe(db: Db, userId: string) {
  const u = (await db.query(
    `SELECT u.id, u.email, u.username, u.status, u.created_at, p.display_name, p.bio, p.avatar_color, p.avatar_url, p.profile_visibility, p.activity_visibility, s.settings
     FROM users u JOIN user_profiles p ON p.user_id = u.id LEFT JOIN user_settings s ON s.user_id = u.id WHERE u.id = $1`, [userId])).rows[0];
  const roles = (await db.query<{ role: string }>('SELECT role FROM user_roles WHERE user_id = $1', [userId])).rows.map((r) => r.role);
  const creator = (await db.query('SELECT id, handle, display_name FROM creators WHERE user_id = $1', [userId])).rows[0] ?? null;
  const unread = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId])).rows[0]!.n;
  return {
    id: u.id, email: u.email, username: u.username, status: u.status, createdAt: u.created_at,
    profile: { displayName: u.display_name, bio: u.bio, avatarColor: u.avatar_color, avatarUrl: u.avatar_url, profileVisibility: u.profile_visibility, activityVisibility: u.activity_visibility },
    settings: merge(DEFAULT_SETTINGS, u.settings ?? {}), roles, creator, unreadNotifications: unread,
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function merge(a: any, b: any): any {
  const out = { ...a };
  for (const k of Object.keys(b ?? {})) out[k] = typeof b[k] === 'object' && b[k] && !Array.isArray(b[k]) ? merge(a?.[k] ?? {}, b[k]) : b[k];
  return out;
}

export function authRoutes(db: Db, cfg: Config) {
  const app = new Hono<Env>();
  const setSession = (c: Parameters<typeof setCookie>[0], token: string) =>
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400, secure: cfg.cookieSecure });

  app.post('/auth/register', async (c) => {
    const b = await parseBody(c, z.object({
      email: z.string().email().max(254), username, password,
      displayName: z.string().trim().min(1).max(40).optional(),
      ageAttested: z.literal(true, { errorMap: () => ({ message: 'You must confirm you are 18 or older' }) }),
    }));
    const exists = await db.query('SELECT 1 FROM users WHERE lower(email)=lower($1) OR lower(username)=lower($2)', [b.email, b.username]);
    if (exists.rows.length) throw new ApiError(409, 'ACCOUNT_EXISTS', 'That email or username is already taken.');
    const hash = await hashPassword(b.password);
    const hue = Math.floor(Math.random() * 360);
    const id = await db.tx(async (t) => {
      const u = (await t.query<{ id: string }>('INSERT INTO users (email, password_hash, username, age_attested_at) VALUES ($1,$2,$3, now()) RETURNING id', [b.email, hash, b.username])).rows[0]!;
      await t.query('INSERT INTO user_profiles (user_id, display_name, avatar_color) VALUES ($1,$2,$3)', [u.id, b.displayName ?? b.username, `hsl(${hue} 80% 62%)`]);
      await t.query('INSERT INTO user_settings (user_id, settings) VALUES ($1, $2::jsonb)', [u.id, JSON.stringify({})]);
      await t.query(`INSERT INTO eligibility_records (user_id, kind, status) VALUES ($1,'AGE','UNVERIFIED'),($1,'IDENTITY','UNVERIFIED'),($1,'LOCATION','UNVERIFIED')`, [u.id]);
      return u.id;
    });
    const token = await createSession(db, id, c.req.header('user-agent'));
    setSession(c, token);
    return c.json({ token, me: await loadMe(db, id) }, 201);
  });

  app.post('/auth/login', async (c) => {
    const b = await parseBody(c, z.object({ email: z.string().max(254), password: z.string().max(128) }));
    const row = (await db.query<{ id: string; password_hash: string; status: string }>('SELECT id, password_hash, status FROM users WHERE lower(email) = lower($1)', [b.email])).rows[0];
    // Always run a hash comparison to keep timing similar for unknown emails.
    const ok = await verifyPassword(b.password, row?.password_hash ?? 'scrypt$00$00');
    if (!row || !ok || row.status === 'DELETED') throw new ApiError(401, 'BAD_CREDENTIALS', 'Email or password is incorrect.');
    const token = await createSession(db, row.id, c.req.header('user-agent'));
    setSession(c, token);
    return c.json({ token, me: await loadMe(db, row.id) });
  });

  app.post('/auth/logout', async (c) => {
    const u = need(c);
    await db.query('UPDATE auth_sessions SET revoked_at = now() WHERE id = $1', [u.sessionId]);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.get('/me', async (c) => c.json({ me: await loadMe(db, need(c).id) }));

  app.patch('/me/profile', async (c) => {
    const u = needActive(c);
    const b = await parseBody(c, z.object({
      displayName: z.string().trim().min(1).max(40), bio: z.string().max(280), avatarColor: z.string().regex(/^(#[0-9a-fA-F]{6}|hsl\(\d{1,3} \d{1,3}% \d{1,3}%\))$/),
      profileVisibility: visibility, activityVisibility: visibility,
    }).partial().strict());
    await db.query(
      `UPDATE user_profiles SET display_name = COALESCE($2, display_name), bio = COALESCE($3, bio), avatar_color = COALESCE($4, avatar_color),
       profile_visibility = COALESCE($5, profile_visibility), activity_visibility = COALESCE($6, activity_visibility) WHERE user_id = $1`,
      [u.id, b.displayName ?? null, b.bio ?? null, b.avatarColor ?? null, b.profileVisibility ?? null, b.activityVisibility ?? null]);
    return c.json({ me: await loadMe(db, u.id) });
  });

  app.post('/me/profile/avatar', async (c) => {
    const u = needActive(c);
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) throw new ApiError(400, 'IMAGE_REQUIRED', 'Choose a profile photo to upload.');
    const uploaded = await uploadProfileImage(cfg.profileImageStorage ?? { bucket: 'profile-images' }, u.id, file);
    await db.query('UPDATE user_profiles SET avatar_url=$2 WHERE user_id=$1', [u.id, uploaded.url]);
    return c.json({ avatarUrl: uploaded.url, me: await loadMe(db, u.id) });
  });

  app.patch('/me/settings', async (c) => {
    const u = needActive(c);
    const patch = await parseBody(c, settingsPatch);
    const cur = (await db.query<{ settings: object }>('SELECT settings FROM user_settings WHERE user_id = $1', [u.id])).rows[0]?.settings ?? {};
    await db.query(
      `INSERT INTO user_settings (user_id, settings) VALUES ($1, $2::jsonb) ON CONFLICT (user_id) DO UPDATE SET settings = EXCLUDED.settings`,
      [u.id, JSON.stringify(merge(cur, patch))]);
    return c.json({ me: await loadMe(db, u.id) });
  });

  app.post('/me/password', async (c) => {
    const u = needActive(c);
    const b = await parseBody(c, z.object({ current: z.string().max(128), next: password }));
    const row = (await db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [u.id])).rows[0]!;
    if (!(await verifyPassword(b.current, row.password_hash))) throw new ApiError(403, 'BAD_CREDENTIALS', 'Your current password is incorrect.');
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [u.id, await hashPassword(b.next)]);
    await db.query('UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL', [u.id, u.sessionId]);
    await db.query(`INSERT INTO notifications (user_id, type, title, body) VALUES ($1,'ACCOUNT_SECURITY','Password changed','Other devices were signed out.')`, [u.id]);
    return c.json({ ok: true });
  });

  app.get('/me/sessions', async (c) => {
    const u = need(c);
    const r = await db.query(`SELECT id, user_agent, created_at, last_seen_at FROM auth_sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC`, [u.id]);
    return c.json({ sessions: r.rows.map((s) => ({ ...s, current: s.id === u.sessionId })) });
  });
  app.delete('/me/sessions/:id', async (c) => {
    const u = need(c);
    await db.query('UPDATE auth_sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2', [c.req.param('id'), u.id]);
    return c.json({ ok: true });
  });

  app.delete('/me', async (c) => {
    const u = need(c);
    const b = await parseBody(c, z.object({ password: z.string().max(128) }));
    const row = (await db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [u.id])).rows[0]!;
    if (!(await verifyPassword(b.password, row.password_hash))) throw new ApiError(403, 'BAD_CREDENTIALS', 'Your password is incorrect.');
    await db.tx(async (t) => {
      const short = u.id.slice(0, 8);
      await t.query(`UPDATE users SET status='DELETED', email=$2, username=$3, password_hash='deleted' WHERE id=$1`, [u.id, `deleted-${short}@deleted.invalid`, `deleted_${short}`]);
      await t.query(`UPDATE user_profiles SET display_name='Deleted player', bio='', profile_visibility='PRIVATE', activity_visibility='PRIVATE' WHERE user_id=$1`, [u.id]);
      await t.query('UPDATE auth_sessions SET revoked_at = now() WHERE user_id=$1', [u.id]);
      await t.query('DELETE FROM follows WHERE user_id=$1', [u.id]);
      await t.query('DELETE FROM favorites WHERE user_id=$1', [u.id]);
      await t.query('DELETE FROM friendships WHERE user_a=$1 OR user_b=$1', [u.id]);
      await t.query('DELETE FROM notifications WHERE user_id=$1', [u.id]);
      await audit(t, u.id, 'ACCOUNT_DELETED', 'user', u.id);
    });
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });
  return app;
}
