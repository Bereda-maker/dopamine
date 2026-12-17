import { Hono } from 'hono';
import { z } from 'zod';
import { listPublished, toCard } from '../catalog.js';
import type { Db } from '../db.js';
import { ApiError, audit, canonicalPair, need, needActive, notify, parseBody, parseQuery, type Env } from '../lib.js';

export function socialRoutes(db: Db) {
  const app = new Hono<Env>();
  const uuid = z.string().uuid();

  // ---- favorites / saved ----
  for (const [path, kind] of [['favorite', 'FAVORITE'], ['save', 'SAVED']] as const) {
    app.post(`/games/:id/${path}`, async (c) => {
      const u = needActive(c);
      const id = uuid.safeParse(c.req.param('id'));
      if (!id.success) throw new ApiError(400, 'VALIDATION', 'Invalid game id.');
      const g = await db.query(`SELECT 1 FROM games WHERE id=$1 AND status='PUBLISHED'`, [id.data]);
      if (!g.rows.length) throw new ApiError(404, 'GAME_NOT_FOUND', 'We could not find that game.');
      await db.query('INSERT INTO favorites (user_id, game_id, kind) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [u.id, id.data, kind]);
      return c.json({ ok: true });
    });
    app.delete(`/games/:id/${path}`, async (c) => {
      const u = needActive(c);
      await db.query('DELETE FROM favorites WHERE user_id=$1 AND game_id=$2 AND kind=$3', [u.id, c.req.param('id'), kind]);
      return c.json({ ok: true });
    });
  }
  app.get('/me/library', async (c) => {
    const u = need(c);
    const { kind } = parseQuery(c, z.object({ kind: z.enum(['FAVORITE', 'SAVED']) }));
    const ids = new Set((await db.query<{ game_id: string }>('SELECT game_id FROM favorites WHERE user_id=$1 AND kind=$2 ORDER BY created_at DESC', [u.id, kind])).rows.map((r) => r.game_id));
    return c.json({ games: (await listPublished(db)).filter((g) => ids.has(g.id)).map(toCard) });
  });

  // ---- creators & follows ----
  app.get('/creators/:handle', async (c) => {
    const cr = (await db.query(`SELECT c.id, c.handle, c.display_name, c.bio, c.portfolio_url, c.avatar_color, u.avatar_url, c.created_at FROM creators c JOIN user_profiles u ON u.user_id=c.user_id WHERE lower(c.handle)=lower($1) AND c.status='ACTIVE'`, [c.req.param('handle')])).rows[0];
    if (!cr) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'We could not find that creator.');
    const followers = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM follows WHERE creator_id=$1', [cr.id])).rows[0]!.n;
    const u = c.get('user');
    const following = u ? (await db.query('SELECT 1 FROM follows WHERE user_id=$1 AND creator_id=$2', [u.id, cr.id])).rows.length > 0 : false;
    const games = (await listPublished(db)).filter((g) => g.creator.id === cr.id).sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()).map(toCard);
    return c.json({ creator: { id: cr.id, handle: cr.handle, displayName: cr.display_name, bio: cr.bio, portfolioUrl: cr.portfolio_url, avatarColor: cr.avatar_color, avatarUrl: cr.avatar_url, followers, joinedAt: cr.created_at }, games, following });
  });
  app.post('/creators/:id/follow', async (c) => {
    const u = needActive(c);
    const cr = (await db.query<{ user_id: string }>(`SELECT user_id FROM creators WHERE id=$1 AND status='ACTIVE'`, [c.req.param('id')])).rows[0];
    if (!cr) throw new ApiError(404, 'CREATOR_NOT_FOUND', 'We could not find that creator.');
    if (cr.user_id === u.id) throw new ApiError(400, 'VALIDATION', 'You cannot follow yourself.');
    await db.query('INSERT INTO follows (user_id, creator_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [u.id, c.req.param('id')]);
    return c.json({ ok: true });
  });
  app.delete('/creators/:id/follow', async (c) => {
    const u = needActive(c);
    await db.query('DELETE FROM follows WHERE user_id=$1 AND creator_id=$2', [u.id, c.req.param('id')]);
    return c.json({ ok: true });
  });
  app.get('/following', async (c) => {
    const u = need(c);
    const cr = (await db.query(`SELECT c.id, c.handle, c.display_name, c.avatar_color, u.avatar_url, c.bio FROM follows f JOIN creators c ON c.id=f.creator_id JOIN user_profiles u ON u.user_id=c.user_id WHERE f.user_id=$1 AND c.status='ACTIVE' ORDER BY f.created_at DESC`, [u.id])).rows;
    const ids = new Set(cr.map((x) => x.id));
    const games = (await listPublished(db)).filter((g) => ids.has(g.creator.id)).sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
    return c.json({
      creators: cr.map((x) => ({ id: x.id, handle: x.handle, displayName: x.display_name, avatarColor: x.avatar_color, avatarUrl: x.avatar_url, bio: x.bio, latest: games.find((g) => g.creator.id === x.id)?.title ?? null })),
      latestReleases: games.slice(0, 12).map(toCard),
    });
  });

  // ---- player profiles ----
  app.get('/players/:username', async (c) => {
    const viewer = c.get('user');
    const p = (await db.query(
      `SELECT u.id, u.username, u.created_at, p.display_name, p.bio, p.avatar_color, p.avatar_url, p.profile_visibility, p.activity_visibility FROM users u JOIN user_profiles p ON p.user_id=u.id
       WHERE lower(u.username)=lower($1) AND u.status <> 'DELETED'`, [c.req.param('username')])).rows[0];
    if (!p) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'We could not find that player.');
    const self = viewer?.id === p.id;
    const [a, b] = viewer ? canonicalPair(viewer.id, p.id) : ['', ''];
    const friend = viewer ? (await db.query(`SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2 AND status='ACCEPTED'`, [a, b])).rows.length > 0 : false;
    const can = (v: string) => self || v === 'PUBLIC' || (v === 'FRIENDS' && friend);
    if (!can(p.profile_visibility)) return c.json({ player: { id: p.id, username: p.username, displayName: p.display_name, avatarColor: p.avatar_color, avatarUrl: p.avatar_url, restricted: true } });
    const out: Record<string, unknown> = { id: p.id, username: p.username, displayName: p.display_name, bio: p.bio, avatarColor: p.avatar_color, avatarUrl: p.avatar_url, joinedAt: p.created_at, restricted: false, self, friend };
    if (can(p.activity_visibility)) {
      const pub = new Map((await listPublished(db)).map((g) => [g.id, g]));
      const recent = (await db.query<{ game_id: string; last: Date }>(
        `SELECT s.game_id, max(s.started_at) AS last FROM game_sessions s JOIN game_players gp ON gp.session_id=s.id WHERE gp.user_id=$1 AND NOT s.is_test GROUP BY s.game_id ORDER BY last DESC LIMIT 6`, [p.id])).rows;
      const favs = (await db.query<{ game_id: string }>(`SELECT game_id FROM favorites WHERE user_id=$1 AND kind='FAVORITE' ORDER BY created_at DESC LIMIT 6`, [p.id])).rows;
      const followed = (await db.query(`SELECT c.handle, c.display_name, c.avatar_color, up.avatar_url FROM follows f JOIN creators c ON c.id=f.creator_id JOIN user_profiles up ON up.user_id=c.user_id WHERE f.user_id=$1 ORDER BY f.created_at DESC LIMIT 8`, [p.id])).rows;
      const st = (await db.query(
        `SELECT count(*) FILTER (WHERE s.status='COMPLETED')::int AS completed, count(*) FILTER (WHERE s.result->>'result'='WIN')::int AS wins,
           count(DISTINCT gp.role)::int AS roles, count(*) FILTER (WHERE gp.is_host AND EXISTS (SELECT 1 FROM game_players o WHERE o.session_id=s.id AND NOT o.is_host) AND s.status='COMPLETED')::int AS hosted
         FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id WHERE gp.user_id=$1 AND NOT s.is_test`, [p.id])).rows[0]!;
      out.activity = {
        recentlyPlayed: recent.filter((r) => pub.has(r.game_id)).map((r) => ({ game: toCard(pub.get(r.game_id)!), lastPlayedAt: r.last })),
        favorites: favs.filter((r) => pub.has(r.game_id)).map((r) => toCard(pub.get(r.game_id)!)),
        followedCreators: followed.map((f) => ({ handle: f.handle, displayName: f.display_name, avatarColor: f.avatar_color, avatarUrl: f.avatar_url })),
        stats: { completedRounds: st.completed, wins: st.wins },
        achievements: [
          { id: 'first-escape', title: 'First escape', description: 'Won a round.', earned: st.wins >= 1 },
          { id: 'regular', title: 'Regular', description: 'Completed 5 rounds.', earned: st.completed >= 5 },
          { id: 'both-seats', title: 'Both seats', description: 'Played as driver and navigator.', earned: st.roles >= 2 },
          { id: 'recruiter', title: 'Recruiter', description: 'Hosted a finished round with a friend.', earned: st.hosted >= 1 },
        ],
      };
    } else out.activity = null;
    return c.json({ player: out });
  });

  // ---- friends ----
  app.get('/friends', async (c) => {
    const u = need(c);
    const r = await db.query(
      `SELECT f.status, f.requested_by, o.id, o.username, p.display_name, p.avatar_color, p.avatar_url FROM friendships f
       JOIN users o ON o.id = CASE WHEN f.user_a=$1 THEN f.user_b ELSE f.user_a END JOIN user_profiles p ON p.user_id=o.id
       WHERE (f.user_a=$1 OR f.user_b=$1) AND o.status <> 'DELETED' ORDER BY p.display_name`, [u.id]);
    const row = (x: any) => ({ id: x.id, username: x.username, displayName: x.display_name, avatarColor: x.avatar_color, avatarUrl: x.avatar_url });
    return c.json({
      friends: r.rows.filter((x) => x.status === 'ACCEPTED').map(row),
      incoming: r.rows.filter((x) => x.status === 'PENDING' && x.requested_by !== u.id).map(row),
      outgoing: r.rows.filter((x) => x.status === 'PENDING' && x.requested_by === u.id).map(row),
    });
  });
  app.post('/friends/request', async (c) => {
    const u = needActive(c);
    const { username } = await parseBody(c, z.object({ username: z.string().max(20) }));
    const t = (await db.query<{ id: string; fd: boolean | null }>(
      `SELECT u.id, (s.settings->'privacy'->>'friendDiscovery')::boolean AS fd FROM users u LEFT JOIN user_settings s ON s.user_id=u.id WHERE lower(u.username)=lower($1) AND u.status='ACTIVE'`, [username])).rows[0];
    if (!t || t.fd === false) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'No player with that username can receive requests.');
    if (t.id === u.id) throw new ApiError(400, 'VALIDATION', 'You cannot add yourself.');
    if ((await db.query('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)', [u.id, t.id])).rows.length) {
      throw new ApiError(404, 'PLAYER_NOT_FOUND', 'No player with that username can receive requests.');
    }
    const [a, b] = canonicalPair(u.id, t.id);
    const ex = (await db.query<{ status: string; requested_by: string }>('SELECT status, requested_by FROM friendships WHERE user_a=$1 AND user_b=$2', [a, b])).rows[0];
    if (ex?.status === 'ACCEPTED') throw new ApiError(409, 'ALREADY_FRIENDS', 'You are already friends.');
    if (ex && ex.requested_by !== u.id) { // they already asked us: accept
      await db.query(`UPDATE friendships SET status='ACCEPTED' WHERE user_a=$1 AND user_b=$2`, [a, b]);
      return c.json({ status: 'ACCEPTED' });
    }
    if (!ex) {
      await db.query('INSERT INTO friendships (user_a, user_b, requested_by) VALUES ($1,$2,$3)', [a, b, u.id]);
      await notify(db, t.id, 'FRIEND_REQUEST', `${u.username} sent you a friend request`, '', { from: u.username });
    }
    return c.json({ status: 'PENDING' }, 201);
  });
  app.post('/friends/:userId/accept', async (c) => {
    const u = needActive(c);
    const [a, b] = canonicalPair(u.id, c.req.param('userId'));
    const r = await db.query(`UPDATE friendships SET status='ACCEPTED' WHERE user_a=$1 AND user_b=$2 AND status='PENDING' AND requested_by <> $3 RETURNING requested_by`, [a, b, u.id]);
    if (!r.rows.length) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'That friend request no longer exists.');
    await notify(db, (r.rows[0] as { requested_by: string }).requested_by, 'FRIEND_ACCEPTED', `${u.username} accepted your friend request`);
    return c.json({ ok: true });
  });
  app.delete('/friends/:userId', async (c) => {
    const u = needActive(c);
    const [a, b] = canonicalPair(u.id, c.req.param('userId'));
    await db.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2', [a, b]);
    return c.json({ ok: true });
  });

  // ---- blocks ----
  app.get('/blocks', async (c) => {
    const u = need(c);
    const r = await db.query(`SELECT o.id, o.username, p.display_name FROM blocks b JOIN users o ON o.id=b.blocked_id JOIN user_profiles p ON p.user_id=o.id WHERE b.blocker_id=$1`, [u.id]);
    return c.json({ blocked: r.rows.map((x) => ({ id: x.id, username: x.username, displayName: x.display_name })) });
  });
  app.post('/blocks', async (c) => {
    const u = needActive(c);
    const { userId } = await parseBody(c, z.object({ userId: uuid }));
    if (userId === u.id) throw new ApiError(400, 'VALIDATION', 'You cannot block yourself.');
    if (!(await db.query('SELECT 1 FROM users WHERE id=$1', [userId])).rows.length) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'We could not find that player.');
    const [a, b] = canonicalPair(u.id, userId);
    await db.tx(async (t) => {
      await t.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [u.id, userId]);
      await t.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2', [a, b]);
    });
    return c.json({ ok: true });
  });
  app.delete('/blocks/:userId', async (c) => {
    const u = needActive(c);
    await db.query('DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2', [u.id, c.req.param('userId')]);
    return c.json({ ok: true });
  });

  // ---- reports ----
  app.post('/reports', async (c) => {
    const u = needActive(c);
    const b = await parseBody(c, z.object({
      targetType: z.enum(['USER', 'GAME', 'CHAT_MESSAGE']), targetId: z.string().min(1).max(64),
      reason: z.enum(['HARASSMENT', 'CHEATING', 'INAPPROPRIATE', 'SPAM', 'BROKEN_GAME', 'OTHER']), details: z.string().max(500).default(''),
    }));
    let snapshot: Record<string, unknown> = {};
    if (b.targetType === 'USER') {
      const t = (await db.query<{ username: string }>('SELECT username FROM users WHERE id::text=$1', [b.targetId])).rows[0];
      if (!t) throw new ApiError(404, 'NOT_FOUND', 'We could not find that player.');
      snapshot = { username: t.username };
    } else if (b.targetType === 'GAME') {
      const t = (await db.query<{ title: string }>('SELECT title FROM games WHERE id::text=$1', [b.targetId])).rows[0];
      if (!t) throw new ApiError(404, 'NOT_FOUND', 'We could not find that game.');
      snapshot = { title: t.title };
    } else {
      const m = (await db.query(
        `SELECT m.id, m.body, m.user_id, u.username, r.code FROM chat_messages m JOIN game_rooms r ON r.id=m.room_id JOIN users u ON u.id=m.user_id
         WHERE m.id::text=$1 AND EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id=m.room_id AND rm.user_id=$2)`, [b.targetId, u.id])).rows[0];
      if (!m) throw new ApiError(404, 'NOT_FOUND', 'We could not find that message.');
      snapshot = { body: m.body, authorId: m.user_id, authorUsername: m.username, roomCode: m.code };
    }
    const dup = await db.query(`SELECT 1 FROM player_reports WHERE reporter_id=$1 AND target_type=$2 AND target_id=$3 AND status='OPEN'`, [u.id, b.targetType, b.targetId]);
    if (dup.rows.length) return c.json({ ok: true, duplicate: true });
    await db.query('INSERT INTO player_reports (reporter_id, target_type, target_id, reason, details, snapshot) VALUES ($1,$2,$3,$4,$5,$6::jsonb)', [u.id, b.targetType, b.targetId, b.reason, b.details, JSON.stringify(snapshot)]);
    return c.json({ ok: true }, 201);
  });

  // ---- notifications ----
  app.get('/notifications', async (c) => {
    const u = need(c);
    const r = await db.query('SELECT id, type, title, body, data, read_at, created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50', [u.id]);
    return c.json({ notifications: r.rows.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, data: n.data, read: !!n.read_at, createdAt: n.created_at })), unread: r.rows.filter((n) => !n.read_at).length });
  });
  app.post('/notifications/read-all', async (c) => {
    const u = need(c);
    await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [u.id]);
    return c.json({ ok: true });
  });
  app.post('/notifications/:id/read', async (c) => {
    const u = need(c);
    await db.query('UPDATE notifications SET read_at=now() WHERE id::text=$1 AND user_id=$2 AND read_at IS NULL', [c.req.param('id'), u.id]);
    return c.json({ ok: true });
  });

  // ---- moderation: my history and appeals ----
  app.get('/me/moderation', async (c) => {
    const u = need(c);
    const actions = (await db.query(`SELECT id, action, reason, created_at FROM moderation_actions WHERE target_user_id=$1 ORDER BY created_at DESC`, [u.id])).rows;
    const appeals = (await db.query(`SELECT id, moderation_action_id, message, status, decision_note, created_at FROM appeals WHERE user_id=$1 ORDER BY created_at DESC`, [u.id])).rows;
    return c.json({ actions, appeals, status: u.status });
  });
  app.post('/appeals', async (c) => {
    const u = need(c);
    const b = await parseBody(c, z.object({ moderationActionId: uuid.optional(), message: z.string().trim().min(10).max(1000) }));
    const open = await db.query(`SELECT 1 FROM appeals WHERE user_id=$1 AND status='OPEN'`, [u.id]);
    if (open.rows.length) throw new ApiError(409, 'APPEAL_OPEN', 'You already have an appeal under review.');
    await db.query('INSERT INTO appeals (user_id, moderation_action_id, message) VALUES ($1,$2,$3)', [u.id, b.moderationActionId ?? null, b.message]);
    await audit(db, u.id, 'APPEAL_FILED', 'user', u.id);
    return c.json({ ok: true }, 201);
  });
  return app;
}
