import { beforeAll, describe, expect, it } from 'vitest';
import { MAPS } from '@dopamine/game-runtime';
import { boot, FakeClient, makeSpec, playToWin, startRound, type Ctx } from './helpers';

let ctx: Ctx;
beforeAll(async () => { ctx = await boot(); }, 60_000);

describe('auth & accounts', () => {
  it('requires the 18+ confirmation and validates input', async () => {
    const r = await ctx.api('POST', '/auth/register', { email: 'a@b.co', username: 'noage', password: 'long-enough-pass', ageAttested: false });
    expect(r.status).toBe(400);
    const w = await ctx.api('POST', '/auth/register', { email: 'a@b.co', username: 'x', password: 'short', ageAttested: true });
    expect(w.status).toBe(400);
  });
  it('registers, rejects duplicates, logs in and out', async () => {
    const u = await ctx.register('auth');
    expect((await ctx.api('GET', '/me', undefined, u.token)).body.me.username).toBe(u.username);
    const dup = await ctx.api('POST', '/auth/register', { email: `${u.username}@test.dev`, username: 'other_name', password: 'correct-horse-battery', ageAttested: true });
    expect(dup.status).toBe(409);
    expect((await ctx.api('POST', '/auth/login', { email: `${u.username}@test.dev`, password: 'wrong-password-x' })).status).toBe(401);
    const t2 = await ctx.login(`${u.username}@test.dev`, 'correct-horse-battery');
    expect((await ctx.api('POST', '/auth/logout', undefined, t2)).status).toBe(200);
    expect((await ctx.api('GET', '/me', undefined, t2)).status).toBe(401);
    expect((await ctx.api('GET', '/me', undefined, u.token)).status).toBe(200);
  });
  it('never exposes password hashes', async () => {
    const u = await ctx.register('leak');
    expect(JSON.stringify((await ctx.api('GET', '/me', undefined, u.token)).body)).not.toMatch(/scrypt|password_hash/);
  });
  it('changing password signs out other sessions; deleting the account anonymises it', async () => {
    const u = await ctx.register('pw');
    const other = await ctx.login(`${u.username}@test.dev`, 'correct-horse-battery');
    expect((await ctx.api('POST', '/me/password', { current: 'correct-horse-battery', next: 'brand-new-password-9' }, u.token)).status).toBe(200);
    expect((await ctx.api('GET', '/me', undefined, other)).status).toBe(401);
    expect((await ctx.api('DELETE', '/me', { password: 'wrong' }, u.token)).status).toBe(403);
    expect((await ctx.api('DELETE', '/me', { password: 'brand-new-password-9' }, u.token)).status).toBe(200);
    expect((await ctx.api('GET', '/me', undefined, u.token)).status).toBe(401);
    expect((await ctx.api('GET', `/players/${u.username}`)).status).toBe(404);
  });
  it('profile and settings updates persist, with validation', async () => {
    const u = await ctx.register('prof');
    const r = await ctx.api('PATCH', '/me/profile', { displayName: 'Cool Name', bio: 'hi', activityVisibility: 'PRIVATE' }, u.token);
    expect(r.body.me.profile).toMatchObject({ displayName: 'Cool Name', activityVisibility: 'PRIVATE' });
    expect((await ctx.api('PATCH', '/me/profile', { avatarColor: 'url(javascript:1)' }, u.token)).status).toBe(400);
    const s = await ctx.api('PATCH', '/me/settings', { accessibility: { reducedMotion: 'ON' } }, u.token);
    expect(s.body.me.settings.accessibility).toMatchObject({ reducedMotion: 'ON', sound: true });
  });
  it('blocks cross-site mutating requests', async () => {
    const r = await ctx.api('POST', '/auth/login', { email: 'x@y.co', password: 'abcdefghij' }, undefined, { origin: 'https://evil.example', host: 'localhost:8787' });
    expect(r.status).toBe(403);
  });
});

