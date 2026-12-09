import { MAPS } from '@dopamine/game-runtime';
import type { GameSpec } from '@dopamine/core';
import { hashPassword } from './auth.js';
import type { Db } from './db.js';
import { CATEGORIES } from '@dopamine/core';
import { hueFor } from './creator.js';
import { DEFAULT_SETTINGS } from './lib.js';

export async function seedBase(db: Db) {
  for (const c of CATEGORIES) await db.query('INSERT INTO game_categories (name) VALUES ($1) ON CONFLICT DO NOTHING', [c]);
  await db.query(`INSERT INTO platform_config (key, value) VALUES ('fund.config','{"creatorShareBps":2500,"maxPointsPerPlayerTitlePerMonth":1}') ON CONFLICT DO NOTHING`);
  await db.query(`INSERT INTO platform_config (key, value) VALUES ('chat.blockedTerms','["kys","kill yourself"]') ON CONFLICT DO NOTHING`);
}

async function mkUser(db: Db, email: string, username: string, display: string, password: string, roles: string[] = []) {
  const ex = (await db.query<{ id: string }>('SELECT id FROM users WHERE lower(email)=lower($1)', [email])).rows[0];
  if (ex) return ex.id;
  const id = (await db.query<{ id: string }>('INSERT INTO users (email, password_hash, username, age_attested_at) VALUES ($1,$2,$3, now()) RETURNING id', [email, await hashPassword(password), username])).rows[0]!.id;
  await db.query('INSERT INTO user_profiles (user_id, display_name, avatar_color) VALUES ($1,$2,$3)', [id, display, `hsl(${hueFor(username)} 80% 62%)`]);
  await db.query('INSERT INTO user_settings (user_id, settings) VALUES ($1,$2::jsonb)', [id, JSON.stringify({})]);
  for (const r of roles) await db.query('INSERT INTO user_roles (user_id, role) VALUES ($1,$2)', [id, r]);
  void DEFAULT_SETTINGS;
  return id;
}

function specFor(mapIdx: number, title: string, tagline: string, description: string, turnSeconds = 30): GameSpec {
  const base = MAPS[mapIdx]!;
  return {
    schemaVersion: 1, template: 'getaway-plan',
    meta: { title, tagline, description, objective: 'Reach the dock before the boat leaves. You have three turns.', howToPlay: 'The navigator can see the map and the barriers that are about to drop. The driver can only see the roads at the current intersection. Talk it through, then the driver picks a road each turn.', category: 'Cooperation', tags: ['co-op', 'two-player', 'communication'], estimatedMinutes: 3 },
    roles: { driver: { label: 'Driver', description: 'You see the intersection in front of you and steer the car.' }, navigator: { label: 'Navigator', description: 'You see the whole map and which barriers are coming down.' } },
    rules: { turns: 3, turnSeconds, maxCallsPerTurn: 5 }, map: JSON.parse(JSON.stringify(base)),
  };
}

async function mkGame(db: Db, creatorId: string, slug: string, spec: GameSpec) {
  if ((await db.query('SELECT 1 FROM games WHERE slug=$1', [slug])).rows.length) return;
  const cat = (await db.query<{ id: number }>('SELECT id FROM game_categories WHERE name=$1', [spec.meta.category])).rows[0]!.id;
  const g = (await db.query<{ id: string }>(`INSERT INTO games (creator_id, slug, status, title, tagline, category_id, est_minutes, accent_hue, published_at) VALUES ($1,$2,'PUBLISHED',$3,$4,$5,$6,$7, now()) RETURNING id`,
    [creatorId, slug, spec.meta.title, spec.meta.tagline, cat, spec.meta.estimatedMinutes, hueFor(slug)])).rows[0]!;
  const v = (await db.query<{ id: string }>(`INSERT INTO game_versions (game_id, version_number, status, spec, published_at) VALUES ($1,1,'PUBLISHED',$2::jsonb, now()) RETURNING id`, [g.id, JSON.stringify(spec)])).rows[0]!;
  await db.query('UPDATE games SET published_version_id=$2 WHERE id=$1', [g.id, v.id]);
}

/** Demo content for local development. Do not run in production (SEED_DEMO=false). */
export async function seedDemo(db: Db, adminPassword = 'ChangeMe-Admin-123') {
  await mkUser(db, 'admin@dopamine.local', 'admin', 'Dopamine Admin', adminPassword, ['admin']);
  const sachaId = await mkUser(db, 'sacha@dopamine.local', 'sacha', 'Sacha', 'Demo-Password-123', ['creator']);
  const novaId = await mkUser(db, 'nova@dopamine.local', 'nova', 'Nova Studio', 'Demo-Password-123', ['creator']);
  const mkCreator = async (userId: string, handle: string, name: string, bio: string) => {
    const ex = (await db.query<{ id: string }>('SELECT id FROM creators WHERE user_id=$1', [userId])).rows[0];
    if (ex) return ex.id;
    return (await db.query<{ id: string }>('INSERT INTO creators (user_id, handle, display_name, bio, avatar_color) VALUES ($1,$2,$3,$4,$5) RETURNING id', [userId, handle, name, bio, `hsl(${hueFor(handle)} 75% 60%)`])).rows[0]!.id;
  };
  const sacha = await mkCreator(sachaId, 'sacha', 'Sacha', 'Building games worth sharing with a friend.');
  const nova = await mkCreator(novaId, 'nova', 'Nova Studio', 'Small team, tight puzzles, loud co-op.');
  await mkGame(db, sacha, 'getaway-plan', specFor(2, 'Getaway Plan', 'Two friends, one museum, one boat.', 'Escape the museum and catch the departing boat. One of you drives and can only see the next intersection. The other has the map and knows which barriers are about to drop.'));
  await mkGame(db, nova, 'harbor-loop', specFor(0, 'Harbor Loop', 'The docks never sleep.', 'A tighter map with two barriers that drop on turn two. Read the map fast and get the car to the pier.', 25));
  await mkGame(db, nova, 'old-town-run', specFor(1, 'Old Town Run', 'Narrow streets, late barriers.', 'Winding old streets where the last turn decides everything. A barrier closes the shortcut on the final turn.', 30));
}
