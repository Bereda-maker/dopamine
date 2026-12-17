import { Hono } from 'hono';
import { createLimiter, screenMessage } from '@dopamine/core';
import { viewFor, type GetawayState } from '@dopamine/game-runtime';
import { z } from 'zod';
import type { Config } from '../config.js';
import type { Db } from '../db.js';
import type { Hub } from '../hub.js';
import { ApiError, canonicalPair, need, needActive, needUnrestricted, notify, parseBody, track, type Env } from '../lib.js';
import { activeMembers, assertCanJoin, createRoom, loadRoom } from '../rooms.js';

const REJECT_TEXT: Record<string, string> = {
  EMPTY: 'Write a message first.', TOO_LONG: 'Messages can be up to 300 characters.', LINK: 'Links are not allowed in chat.',
  BLOCKED_TERM: 'That message was blocked by chat safety rules.', SPAM: 'That message looks like spam.',
};

export function roomRoutes(db: Db, hub: Hub, cfg: Config) {
  const app = new Hono<Env>();
  const chatLimit = createLimiter(15, 30_000);
  const inviteLimit = createLimiter(20, 60_000);

  const link = (code: string) => `${cfg.publicUrl}/join/${code}`;
  const isMember = async (roomId: string, userId: string) => (await activeMembers(db, roomId)).some((m) => m.user_id === userId);
  const requireMember = async (code: string, userId: string) => {
    const room = await loadRoom(db, code);
    if (!(await isMember(room.id, userId))) throw new ApiError(403, 'NOT_A_MEMBER', 'You are not in this room.');
    return room;
  };
  const requireHost = (room: { host_id: string }, userId: string) => {
    if (room.host_id !== userId) throw new ApiError(403, 'HOST_ONLY', 'Only the host can do that.');
  };

  // Public invite landing data (no sign-in needed).
  app.get('/invite/:code', async (c) => {
    let room;
    try { room = await loadRoom(db, c.req.param('code')); }
    catch (e) { if (e instanceof ApiError) return c.json({ invite: { valid: false, code: e.code, message: e.message } }, 200); throw e; }
    const g = (await db.query(`SELECT g.slug, g.title, g.tagline, g.accent_hue, cr.display_name AS creator_name, cr.handle FROM games g JOIN creators cr ON cr.id=g.creator_id WHERE g.id=$1`, [room.game_id])).rows[0];
    const host = (await db.query(`SELECT p.display_name, p.avatar_color, p.avatar_url FROM user_profiles p WHERE user_id=$1`, [room.host_id])).rows[0];
    const members = await activeMembers(db, room.id);
    const joinable = room.status === 'LOBBY' && members.length < room.max_players && !room.is_test;
    return c.json({ invite: {
      valid: true, code: room.code, joinable, status: room.status, seatsLeft: Math.max(0, room.max_players - members.length),
      reason: joinable ? null : room.is_test ? 'TEST_ROOM' : room.status !== 'LOBBY' ? 'ROOM_IN_PROGRESS' : 'ROOM_FULL',
      game: { slug: g.slug, title: g.title, tagline: g.tagline, accentHue: g.accent_hue, creatorName: g.creator_name, creatorHandle: g.handle },
      host: { displayName: host.display_name, avatarColor: host.avatar_color, avatarUrl: host.avatar_url },
    } });
  });

  app.post('/rooms', async (c) => {
    const u = needUnrestricted(c);
    const b = await parseBody(c, z.object({ gameSlug: z.string().max(80) }));
    const g = (await db.query<{ id: string; status: string; published_version_id: string }>('SELECT id, status, published_version_id FROM games WHERE slug=$1', [b.gameSlug])).rows[0];
    if (!g) throw new ApiError(404, 'GAME_NOT_FOUND', 'We could not find that game.');
    if (g.status !== 'PUBLISHED') throw new ApiError(410, 'GAME_UNAVAILABLE', 'This game is not available to play right now.');
    const id = await createRoom(db, { userId: u.id, gameId: g.id, versionId: g.published_version_id, isTest: false });
    const snap = await hub.snapshot(id);
    return c.json({ room: snap, inviteLink: link(snap!.code) }, 201);
  });

  app.get('/rooms/active', async (c) => {
    const u = need(c);
    const r = await db.query(`SELECT r.code, g.title, r.status FROM room_members m JOIN game_rooms r ON r.id=m.room_id JOIN games g ON g.id=r.game_id
      WHERE m.user_id=$1 AND m.left_at IS NULL AND r.status IN ('LOBBY','IN_GAME','FINISHED') AND r.expires_at > now() ORDER BY r.created_at DESC LIMIT 5`, [u.id]);
    return c.json({ rooms: r.rows });
  });

  app.get('/rooms/:code', async (c) => {
    const u = need(c);
    const room = await requireMember(c.req.param('code'), u.id);
    const snap = await hub.snapshot(room.id);
    const msgs = await db.query(
      `SELECT m.id, m.user_id, m.body, m.created_at, us.username, p.display_name, p.avatar_color, p.avatar_url FROM chat_messages m JOIN users us ON us.id=m.user_id JOIN user_profiles p ON p.user_id=us.id
       WHERE m.room_id=$1 AND NOT m.hidden AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=$2 AND b.blocked_id=m.user_id) ORDER BY m.id DESC LIMIT 50`, [room.id, u.id]);
    return c.json({
      room: snap, inviteLink: link(room.code),
      messages: msgs.rows.reverse().map((m) => ({ id: m.id, userId: m.user_id, username: m.username, displayName: m.display_name, avatarColor: m.avatar_color, avatarUrl: m.avatar_url, body: m.body, createdAt: m.created_at })),
    });
  });

  app.post('/rooms/:code/join', async (c) => {
    const u = needActive(c);
    const room = await loadRoom(db, c.req.param('code'));
    const owner = (await db.query<{ user_id: string }>('SELECT cr.user_id FROM games g JOIN creators cr ON cr.id=g.creator_id WHERE g.id=$1', [room.game_id])).rows[0]?.user_id === u.id;
    await assertCanJoin(db, room, u.id, owner || u.roles.includes('admin'));
    await db.query(
      `INSERT INTO room_members (room_id, user_id, ready) VALUES ($1,$2,false) ON CONFLICT (room_id, user_id) DO UPDATE SET left_at = NULL, ready = false`, [room.id, u.id]);
    await db.query(`UPDATE invitations SET status='ACCEPTED' WHERE room_id=$1 AND to_user=$2`, [room.id, u.id]);
    await db.query('UPDATE game_rooms SET last_activity_at = now() WHERE id=$1', [room.id]);
    if (!room.is_test) await track(db, 'invite_accepted', u.id, room.game_id, { code: room.code });
    await hub.roomChanged(room.id);
    return c.json({ room: await hub.snapshot(room.id) });
  });

  app.post('/rooms/:code/leave', async (c) => {
    const u = need(c);
    const room = await requireMember(c.req.param('code'), u.id);
    await hub.abandon(room.id);
    await db.query('UPDATE room_members SET left_at = now(), ready = false WHERE room_id=$1 AND user_id=$2', [room.id, u.id]);
    hub.dropUser(room.id, u.id, 'LEFT');
    const rest = await activeMembers(db, room.id);
    if (rest.length === 0) {
      await db.query(`UPDATE game_rooms SET status='CLOSED' WHERE id=$1`, [room.id]);
      await hub.closeRoom(room.id);
    } else if (room.host_id === u.id) {
      await db.query('UPDATE game_rooms SET host_id=$2 WHERE id=$1', [room.id, rest[0]!.user_id]);
      await db.query('UPDATE room_members SET ready=true WHERE room_id=$1 AND user_id=$2', [room.id, rest[0]!.user_id]);
    }
    await hub.roomChanged(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/ready', async (c) => {
    const u = needActive(c);
    const { ready } = await parseBody(c, z.object({ ready: z.boolean() }));
    const room = await requireMember(c.req.param('code'), u.id);
    if (room.status !== 'LOBBY') throw new ApiError(409, 'ROOM_NOT_IN_LOBBY', 'Ready status can only change in the lobby.');
    await db.query('UPDATE room_members SET ready=$3 WHERE room_id=$1 AND user_id=$2', [room.id, u.id, ready]);
    await hub.roomChanged(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/settings', async (c) => {
    const u = needActive(c);
    const b = await parseBody(c, z.object({ rolePreference: z.enum(['RANDOM', 'HOST_DRIVER', 'HOST_NAVIGATOR']) }));
    const room = await requireMember(c.req.param('code'), u.id);
    requireHost(room, u.id);
    if (room.status !== 'LOBBY') throw new ApiError(409, 'ROOM_NOT_IN_LOBBY', 'Settings can only change in the lobby.');
    await db.query('UPDATE game_rooms SET role_preference=$2 WHERE id=$1', [room.id, b.rolePreference]);
    await hub.roomChanged(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/start', async (c) => {
    const u = needActive(c);
    const room = await requireMember(c.req.param('code'), u.id);
    requireHost(room, u.id);
    const members = await activeMembers(db, room.id);
    if (members.length !== room.max_players) throw new ApiError(409, 'NEED_TWO_PLAYERS', 'Wait for your friend to join before starting.');
    if (members.some((m) => m.user_id !== room.host_id && !m.ready)) throw new ApiError(409, 'NOT_READY', 'Everyone needs to be ready.');
    const snapshot = await hub.snapshot(room.id);
    if (!snapshot || snapshot.members.some((m) => m.connection !== 'CONNECTED')) throw new ApiError(409, 'PLAYER_OFFLINE', 'A player is disconnected. Wait for them to reconnect.');
    const sessionId = await hub.startSession(room.id, u.id, room.spec, room.game_id, room.version_id, room.is_test);
    return c.json({ sessionId });
  });

  app.post('/rooms/:code/kick', async (c) => {
    const u = needActive(c);
    const { userId } = await parseBody(c, z.object({ userId: z.string().uuid() }));
    const room = await requireMember(c.req.param('code'), u.id);
    requireHost(room, u.id);
    if (userId === u.id) throw new ApiError(400, 'VALIDATION', 'Use Leave to exit your own room.');
    if (room.status === 'IN_GAME') throw new ApiError(409, 'ROOM_IN_PROGRESS', 'You cannot remove players during a round.');
    await db.query('UPDATE room_members SET left_at = now(), ready=false WHERE room_id=$1 AND user_id=$2 AND left_at IS NULL', [room.id, userId]);
    await db.query(`UPDATE invitations SET status='DECLINED' WHERE room_id=$1 AND to_user=$2`, [room.id, userId]);
    hub.dropUser(room.id, userId, 'KICKED');
    await hub.roomChanged(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/close', async (c) => {
    const u = needActive(c);
    const room = await requireMember(c.req.param('code'), u.id);
    requireHost(room, u.id);
    await db.query(`UPDATE game_rooms SET status='CLOSED' WHERE id=$1`, [room.id]);
    await hub.closeRoom(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/rematch', async (c) => {
    const u = needActive(c);
    const room = await requireMember(c.req.param('code'), u.id);
    if (room.status !== 'FINISHED') throw new ApiError(409, 'ROOM_NOT_FINISHED', 'A new round can start after the current one ends.');
    await db.query(`UPDATE game_rooms SET status='LOBBY', expires_at=$2, last_activity_at=now() WHERE id=$1`, [room.id, new Date(Date.now() + 2 * 3600_000)]);
    await db.query('UPDATE room_members SET ready = (user_id = $2) WHERE room_id=$1 AND left_at IS NULL', [room.id, room.host_id]);
    hub.forgetLive(room.id);
    await hub.roomChanged(room.id);
    return c.json({ ok: true });
  });

  app.post('/rooms/:code/invite', async (c) => {
    const u = needUnrestricted(c);
    const { username } = await parseBody(c, z.object({ username: z.string().max(20) }));
    if (!inviteLimit(u.id)) throw new ApiError(429, 'RATE_LIMITED', 'You are sending invitations too quickly.');
    const room = await requireMember(c.req.param('code'), u.id);
    if (room.status !== 'LOBBY') throw new ApiError(409, 'ROOM_NOT_IN_LOBBY', 'You can invite players while the room is in the lobby.');
    const t = (await db.query<{ id: string; invites: string | null }>(
      `SELECT us.id, s.settings->'privacy'->>'invitesFrom' AS invites FROM users us LEFT JOIN user_settings s ON s.user_id=us.id WHERE lower(us.username)=lower($1) AND us.status='ACTIVE'`, [username])).rows[0];
    if (!t || t.id === u.id) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'We could not find a player with that username.');
    const blocked = (await db.query('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)', [u.id, t.id])).rows.length > 0;
    if (blocked) throw new ApiError(404, 'PLAYER_NOT_FOUND', 'We could not find a player with that username.');
    const pref = t.invites ?? 'ANYONE';
    const [a, b] = canonicalPair(u.id, t.id);
    const friends = (await db.query(`SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2 AND status='ACCEPTED'`, [a, b])).rows.length > 0;
    if (pref === 'NOBODY' || (pref === 'FRIENDS' && !friends)) throw new ApiError(403, 'INVITES_OFF', 'That player is not accepting invitations from you.');
    await db.query(`INSERT INTO invitations (room_id, from_user, to_user) VALUES ($1,$2,$3) ON CONFLICT (room_id, to_user) DO UPDATE SET status='PENDING', created_at=now()`, [room.id, u.id, t.id]);
    await notify(db, t.id, 'ROOM_INVITATION', `${u.username} invited you to play ${room.title}`, 'Tap to join the room.', { code: room.code, gameSlug: room.slug, from: u.username });
    if (!room.is_test) await track(db, 'invite_sent', u.id, room.game_id, {});
    return c.json({ ok: true });
  });

  app.get('/invitations', async (c) => {
    const u = need(c);
    const r = await db.query(
      `SELECT i.id, i.created_at, r.code, g.title, us.username AS from_username, p.display_name AS from_name FROM invitations i JOIN game_rooms r ON r.id=i.room_id JOIN games g ON g.id=r.game_id
       JOIN users us ON us.id=i.from_user JOIN user_profiles p ON p.user_id=us.id WHERE i.to_user=$1 AND i.status='PENDING' AND r.status='LOBBY' AND r.expires_at > now() ORDER BY i.created_at DESC`, [u.id]);
    return c.json({ invitations: r.rows.map((i) => ({ id: i.id, code: i.code, gameTitle: i.title, from: { username: i.from_username, displayName: i.from_name }, createdAt: i.created_at })) });
  });
  app.post('/invitations/:id/decline', async (c) => {
    const u = needActive(c);
    await db.query(`UPDATE invitations SET status='DECLINED' WHERE id::text=$1 AND to_user=$2`, [c.req.param('id'), u.id]);
    return c.json({ ok: true });
  });

  // ---- chat ----
  app.post('/rooms/:code/messages', async (c) => {
    const u = needUnrestricted(c);
    const { body } = await parseBody(c, z.object({ body: z.string().max(2000) }));
    const room = await requireMember(c.req.param('code'), u.id);
    if (!chatLimit(u.id)) throw new ApiError(429, 'RATE_LIMITED', 'You are sending messages too quickly. Wait a moment.');
    const terms = (await db.query<{ value: string[] }>(`SELECT value FROM platform_config WHERE key='chat.blockedTerms'`)).rows[0]?.value;
    const s = screenMessage(body, terms);
    if (!s.ok) throw new ApiError(422, 'MESSAGE_REJECTED', REJECT_TEXT[s.reason ?? 'EMPTY']!, { reason: s.reason });
    const row = (await db.query<{ id: number; created_at: Date }>('INSERT INTO chat_messages (room_id, user_id, body) VALUES ($1,$2,$3) RETURNING id, created_at', [room.id, u.id, s.text])).rows[0]!;
    const p = (await db.query<{ display_name: string; avatar_color: string; avatar_url: string | null }>('SELECT display_name, avatar_color, avatar_url FROM user_profiles WHERE user_id=$1', [u.id])).rows[0]!;
    const msg = { id: row.id, userId: u.id, username: u.username, displayName: p.display_name, avatarColor: p.avatar_color, avatarUrl: p.avatar_url, body: s.text, createdAt: row.created_at };
    await hub.chatPosted(room.id, msg);
    return c.json({ message: msg }, 201);
  });

  // ---- results ----
  app.get('/sessions/:id', async (c) => {
    const u = need(c);
    const s = (await db.query<{ id: string; state: GetawayState; status: string; started_at: Date; ended_at: Date | null; slug: string; title: string; code: string; game_id: string; is_test: boolean }>(
      `SELECT s.id, s.state, s.status, s.started_at, s.ended_at, g.slug, g.title, r.code, s.game_id, s.is_test FROM game_sessions s JOIN games g ON g.id=s.game_id JOIN game_rooms r ON r.id=s.room_id
       WHERE s.id::text=$1 AND EXISTS (SELECT 1 FROM game_players gp WHERE gp.session_id=s.id AND gp.user_id=$2)`, [c.req.param('id'), u.id])).rows[0];
    if (!s) throw new ApiError(404, 'SESSION_NOT_FOUND', 'We could not find that round.');
    const players = (await db.query(`SELECT gp.user_id, gp.role, us.username, p.display_name, p.avatar_color, p.avatar_url FROM game_players gp JOIN users us ON us.id=gp.user_id JOIN user_profiles p ON p.user_id=us.id WHERE gp.session_id=$1`, [s.id])).rows;
    const ended = s.status !== 'IN_PROGRESS';
    const view = viewFor(s.state, u.id);
    return c.json({
      session: {
        id: s.id, status: s.status, roomCode: s.code, isTest: s.is_test, game: { slug: s.slug, title: s.title },
        durationMs: ended && s.ended_at ? new Date(s.ended_at).getTime() - new Date(s.started_at).getTime() : null,
        turnsUsed: s.state.history.length, outcome: ended ? s.state.outcome : null, simulated: true,
        players: players.map((p) => ({ userId: p.user_id, username: p.username, displayName: p.display_name, avatarColor: p.avatar_color, avatarUrl: p.avatar_url, role: ended || p.user_id === u.id ? p.role : null })),
        history: s.state.history, view,
      },
    });
  });
  return app;
}