describe('catalog', () => {
  it('lists seeded games, searches, filters and reports categories with content only', async () => {
    const all = await ctx.api('GET', '/games');
    expect(all.body.total).toBeGreaterThanOrEqual(3);
    expect((await ctx.api('GET', '/games?q=harbor')).body.games.map((g: any) => g.slug)).toEqual(['harbor-loop']);
    expect((await ctx.api('GET', '/games?q=nova')).body.games.length).toBe(2);
    expect((await ctx.api('GET', '/games?q=zzzz')).body.total).toBe(0);
    expect((await ctx.api('GET', '/games?players=3')).body.total).toBe(0);
    expect((await ctx.api('GET', '/games?sort=newest&limit=1')).body.games.length).toBe(1);
    const cats = (await ctx.api('GET', '/categories')).body.categories.map((c: any) => c.name);
    expect(cats).toContain('Cooperation');
    expect(cats).not.toContain('Strategy');
  });
  it('game detail states there is no prize, and never fabricates social proof', async () => {
    const d = (await ctx.api('GET', '/games/getaway-plan')).body.game;
    expect(d.conditions.prize.status).toBe('UNAVAILABLE');
    expect(d.social.completedSessions).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(d)).not.toContain('"map"'); // the map is a secret
    expect((await ctx.api('GET', '/games/nope')).status).toBe(404);
  });
  it('home feed works signed out and signed in', async () => {
    const h = (await ctx.api('GET', '/home')).body;
    expect(h.featured).toBeTruthy(); expect(h.continuePlaying).toEqual([]);
    const u = await ctx.register('home');
    expect((await ctx.api('GET', '/home', undefined, u.token)).status).toBe(200);
  });
  it('follow, favorite, save and the following feed', async () => {
    const u = await ctx.register('fan');
    const g = (await ctx.api('GET', '/games/harbor-loop', undefined, u.token)).body;
    expect((await ctx.api('POST', `/creators/${g.game.creator.id}/follow`, undefined, u.token)).status).toBe(200);
    expect((await ctx.api('POST', `/games/${g.game.id}/favorite`, undefined, u.token)).status).toBe(200);
    expect((await ctx.api('POST', `/games/${g.game.id}/save`, undefined, u.token)).status).toBe(200);
    expect((await ctx.api('GET', '/games/harbor-loop', undefined, u.token)).body.viewer).toEqual({ following: true, favorite: true, saved: true });
    const f = (await ctx.api('GET', '/following', undefined, u.token)).body;
    expect(f.creators.length).toBe(1); expect(f.latestReleases.length).toBe(2);
    expect((await ctx.api('GET', '/me/library?kind=SAVED', undefined, u.token)).body.games.length).toBe(1);
    await ctx.api('DELETE', `/creators/${g.game.creator.id}/follow`, undefined, u.token);
    expect((await ctx.api('GET', '/following', undefined, u.token)).body.creators).toEqual([]);
  });
  it('unpublished games are not discoverable', async () => {
    const [sacha] = (await ctx.db.query(`SELECT id FROM creators WHERE handle='sacha'`)).rows;
    await ctx.db.query(`INSERT INTO games (creator_id, slug, title, status) VALUES ($1,'secret-draft','Secret','DRAFT')`, [sacha.id]);
    expect((await ctx.api('GET', '/games/secret-draft')).status).toBe(410);
    expect((await ctx.api('GET', '/games?q=secret')).body.total).toBe(0);
  });
});

