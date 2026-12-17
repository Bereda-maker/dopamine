import { rankScore, type RankStats } from '@dopamine/core';
import type { Db } from './db.js';

export interface GameCard {
  id: string; slug: string; title: string; tagline: string; category: string | null;
  creator: { id: string; handle: string; displayName: string; avatarColor: string; avatarUrl: string | null };
  minPlayers: number; maxPlayers: number; minutes: number; accentHue: number; publishedAt: Date;
  keywords: string;
  stats: { players: number; completed: number; returning: number };
  score: number;
}

/** All published games with engagement stats and a fairness-aware discovery score. */
export async function listPublished(db: Db, now = new Date()): Promise<GameCard[]> {
  const rows = (await db.query(`
    SELECT g.id, g.slug, g.title, g.tagline, cat.name AS category, g.min_players, g.max_players, g.est_minutes, g.accent_hue, g.published_at,
      c.id AS creator_id, c.handle, c.display_name AS creator_name, c.avatar_color, up.avatar_url,
      lower(coalesce(v.spec->'meta'->>'description','') || ' ' || coalesce(v.spec->'meta'->>'tags','') ) AS keywords,
      (SELECT count(*)::int FROM game_sessions s WHERE s.game_id=g.id AND NOT s.is_test) AS started,
      (SELECT count(*)::int FROM game_sessions s WHERE s.game_id=g.id AND NOT s.is_test AND s.status='COMPLETED') AS completed,
      (SELECT count(DISTINCT gp.user_id)::int FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id WHERE s.game_id=g.id AND NOT s.is_test) AS players,
      (SELECT count(*)::int FROM (SELECT gp.user_id FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id
         WHERE s.game_id=g.id AND NOT s.is_test GROUP BY gp.user_id HAVING count(DISTINCT s.started_at::date) >= 2) x) AS returning,
      (SELECT count(DISTINCT gp.user_id)::int FROM game_players gp JOIN game_sessions s ON s.id=gp.session_id
         WHERE s.game_id=g.id AND NOT s.is_test AND s.status='COMPLETED' AND NOT gp.is_host) AS guests,
      (SELECT count(*)::int FROM player_reports r WHERE r.target_type='GAME' AND r.target_id=g.id::text AND r.status<>'DISMISSED') AS reports
    FROM games g JOIN creators c ON c.id = g.creator_id JOIN user_profiles up ON up.user_id = c.user_id JOIN game_versions v ON v.id = g.published_version_id
    LEFT JOIN game_categories cat ON cat.id = g.category_id
    WHERE g.status = 'PUBLISHED' AND c.status = 'ACTIVE'`)).rows;
  return rows.map((r) => {
    const stats: RankStats = {
      distinctPlayers: r.players, distinctReturning: r.returning, invitesCompleted: r.guests,
      completedSessions: r.completed, startedSessions: r.started, reports: r.reports, publishedAt: new Date(r.published_at),
    };
    return {
      id: r.id, slug: r.slug, title: r.title, tagline: r.tagline, category: r.category,
      creator: { id: r.creator_id, handle: r.handle, displayName: r.creator_name, avatarColor: r.avatar_color, avatarUrl: r.avatar_url },
      minPlayers: r.min_players, maxPlayers: r.max_players, minutes: r.est_minutes, accentHue: r.accent_hue,
      publishedAt: new Date(r.published_at), keywords: r.keywords,
      stats: { players: r.players, completed: r.completed, returning: r.returning },
      score: rankScore(stats, now),
    };
  });
}

/** Strip internal fields before sending to clients. */
export const toCard = ({ keywords: _k, score: _s, ...rest }: GameCard) => rest;
