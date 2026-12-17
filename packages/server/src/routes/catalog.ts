import { Hono } from 'hono';
import { z } from 'zod';
import { listPublished, toCard, type GameCard } from '../catalog.js';
import type { Db } from '../db.js';
import { ApiError, need, parseBody, parseQuery, track, type Env } from '../lib.js';

const SORTS = ['recommended', 'popular', 'newest', 'mostPlayed', 'creatorFavorites'] as const;

export function catalogRoutes(db: Db) {
  const app = new Hono<Env>();

  async function creatorFollowers(): Promise<Map<string, number>> {
    const r = await db.query<{ creator_id: string; n: number }>('SELECT creator_id, count(*)::int AS n FROM follows GROUP BY creator_id');
    return new Map(r.rows.map((x) => [x.creator_id, x.n]));
  }

  app.get('/categories', async (c) => {
    const games = await listPublished(db);
    const counts = new Map<string, number>();
    for (const g of games) if (g.category) counts.set(g.category, (counts.get(g.category) ?? 0) + 1);
    return c.json({ categories: [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) });
  });

  app.get('/games', async (c) => {
    const q = parseQuery(c, z.object({
      q: z.string().max(80).optional(), category: z.string().max(40).optional(),
      players: z.coerce.number().int().min(1).max(20).optional(), duration: z.coerce.number().int().min(1).max(60).optional(),
      multiplayer: z.enum(['true', 'false']).optional(), newlyReleased: z.enum(['true', 'false']).optional(),
      sort: z.enum(SORTS).default('recommended'), limit: z.coerce.number().int().min(1).max(50).default(12), offset: z.coerce.number().int().min(0).default(0),
    }));
    let games = await listPublished(db);
    if (q.q) {
      const terms = q.q.toLowerCase().split(/\s+/).filter(Boolean);
      games = games.filter((g) => {
        const hay = `${g.title} ${g.tagline} ${g.creator.displayName} ${g.creator.handle} ${g.category ?? ''} ${g.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      });
    }
    if (q.category) games = games.filter((g) => g.category?.toLowerCase() === q.category!.toLowerCase());
    if (q.players) games = games.filter((g) => g.minPlayers <= q.players! && q.players! <= g.maxPlayers);
    if (q.duration) games = games.filter((g) => g.minutes <= q.duration!);
    if (q.multiplayer === 'true') games = games.filter((g) => g.maxPlayers > 1);
    if (q.newlyReleased === 'true') games = games.filter((g) => Date.now() - g.publishedAt.getTime() < 14 * 86_400_000);
    const followers = q.sort === 'creatorFavorites' ? await creatorFollowers() : new Map<string, number>();
    const cmp: Record<(typeof SORTS)[number], (a: GameCard, b: GameCard) => number> = {
      recommended: (a, b) => b.score - a.score,
      popular: (a, b) => b.stats.players - a.stats.players || b.score - a.score,
      newest: (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
      mostPlayed: (a, b) => b.stats.completed - a.stats.completed,
      creatorFavorites: (a, b) => (followers.get(b.creator.id) ?? 0) - (followers.get(a.creator.id) ?? 0) || b.score - a.score,
    };
    games.sort(cmp[q.sort]);
    return c.json({ total: games.length, games: games.slice(q.offset, q.offset + q.limit).map(toCard), hasMore: q.offset + q.limit < games.length });
  });

  app.get('/search/suggest', async (c) => {
    const { q } = parseQuery(c, z.object({ q: z.string().trim().min(1).max(60) }));
    const needle = q.toLowerCase();
    const games = await listPublished(db);
    const creators = new Map<string, { handle: string; displayName: string }>();
    for (const g of games) creators.set(g.creator.handle, g.creator);
    return c.json({
      games: games.filter((g) => g.title.toLowerCase().includes(needle)).slice(0, 5).map((g) => ({ slug: g.slug, title: g.title })),
      creators: [...creators.values()].filter((x) => x.displayName.toLowerCase().includes(needle) || x.handle.includes(needle)).slice(0, 4),
      categories: [...new Set(games.map((g) => g.category).filter((x): x is string => !!x && x.toLowerCase().includes(needle)))].slice(0, 4),
    });
  });

  app.get('/home', async (c) => {
    const user = c.get('user');
    const all = await listPublished(db);
    const cfg = (await db.query<{ value: string }>(`SELECT value FROM platform_config WHERE key='featuredGameSlug'`)).rows[0]?.value;
    const byScore = [...all].sort((a, b) => b.score - a.score);
    const featured = all.find((g) => g.slug === cfg) ?? byScore[0] ?? null;
    const popular = [...all].sort((a, b) => b.stats.players - a.stats.players || b.score - a.score).slice(0, 8);
    const newReleases = [...all].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()).slice(0, 8);
    let continuePlaying: unknown[] = []; let friendsPlaying: unknown[] = []; let recommended: GameCard[] = byScore.slice(0, 8); let recommendedFriends: unknown[] = []; let creatorsToFollow: unknown[] = [];
    if (user) {
      const played = await db.query<{ game_id: string; last: Date }>(
        `SELECT s.game_id, max(s.started_at) AS last FROM game_sessions s JOIN game_players gp ON gp.session_id = s.id
         WHERE gp.user_id = $1 AND NOT s.is_test GROUP BY s.game_id ORDER BY last DESC LIMIT 6`, [user.id]);
      const byId = new Map(all.map((g) => [g.id, g]));
      continuePlaying = played.rows.filter((r) => byId.has(r.game_id)).map((r) => ({ game: toCard(byId.get(r.game_id)!), lastPlayedAt: r.last }));
      const fr = await db.query(
        `SELECT r.code, r.game_id, p.display_name, u.username, p.avatar_color, p.avatar_url,
           (SELECT count(*)::int FROM room_members m WHERE m.room_id = r.id AND m.left_at IS NULL) AS members
         FROM game_rooms r JOIN users u ON u.id = r.host_id JOIN user_profiles p ON p.user_id = u.id
         JOIN friendships f ON f.status='ACCEPTED' AND ((f.user_a = $1 AND f.user_b = r.host_id) OR (f.user_b = $1 AND f.user_a = r.host_id))
         WHERE r.status = 'LOBBY' AND NOT r.is_test AND r.expires_at > now() AND p.activity_visibility <> 'PRIVATE'
           AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=r.host_id) OR (b.blocker_id=r.host_id AND b.blocked_id=$1))
         ORDER BY r.created_at DESC LIMIT 6`, [user.id]);
      friendsPlaying = fr.rows.filter((r) => byId.has(r.game_id) && r.members < byId.get(r.game_id)!.maxPlayers).map((r) => ({
        friend: { username: r.username, displayName: r.display_name, avatarColor: r.avatar_color, avatarUrl: r.avatar_url }, game: toCard(byId.get(r.game_id)!), roomCode: r.code,
      }));
      const people = await db.query(
        `SELECT u.id, u.username, p.display_name, p.avatar_color, p.avatar_url,
           (SELECT count(*)::int FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id WHERE gp.user_id=u.id AND NOT s.is_test) AS rounds
         FROM users u JOIN user_profiles p ON p.user_id=u.id
         WHERE u.id <> $1 AND u.status <> 'DELETED' AND p.profile_visibility <> 'PRIVATE'
           AND NOT EXISTS (SELECT 1 FROM friendships f WHERE (f.user_a=$1 AND f.user_b=u.id) OR (f.user_b=$1 AND f.user_a=u.id))
           AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$1))
         ORDER BY rounds DESC, u.created_at DESC LIMIT 6`, [user.id]);
      recommendedFriends = people.rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarColor: r.avatar_color, avatarUrl: r.avatar_url, rounds: r.rounds }));
      const creators = await db.query(
        `SELECT c.id, c.handle, c.display_name, c.avatar_color, up.avatar_url,
           (SELECT count(*)::int FROM follows f2 WHERE f2.creator_id=c.id) AS followers,
           (SELECT g.title FROM games g WHERE g.creator_id=c.id AND g.status='PUBLISHED' ORDER BY g.published_at DESC NULLS LAST LIMIT 1) AS latest
         FROM creators c JOIN user_profiles up ON up.user_id=c.user_id
         WHERE c.status='ACTIVE' AND c.user_id <> $1 AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.user_id=$1 AND f.creator_id=c.id)
         ORDER BY followers DESC, c.created_at DESC LIMIT 6`, [user.id]);
      creatorsToFollow = creators.rows.map((r) => ({ id: r.id, handle: r.handle, displayName: r.display_name, avatarColor: r.avatar_color, avatarUrl: r.avatar_url, followers: r.followers, latest: r.latest }));
      const personalize = (await db.query<{ v: boolean | null }>(`SELECT (settings->'privacy'->>'personalizedRecommendations')::boolean AS v FROM user_settings WHERE user_id=$1`, [user.id])).rows[0]?.v !== false;
      if (personalize) {
        const followed = new Set((await db.query<{ creator_id: string }>('SELECT creator_id FROM follows WHERE user_id=$1', [user.id])).rows.map((r) => r.creator_id));
        const favCats = new Set((await db.query<{ name: string }>(`SELECT cat.name FROM favorites f JOIN games g ON g.id=f.game_id JOIN game_categories cat ON cat.id=g.category_id WHERE f.user_id=$1`, [user.id])).rows.map((r) => r.name));
        const done = new Set((await db.query<{ game_id: string }>(`SELECT DISTINCT s.game_id FROM game_sessions s JOIN game_players gp ON gp.session_id=s.id WHERE gp.user_id=$1 AND s.status='COMPLETED' AND NOT s.is_test`, [user.id])).rows.map((r) => r.game_id));
        recommended = [...all].map((g) => ({ g, s: g.score + (followed.has(g.creator.id) ? 0.25 : 0) + (g.category && favCats.has(g.category) ? 0.1 : 0) - (done.has(g.id) ? 0.2 : 0) }))
          .sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.g);
      }
    }
    return c.json({
      featured: featured ? toCard(featured) : null, continuePlaying, popular: popular.map(toCard), newReleases: newReleases.map(toCard),
      friendsPlaying, recommended: recommended.map(toCard), recommendedFriends, creatorsToFollow,
    });
  });

  app.get('/games/:slug', async (c) => {
    const slug = c.req.param('slug');
    const g = (await db.query(
      `SELECT g.id, g.slug, g.status, g.title, g.published_version_id, g.published_at, cat.name AS category, g.min_players, g.max_players, g.est_minutes, g.accent_hue,
         cr.id AS creator_id, cr.handle, cr.display_name AS creator_name, cr.avatar_color, crp.avatar_url, cr.bio AS creator_bio, cr.status AS creator_status
       FROM games g JOIN creators cr ON cr.id = g.creator_id JOIN user_profiles crp ON crp.user_id = cr.user_id LEFT JOIN game_categories cat ON cat.id = g.category_id WHERE g.slug = $1`, [slug])).rows[0];
    if (!g) throw new ApiError(404, 'GAME_NOT_FOUND', 'We could not find that game.');
    if (g.status !== 'PUBLISHED' || g.creator_status !== 'ACTIVE') {
      throw new ApiError(410, 'GAME_UNAVAILABLE', g.status === 'SUSPENDED' ? 'This game is temporarily unavailable.' : 'This game is not available to play right now.', { status: g.status === 'SUSPENDED' ? 'SUSPENDED' : 'NOT_PUBLISHED' });
    }
    const spec = (await db.query<{ spec: any }>('SELECT spec FROM game_versions WHERE id=$1', [g.published_version_id])).rows[0]!.spec;
    const card = (await listPublished(db)).find((x) => x.id === g.id);
    const followers = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM follows WHERE creator_id=$1', [g.creator_id])).rows[0]!.n;
    const user = c.get('user');
    let viewer = { following: false, favorite: false, saved: false };
    if (user) {
      viewer = {
        following: (await db.query('SELECT 1 FROM follows WHERE user_id=$1 AND creator_id=$2', [user.id, g.creator_id])).rows.length > 0,
        favorite: (await db.query(`SELECT 1 FROM favorites WHERE user_id=$1 AND game_id=$2 AND kind='FAVORITE'`, [user.id, g.id])).rows.length > 0,
        saved: (await db.query(`SELECT 1 FROM favorites WHERE user_id=$1 AND game_id=$2 AND kind='SAVED'`, [user.id, g.id])).rows.length > 0,
      };
    }
    const similar = (await listPublished(db)).filter((x) => x.id !== g.id && (x.category === g.category || x.creator.id === g.creator_id)).sort((a, b) => b.score - a.score).slice(0, 4).map(toCard);
    return c.json({
      game: {
        id: g.id, slug: g.slug, title: g.title, tagline: spec.meta.tagline, description: spec.meta.description, objective: spec.meta.objective, howToPlay: spec.meta.howToPlay,
        category: g.category, minPlayers: g.min_players, maxPlayers: g.max_players, minutes: g.est_minutes, accentHue: g.accent_hue, publishedAt: g.published_at,
        roles: [{ id: 'DRIVER', ...spec.roles.driver }, { id: 'NAVIGATOR', ...spec.roles.navigator }],
        rules: { turns: spec.rules.turns, turnSeconds: spec.rules.turnSeconds },
        creator: { id: g.creator_id, handle: g.handle, displayName: g.creator_name, avatarColor: g.avatar_color, avatarUrl: g.avatar_url, bio: g.creator_bio, followers },
        modes: [{ id: 'PRIVATE_ROOM', label: 'Play with a friend', available: true }, { id: 'SOLO', label: 'Solo', available: false }],
        conditions: {
          participationCost: 'Free. No purchase is needed to play.',
          prize: { status: 'UNAVAILABLE', message: 'No real prizes are offered. Results are simulated for fun.' },
          eligibility: 'You must be 18 or older. Age is self-confirmed at sign-up and is not verified.',
          outcome: 'The server decides every result. Your browser only sends your choices.',
          restrictions: ['Two players are needed for each round.', 'Chat messages are screened and can be reported.'],
        },
        social: { completedSessions: card?.stats.completed ?? 0, distinctPlayers: card?.stats.players ?? 0, creatorFollowers: followers },
      },
      similar, viewer,
    });
  });

  app.post('/events', async (c) => {
    const b = await parseBody(c, z.object({ event: z.enum(['game_view', 'play_click', 'preview_play', 'share']), gameId: z.string().uuid().optional(), channel: z.string().max(20).optional() }));
    await track(db, b.event, c.get('user')?.id ?? null, b.gameId ?? null, { channel: b.channel });
    return c.json({ ok: true });
  });
  void need;
  return app;
}