describe('the core journey: invite a friend, play a synchronized round, see the result', () => {
  it('works end to end with server authority and hidden information', async () => {
    const alice = await ctx.register('alice'); const bob = await ctx.register('bob');
    const created = await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, alice.token);
    expect(created.status).toBe(201);
    const code = created.body.room.code as string;
    expect(created.body.inviteLink).toBe(`http://localhost:8787/join/${code}`);

    const landing = (await ctx.api('GET', `/invite/${code}`)).body.invite; // anonymous
    expect(landing).toMatchObject({ valid: true, joinable: true, seatsLeft: 1 });
    expect(landing.game.title).toBe('Getaway Plan');

    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, alice.token)).body.error.code).toBe('NEED_TWO_PLAYERS');
    expect((await ctx.api('POST', `/rooms/${code}/join`, undefined, bob.token)).status).toBe(200);
    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, alice.token)).body.error.code).toBe('NOT_READY');
    expect((await ctx.api('POST', `/rooms/${code}/ready`, { ready: true }, bob.token)).status).toBe(200);
    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, alice.token)).body.error.code).toBe('PLAYER_OFFLINE');
    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, bob.token)).body.error.code).toBe('HOST_ONLY');

    const roomId = created.body.room.id;
    const ac = new FakeClient(); const bc = new FakeClient();
    await ctx.hub.connect(roomId, alice.id, ac); await ctx.hub.connect(roomId, bob.id, bc);
    expect(ac.last('room').room.members.map((m: any) => m.lobbyStatus)).toEqual(['READY', 'READY']);
    const full = await ctx.api('POST', `/rooms/${code}/join`, undefined, (await ctx.register('carol')).token);
    expect(full.body.error.code).toBe('ROOM_FULL');

    const start = await ctx.api('POST', `/rooms/${code}/start`, undefined, alice.token);
    expect(start.status).toBe(200);
    const av = ac.last('game').view; const bv = bc.last('game').view;
    expect([av.role, bv.role].sort()).toEqual(['DRIVER', 'NAVIGATOR']);
    const driverView = av.role === 'DRIVER' ? av : bv;
    expect(JSON.stringify(driverView)).not.toMatch(/barriers|"map"|carNode/);

    const { plan, navigatorId, driverId } = await playToWin(ctx, { roomId, hc: ac, gc: bc }, alice, bob);
    expect(plan).toHaveLength(3);
    const end = ac.last('game').view;
    expect(end.phase).toBe('COMPLETED');
    expect(end.outcome).toMatchObject({ result: 'WIN', simulated: true, prize: null });
    expect(end.reveal.map.id).toBeTruthy();

    // a navigator cannot drive, even after the fact
    await ctx.hub.handleAction(roomId, navigatorId, { type: 'MOVE', actionId: 'z1', direction: 'N' });
    expect((navigatorId === alice.id ? ac : bc).last('rejected').code).toBe('SESSION_NOT_ACTIVE');

    const res = await ctx.api('GET', `/sessions/${start.body.sessionId}`, undefined, bob.token);
    expect(res.body.session).toMatchObject({ status: 'COMPLETED', simulated: true, turnsUsed: 3 });
    expect(res.body.session.outcome).toMatchObject({ result: 'WIN', prize: null });
    expect((await ctx.api('GET', `/sessions/${start.body.sessionId}`, undefined, (await ctx.register('eve')).token)).status).toBe(404);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM game_events WHERE session_id=$1`, [start.body.sessionId])).rows[0].n).toBeGreaterThanOrEqual(4);

    // replay: room goes back to the lobby and a second round starts
    expect((await ctx.api('POST', `/rooms/${code}/rematch`, undefined, bob.token)).status).toBe(200);
    expect(ac.last('room').room.status).toBe('LOBBY');
    await ctx.api('POST', `/rooms/${code}/ready`, { ready: true }, bob.token);
    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, alice.token)).status).toBe(200);
    void driverId;
    // played games show up for the player
    expect((await ctx.api('GET', '/home', undefined, alice.token)).body.continuePlaying[0].game.slug).toBe('getaway-plan');
    expect((await ctx.api('GET', '/games/getaway-plan')).body.game.social.distinctPlayers).toBeGreaterThanOrEqual(2);
  });

  it('times out turns, pauses on disconnect, resumes on reconnect and abandons after the grace period', async () => {
    const a = await ctx.register('ta'); const b = await ctx.register('tb');
    const r = await startRound(ctx, a, b);
    ctx.clock.t += 31_000; await ctx.hub.tickAll();
    expect(r.hc.last('game').view.turn).toBe(2);
    await ctx.hub.disconnect(r.roomId, b.id, r.gc);
    expect(r.hc.last('game').view.paused).toBe(true);
    ctx.clock.t += 200_000; await ctx.hub.tickAll();
    expect(r.hc.last('game').view.outcome.reason).toBe('PLAYER_DISCONNECTED');
    const snap = await ctx.hub.snapshot(r.roomId);
    expect(snap?.status).toBe('FINISHED');
    // reconnect during a live pause resumes the clock
    const c = await ctx.register('tc'); const d = await ctx.register('td');
    const r2 = await startRound(ctx, c, d);
    await ctx.hub.disconnect(r2.roomId, d.id, r2.gc);
    const before = r2.hc.last('game').view.turnDeadline;
    ctx.clock.t += 20_000;
    const gc2 = new FakeClient(); await ctx.hub.connect(r2.roomId, d.id, gc2);
    expect(r2.hc.last('game').view.paused).toBe(false);
    expect(r2.hc.last('game').view.turnDeadline).toBe(before + 20_000);
    expect(gc2.last('game').view).toBeTruthy();
  });

  it('leaving mid-round abandons it; the host role transfers; an empty room closes', async () => {
    const a = await ctx.register('la'); const b = await ctx.register('lb');
    const r = await startRound(ctx, a, b);
    expect((await ctx.api('POST', `/rooms/${r.code}/leave`, undefined, a.token)).status).toBe(200);
    expect(r.gc.last('game').view.outcome.result).toBe('ABANDONED');
    expect((await ctx.hub.snapshot(r.roomId))!.hostId).toBe(b.id);
    await ctx.api('POST', `/rooms/${r.code}/leave`, undefined, b.token);
    expect((await ctx.api('GET', `/invite/${r.code}`)).body.invite).toMatchObject({ valid: false, code: 'ROOM_CLOSED' });
  });

  it('handles invalid, expired, closed and blocked-join cases with useful errors', async () => {
    const a = await ctx.register('ea'); const b = await ctx.register('eb');
    expect((await ctx.api('GET', '/invite/ZZZZZZ')).body.invite).toMatchObject({ valid: false, code: 'ROOM_NOT_FOUND' });
    expect((await ctx.api('GET', '/invite/bad')).body.invite.valid).toBe(false);
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'harbor-loop' }, a.token)).body.room;
    await ctx.api('POST', '/blocks', { userId: a.id }, b.token);
    expect((await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token)).body.error.code).toBe('CANNOT_JOIN');
    await ctx.api('DELETE', `/blocks/${a.id}`, undefined, b.token);
    await ctx.db.query(`UPDATE game_rooms SET expires_at = now() - interval '1 minute' WHERE code=$1`, [room.code]);
    expect((await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token)).body.error.code).toBe('ROOM_EXPIRED');
    const room2 = (await ctx.api('POST', '/rooms', { gameSlug: 'harbor-loop' }, a.token)).body.room;
    await ctx.api('POST', `/rooms/${room2.code}/close`, undefined, a.token);
    expect((await ctx.api('POST', `/rooms/${room2.code}/join`, undefined, b.token)).body.error.code).toBe('ROOM_CLOSED');
  });

  it('host controls: settings, kick, and role preference', async () => {
    const a = await ctx.register('ha'); const b = await ctx.register('hb');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'old-town-run' }, a.token)).body.room;
    await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token);
    expect((await ctx.api('POST', `/rooms/${room.code}/settings`, { rolePreference: 'HOST_DRIVER' }, b.token)).status).toBe(403);
    expect((await ctx.api('POST', `/rooms/${room.code}/settings`, { rolePreference: 'HOST_DRIVER' }, a.token)).status).toBe(200);
    expect((await ctx.api('POST', `/rooms/${room.code}/kick`, { userId: b.id }, b.token)).status).toBe(403);
    expect((await ctx.api('POST', `/rooms/${room.code}/kick`, { userId: b.id }, a.token)).status).toBe(200);
    expect((await ctx.api('GET', `/rooms/${room.code}`, undefined, b.token)).status).toBe(403);
    await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token);
    await ctx.api('POST', `/rooms/${room.code}/ready`, { ready: true }, b.token);
    const ac = new FakeClient(), bc = new FakeClient();
    await ctx.hub.connect(room.id, a.id, ac); await ctx.hub.connect(room.id, b.id, bc);
    await ctx.api('POST', `/rooms/${room.code}/start`, undefined, a.token);
    expect(ac.last('game').view.role).toBe('DRIVER');
  });
});

describe('invitations and friends', () => {
  it('sends invitations and notifications; respects privacy and notification settings', async () => {
    const a = await ctx.register('ia'); const b = await ctx.register('ib'); const c = await ctx.register('ic');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, a.token)).body.room;
    expect((await ctx.api('POST', `/rooms/${room.code}/invite`, { username: b.username }, a.token)).status).toBe(200);
    const inv = (await ctx.api('GET', '/invitations', undefined, b.token)).body.invitations;
    expect(inv[0]).toMatchObject({ code: room.code, gameTitle: 'Getaway Plan' });
    const n = (await ctx.api('GET', '/notifications', undefined, b.token)).body;
    expect(n.unread).toBe(1); expect(n.notifications[0].type).toBe('ROOM_INVITATION');
    await ctx.api('POST', `/notifications/${n.notifications[0].id}/read`, undefined, b.token);
    expect((await ctx.api('GET', '/notifications', undefined, b.token)).body.unread).toBe(0);
    // c turns invitations off for non-friends
    await ctx.api('PATCH', '/me/settings', { privacy: { invitesFrom: 'FRIENDS' } }, c.token);
    expect((await ctx.api('POST', `/rooms/${room.code}/invite`, { username: c.username }, a.token)).body.error.code).toBe('INVITES_OFF');
    await ctx.api('PATCH', '/me/settings', { privacy: { invitesFrom: 'ANYONE' }, notifications: { invitations: false } }, c.token);
    await ctx.api('POST', `/rooms/${room.code}/invite`, { username: c.username }, a.token);
    expect((await ctx.api('GET', '/notifications', undefined, c.token)).body.notifications).toEqual([]);
    await ctx.api('POST', '/notifications/read-all', undefined, b.token);
  });
  it('friend requests, acceptance and friends-playing on home', async () => {
    const a = await ctx.register('fa'); const b = await ctx.register('fb');
    expect((await ctx.api('POST', '/friends/request', { username: b.username }, a.token)).status).toBe(201);
    expect((await ctx.api('GET', '/friends', undefined, b.token)).body.incoming.length).toBe(1);
    expect((await ctx.api('POST', `/friends/${a.id}/accept`, undefined, b.token)).status).toBe(200);
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'harbor-loop' }, a.token)).body.room;
    const fp = (await ctx.api('GET', '/home', undefined, b.token)).body.friendsPlaying;
    expect(fp[0]).toMatchObject({ roomCode: room.code, friend: { username: a.username } });
    await ctx.api('PATCH', '/me/profile', { activityVisibility: 'PRIVATE' }, a.token);
    expect((await ctx.api('GET', '/home', undefined, b.token)).body.friendsPlaying).toEqual([]);
    await ctx.api('POST', '/blocks', { userId: a.id }, b.token);
    expect((await ctx.api('GET', '/friends', undefined, b.token)).body.friends).toEqual([]);
  });
  it('player profiles respect visibility', async () => {
    const a = await ctx.register('pa'); const b = await ctx.register('pb');
    expect((await ctx.api('GET', `/players/${a.username}`, undefined, b.token)).body.player.activity).toBeNull(); // default FRIENDS
    await ctx.api('PATCH', '/me/profile', { activityVisibility: 'PUBLIC' }, a.token);
    expect((await ctx.api('GET', `/players/${a.username}`)).body.player.activity.achievements.length).toBe(4);
    await ctx.api('PATCH', '/me/profile', { profileVisibility: 'PRIVATE' }, a.token);
    expect((await ctx.api('GET', `/players/${a.username}`, undefined, b.token)).body.player.restricted).toBe(true);
  });
});

describe('room chat, blocking and reports', () => {
  it('screens, rate limits, hides blocked senders and supports reporting', async () => {
    const a = await ctx.register('ca'); const b = await ctx.register('cb'); const out = await ctx.register('cc');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, a.token)).body.room;
    await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token);
    const bc = new FakeClient(); await ctx.hub.connect(room.id, b.id, bc);
    const ok = await ctx.api('POST', `/rooms/${room.code}/messages`, { body: '  go   left!  ' }, a.token);
    expect(ok.status).toBe(201); expect(ok.body.message.body).toBe('go left!');
    expect(bc.last('chat').message.body).toBe('go left!');
    expect((await ctx.api('POST', `/rooms/${room.code}/messages`, { body: 'see www.spam.com' }, a.token)).body.error.code).toBe('MESSAGE_REJECTED');
    expect((await ctx.api('POST', `/rooms/${room.code}/messages`, { body: '' }, a.token)).status).toBe(422);
    expect((await ctx.api('POST', `/rooms/${room.code}/messages`, { body: 'hi' }, out.token)).status).toBe(403);
    expect((await ctx.api('GET', `/rooms/${room.code}`, undefined, b.token)).body.messages.length).toBe(1);
    const rep = await ctx.api('POST', '/reports', { targetType: 'CHAT_MESSAGE', targetId: String(ok.body.message.id), reason: 'HARASSMENT' }, b.token);
    expect(rep.status).toBe(201);
    expect((await ctx.api('POST', '/reports', { targetType: 'CHAT_MESSAGE', targetId: String(ok.body.message.id), reason: 'HARASSMENT' }, b.token)).body.duplicate).toBe(true);
    expect((await ctx.api('POST', '/reports', { targetType: 'CHAT_MESSAGE', targetId: String(ok.body.message.id), reason: 'SPAM' }, out.token)).status).toBe(404);
    await ctx.api('POST', '/blocks', { userId: a.id }, b.token);
    expect((await ctx.api('GET', `/rooms/${room.code}`, undefined, b.token)).body.messages).toEqual([]);
    const before = bc.msgs.length;
    await ctx.api('POST', `/rooms/${room.code}/messages`, { body: 'still there?' }, a.token);
    expect(bc.msgs.length).toBe(before); // blocked sender is not delivered
    let limited = 0;
    for (let i = 0; i < 20; i++) if ((await ctx.api('POST', `/rooms/${room.code}/messages`, { body: `m${i}` }, a.token)).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
  });
});

describe('moderation and appeals', () => {
  it('restricts, suspends and restores with notifications, audit logs and appeals', async () => {
    const adminToken = await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1');
    const u = await ctx.register('mod');
    expect((await ctx.api('POST', `/admin/users/${u.id}/moderate`, { action: 'RESTRICT', reason: 'Spamming chat' }, u.token)).status).toBe(403);
    expect((await ctx.api('POST', `/admin/users/${u.id}/moderate`, { action: 'RESTRICT', reason: 'Spamming chat' }, adminToken)).status).toBe(200);
    expect((await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, u.token)).body.error.code).toBe('ACCOUNT_RESTRICTED');
    await ctx.api('POST', `/admin/users/${u.id}/moderate`, { action: 'SUSPEND', reason: 'Repeated abuse reports' }, adminToken);
    expect((await ctx.api('PATCH', '/me/profile', { bio: 'x' }, u.token)).body.error.code).toBe('ACCOUNT_SUSPENDED');
    expect((await ctx.api('GET', '/me', undefined, u.token)).status).toBe(200);
    const mod = (await ctx.api('GET', '/me/moderation', undefined, u.token)).body;
    expect(mod.actions.length).toBe(2);
    expect((await ctx.api('POST', '/appeals', { message: 'I believe this was a mistake.' }, u.token)).status).toBe(201);
    expect((await ctx.api('POST', '/appeals', { message: 'Another appeal here please.' }, u.token)).status).toBe(409);
    const appeal = (await ctx.api('GET', '/admin/appeals', undefined, adminToken)).body.appeals.find((a: any) => a.user_id === u.id);
    expect((await ctx.api('POST', `/admin/appeals/${appeal.id}/decide`, { decision: 'OVERTURNED', note: 'Reviewed, restoring.' }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', '/me', undefined, u.token)).body.me.status).toBe('ACTIVE');
    expect((await ctx.api('GET', '/notifications', undefined, u.token)).body.notifications.some((n: any) => n.type === 'MODERATION')).toBe(true);
    const logs = (await ctx.api('GET', '/admin/audit?limit=20', undefined, adminToken)).body.logs.map((l: any) => l.action);
    expect(logs).toEqual(expect.arrayContaining(['USER_RESTRICT', 'USER_SUSPEND', 'APPEAL_OVERTURNED']));
    const admin = (await ctx.db.query(`SELECT id FROM users WHERE username='admin'`)).rows[0];
    expect((await ctx.api('POST', `/admin/users/${admin.id}/moderate`, { action: 'SUSPEND', reason: 'nope nope' }, adminToken)).status).toBe(400);
  });
  it('resolves reports and hides reported messages', async () => {
    const adminToken = await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1');
    const a = await ctx.register('ra'); const b = await ctx.register('rb');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, a.token)).body.room;
    await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token);
    const m = (await ctx.api('POST', `/rooms/${room.code}/messages`, { body: 'rude words' }, a.token)).body.message;
    await ctx.api('POST', '/reports', { targetType: 'CHAT_MESSAGE', targetId: String(m.id), reason: 'HARASSMENT' }, b.token);
    const rep = (await ctx.api('GET', '/admin/reports', undefined, adminToken)).body.reports.find((r: any) => r.snapshot.body === 'rude words');
    expect(rep.snapshot.authorUsername).toBe(a.username);
    expect((await ctx.api('POST', `/admin/reports/${rep.id}/resolve`, { status: 'RESOLVED', resolution: 'Hidden and warned', hideMessage: true }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', `/rooms/${room.code}`, undefined, b.token)).body.messages).toEqual([]);
  });
});

describe('authorization', () => {
  it('protects every privileged surface', async () => {
    const u = await ctx.register('authz');
    expect((await ctx.api('GET', '/me')).status).toBe(401);
    expect((await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' })).status).toBe(401);
    for (const p of ['/admin/overview', '/admin/users', '/admin/audit', '/admin/config', '/admin/submissions', '/admin/reports']) expect((await ctx.api('GET', p, undefined, u.token)).status).toBe(403);
    for (const p of ['/creator/dashboard', '/creator/games', '/creator/statements']) expect((await ctx.api('GET', p, undefined, u.token)).status).toBe(403);
    expect((await ctx.api('GET', '/admin/overview')).status).toBe(401);
    expect((await ctx.api('PUT', '/admin/config/prizesEnabled', { value: true }, await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1'))).status).toBe(400);
  });
  it('real-prize tables are locked to simulation at the database level', async () => {
    await expect(ctx.db.query(`INSERT INTO prize_ledger_entries (user_id, amount_cents, kind, simulated) VALUES ((SELECT id FROM users LIMIT 1), 100, 'x', false)`)).rejects.toThrow();
    await expect(ctx.db.query(`INSERT INTO prize_rules (game_id, jurisdiction, description, enabled) VALUES ((SELECT id FROM games LIMIT 1), 'XX', 'x', true)`)).rejects.toThrow();
    const cfg = (await ctx.api('GET', '/admin/config', undefined, await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1'))).body;
    expect(cfg.locked.prizesEnabled).toBe(false);
  });
});

describe('creator studio: apply, build, test, review, publish, version', () => {
  it('runs the whole lifecycle with enforcement at each gate', async () => {
    const adminToken = await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1');
    const cr = await ctx.register('maker'); const tester = await ctx.register('tester'); const fan = await ctx.register('fanboy');
    const handle = `maker_${Math.random().toString(36).slice(2, 7)}`;
    // onboarding
    expect((await ctx.api('POST', '/creator/apply', { displayName: 'Maker', handle, bio: 'I make small co-op games.', experience: 'Shipped three Roblox games.', agreementAccepted: false }, cr.token)).status).toBe(400);
    expect((await ctx.api('POST', '/creator/apply', { displayName: 'Maker', handle, bio: 'I make small co-op games.', experience: 'Shipped three Roblox games.', agreementAccepted: true }, cr.token)).status).toBe(201);
    expect((await ctx.api('GET', '/creator/games', undefined, cr.token)).status).toBe(403); // not approved yet
    const app = (await ctx.api('GET', '/admin/creators', undefined, adminToken)).body.applications.find((a: any) => a.handle === handle);
    expect((await ctx.api('POST', `/admin/applications/${app.id}/decide`, { decision: 'APPROVE' }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', '/creator/dashboard', undefined, cr.token)).status).toBe(200);
    await ctx.api('POST', `/creators/${(await ctx.db.query('SELECT id FROM creators WHERE handle=$1', [handle])).rows[0].id}/follow`, undefined, fan.token);

    // validation: bad specs are refused
    const spec = makeSpec(MAPS[2], 'Quarter Escape');
    const bad = JSON.parse(JSON.stringify(spec)); bad.script = 'alert(1)';
    expect((await ctx.api('POST', '/creator/games', { spec: bad }, cr.token)).status).toBe(422);
    const created = await ctx.api('POST', '/creator/games', { spec }, cr.token);
    expect(created.status).toBe(201);
    const { gameId, versionId, slug } = created.body;
    expect((await ctx.api('GET', `/games/${slug}`)).status).toBe(410); // drafts are invisible

    // gates: no skipping review, no submit without a test round
    expect((await ctx.api('POST', `/creator/versions/${versionId}/transition`, { to: 'PUBLISHED' }, cr.token)).body.error.code).toBe('ILLEGAL_TRANSITION');
    // another creator cannot touch it
    const other = await ctx.login('nova@dopamine.local', 'Demo-Password-123');
    expect((await ctx.api('PUT', `/creator/versions/${versionId}`, { spec }, other)).status).toBe(404);

    // test with an invited tester
    const test = await ctx.api('POST', `/creator/versions/${versionId}/test`, undefined, cr.token);
    expect(test.status).toBe(201);
    const code = test.body.room.code;
    expect((await ctx.api('POST', `/rooms/${code}/join`, undefined, tester.token)).body.error.code).toBe('INVITE_REQUIRED');
    await ctx.api('POST', `/rooms/${code}/invite`, { username: tester.username }, cr.token);
    expect((await ctx.api('POST', `/rooms/${code}/join`, undefined, tester.token)).status).toBe(200);
    await ctx.api('POST', `/rooms/${code}/ready`, { ready: true }, tester.token);
    const hc = new FakeClient(), gc = new FakeClient();
    await ctx.hub.connect(test.body.room.id, cr.id, hc); await ctx.hub.connect(test.body.room.id, tester.id, gc);
    expect((await ctx.api('POST', `/creator/versions/${versionId}/transition`, { to: 'SUBMITTED' }, cr.token)).body.error.code).toBe('TEST_REQUIRED');
    expect((await ctx.api('POST', `/rooms/${code}/start`, undefined, cr.token)).status).toBe(200);
    await playToWin(ctx, { roomId: test.body.room.id, hc, gc }, cr, tester);
    expect((await ctx.api('GET', `/games/${slug}`)).status).toBe(410); // still not public
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM game_sessions WHERE is_test AND version_id=$1`, [versionId])).rows[0].n).toBe(1);

    // submit -> review
    expect((await ctx.api('POST', `/creator/versions/${versionId}/transition`, { to: 'SUBMITTED' }, cr.token)).status).toBe(200);
    expect((await ctx.api('PUT', `/creator/versions/${versionId}`, { spec }, cr.token)).body.error.code).toBe('VERSION_LOCKED');
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'APPROVE' }, adminToken)).body.error.code).toBe('ILLEGAL_TRANSITION'); // must start review first
    await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'START_REVIEW' }, adminToken);
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'REQUEST_CHANGES', reason: '' }, adminToken)).status).toBe(400);
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'REQUEST_CHANGES', reason: 'Make the tagline clearer, please.' }, adminToken)).status).toBe(200);
    let detail = (await ctx.api('GET', `/creator/games/${gameId}`, undefined, cr.token)).body;
    expect(detail.versions[0].status).toBe('DRAFT'); expect(detail.versions[0].reviews[0].reason).toMatch(/tagline/);
    expect((await ctx.api('GET', '/notifications', undefined, cr.token)).body.notifications.some((n: any) => n.type === 'GAME_REVIEW')).toBe(true);

    // fix, retest, resubmit, approve, publish
    spec.meta.tagline = 'Two friends, one boat, one chance'; 
    expect((await ctx.api('PUT', `/creator/versions/${versionId}`, { spec }, cr.token)).status).toBe(200);
    const t2 = await ctx.api('POST', `/creator/versions/${versionId}/test`, undefined, cr.token);
    await ctx.api('POST', `/rooms/${t2.body.room.code}/invite`, { username: tester.username }, cr.token);
    await ctx.api('POST', `/rooms/${t2.body.room.code}/join`, undefined, tester.token);
    await ctx.api('POST', `/rooms/${t2.body.room.code}/ready`, { ready: true }, tester.token);
    const hc2 = new FakeClient(), gc2 = new FakeClient();
    await ctx.hub.connect(t2.body.room.id, cr.id, hc2); await ctx.hub.connect(t2.body.room.id, tester.id, gc2);
    await ctx.api('POST', `/rooms/${t2.body.room.code}/start`, undefined, cr.token);
    await playToWin(ctx, { roomId: t2.body.room.id, hc: hc2, gc: gc2 }, cr, tester);
    expect((await ctx.api('POST', `/creator/versions/${versionId}/transition`, { to: 'SUBMITTED' }, cr.token)).status).toBe(200);
    await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'START_REVIEW' }, adminToken);
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'APPROVE' }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', `/games/${slug}`)).status).toBe(410); // approved is not yet published
    expect((await ctx.api('POST', `/creator/versions/${versionId}/transition`, { to: 'PUBLISHED' }, cr.token)).status).toBe(200);
    expect((await ctx.api('GET', `/games/${slug}`)).body.game.title).toBe('Quarter Escape');
    expect((await ctx.api('GET', '/games?q=quarter')).body.total).toBe(1);
    expect((await ctx.api('GET', '/notifications', undefined, fan.token)).body.notifications[0]).toMatchObject({ type: 'CREATOR_RELEASE' });

    // published versions are immutable, in the API and in the database
    expect((await ctx.api('PUT', `/creator/versions/${versionId}`, { spec }, cr.token)).body.error.code).toBe('VERSION_LOCKED');
    await expect(ctx.db.query(`UPDATE game_versions SET spec = '{}'::jsonb WHERE id=$1`, [versionId])).rejects.toThrow(/immutable/);

    // a new version goes through review again while v1 stays live
    const v2 = await ctx.api('POST', `/creator/games/${gameId}/versions`, undefined, cr.token);
    expect(v2.status).toBe(201);
    expect((await ctx.api('POST', `/creator/games/${gameId}/versions`, undefined, cr.token)).body.error.code).toBe('VERSION_OPEN');
    const spec2 = makeSpec(MAPS[2], 'Quarter Escape'); spec2.rules.turnSeconds = 20;
    await ctx.api('PUT', `/creator/versions/${v2.body.versionId}`, { spec: spec2 }, cr.token);
    expect((await ctx.api('GET', `/games/${slug}`)).body.game.rules.turnSeconds).toBe(30); // players still get v1
    expect((await ctx.api('POST', `/creator/versions/${v2.body.versionId}/transition`, { to: 'PUBLISHED' }, cr.token)).status).toBe(409);

    // suspension hides the game; restoring brings it back
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'SUSPEND', reason: 'Reported for a bug' }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', `/games/${slug}`)).status).toBe(410);
    expect((await ctx.api('POST', '/rooms', { gameSlug: slug }, fan.token)).status).toBe(410);
    expect((await ctx.api('POST', `/admin/versions/${versionId}/review`, { decision: 'UNSUSPEND' }, adminToken)).status).toBe(200);
    expect((await ctx.api('GET', `/games/${slug}`)).status).toBe(200);

    // analytics are real and distinguish sessions from unique players
    const an = (await ctx.api('GET', `/creator/games/${gameId}/analytics`, undefined, cr.token)).body;
    expect(an.totals).toMatchObject({ sessions: 0, uniquePlayers: 0 }); // test rounds are excluded
    expect(an.feedback.available).toBe(false);
    const dash = (await ctx.api('GET', '/creator/dashboard', undefined, cr.token)).body;
    expect(dash.gamesByStatus.PUBLISHED).toBe(1);
  });

  it('AI-assisted generation returns only validated specs', async () => {
    const cr = await ctx.login('sacha@dopamine.local', 'Demo-Password-123');
    const r = await ctx.api('POST', '/creator/ai/generate', { prompt: 'A fast puzzle heist through a night market' }, cr);
    expect(r.status).toBe(200);
    expect(r.body.validated).toBe(true);
    expect((await ctx.api('POST', '/creator/validate', { spec: r.body.spec }, cr)).body.ok).toBe(true);
    expect((await ctx.api('POST', '/creator/ai/generate', { prompt: 'short' }, cr)).body.error.code).toBe('PROMPT_INVALID');
  });
});

describe('creator fund', () => {
  it('computes auditable, simulated statements from real return visits', async () => {
    const adminToken = await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1');
    const a = await ctx.register('fund1'); const b = await ctx.register('fund2');
    for (const u of [a, b]) await ctx.db.query(`UPDATE eligibility_records SET status='VERIFIED', verified_at=now() WHERE user_id=$1 AND kind IN ('AGE','IDENTITY')`, [u.id]);
    const r1 = await startRound(ctx, a, b, 'harbor-loop');
    await ctx.db.query(`UPDATE game_sessions SET started_at = now() - interval '3 days' WHERE id=$1`, [r1.sessionId]);
    await ctx.hub.abandon(r1.roomId);
    const r2 = await startRound(ctx, a, b, 'harbor-loop');
    expect(r2.sessionId).not.toBe(r1.sessionId);
    const period = new Date().toISOString().slice(0, 7);
    expect((await ctx.api('POST', '/admin/fund/run', { period, margin: { packSalesCents: 10000, prizeCostCents: 7200, variableCostCents: 800 } }, a.token)).status).toBe(403);
    const run = await ctx.api('POST', '/admin/fund/run', { period, margin: { packSalesCents: 10000, prizeCostCents: 7200, variableCostCents: 800 } }, adminToken);
    expect(run.status).toBe(201);
    expect(run.body.simulated).toBe(true);
    expect(run.body.result.fundCents).toBe(500);
    expect(run.body.result.totalPoints).toBe(2); // both verified players returned on a later day
    expect(run.body.result.creators.reduce((s: number, c: any) => s + c.payoutCents, 0)).toBe(500);
    expect((await ctx.api('POST', '/admin/fund/run', { period, margin: { packSalesCents: 1, prizeCostCents: 0, variableCostCents: 0 } }, adminToken)).status).toBe(409);
    const nova = await ctx.login('nova@dopamine.local', 'Demo-Password-123');
    const st = (await ctx.api('GET', '/creator/statements', undefined, nova)).body.statements[0];
    expect(st).toMatchObject({ period, points: 2, payoutCents: 500, simulated: true });
    expect(st.calculation.steps.length).toBeGreaterThan(2);
    expect((await ctx.api('POST', `/creator/statements/${st.id}/dispute`, { note: 'Points look low to me.' }, nova)).status).toBe(200);
    expect((await ctx.api('POST', `/creator/statements/${st.id}/dispute`, { note: 'Points look low to me.' }, nova)).status).toBe(409);
    expect((await ctx.api('GET', '/creator/statements', undefined, await ctx.login('sacha@dopamine.local', 'Demo-Password-123'))).body.statements).toEqual([]);
  });
  it('unverified players earn creators nothing', async () => {
    const adminToken = await ctx.login('admin@dopamine.local', 'Admin-Test-Password-1');
    expect((await ctx.api('GET', '/admin/fund', undefined, adminToken)).body.periods.length).toBeGreaterThanOrEqual(1);
    expect((await ctx.api('POST', '/admin/fund/run', { period: '2020-01', margin: { packSalesCents: 10000, prizeCostCents: 0, variableCostCents: 0 } }, adminToken)).body.result.totalPoints).toBe(0);
  });
});

describe('events and open graph', () => {
  it('accepts only whitelisted analytics events', async () => {
    const g = (await ctx.api('GET', '/games/getaway-plan')).body.game;
    expect((await ctx.api('POST', '/events', { event: 'share', gameId: g.id, channel: 'copy' })).status).toBe(200);
    expect((await ctx.api('POST', '/events', { event: 'drop_table', gameId: g.id })).status).toBe(400);
  });
  it('serves shareable art for a game', async () => {
    const res = await ctx.app.request('/og/getaway-plan.svg');
    expect(res.status).toBe(200); expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(await res.text()).toContain('Getaway Plan');
  });
});

describe('player profile actions', () => {
  it('returns an id so the profile can report and block', async () => {
    const a = await ctx.register('pid'); const b = await ctx.register('pid2');
    const p = (await ctx.api('GET', `/players/${a.username}`, undefined, b.token)).body.player;
    expect(p.id).toBe(a.id);
    expect((await ctx.api('POST', '/blocks', { userId: p.id }, b.token)).status).toBe(200);
    expect((await ctx.api('POST', '/reports', { targetType: 'USER', targetId: p.id, reason: 'SPAM' }, b.token)).status).toBe(201);
  });
});
