import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { createLimiter } from '@dopamine/core';
import { authMiddleware } from './auth.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import type { Hub } from './hub.js';
import type { LlmProvider } from './ai.js';
import { ApiError, type Env } from './lib.js';
import { loadRoom } from './rooms.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { creatorRoutes } from './routes/creator.js';
import { roomRoutes } from './routes/rooms.js';
import { socialRoutes } from './routes/social.js';

export interface AppDeps { db: Db; hub: Hub; cfg: Config; provider?: LlmProvider; limits?: { global: number; auth: number; ai?: number } }

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const MIME: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain' };

export function createApp({ db, hub, cfg, provider, limits }: AppDeps) {
  const app = new Hono<Env>();
  const globalLimit = createLimiter(limits?.global ?? 600, 60_000);
  const authLimit = createLimiter(limits?.auth ?? 10, 60_000);
  const ipOf = (c: { req: { header: (n: string) => string | undefined } }) => (cfg.trustProxy ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined) ?? 'direct';

  app.use('*', secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ['https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', ...(cfg.profileImageStorage ? [new URL(cfg.profileImageStorage.url).origin] : [])], connectSrc: ["'self'", 'ws:', 'wss:'], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
    },
  }));

  app.use('/api/*', async (c, next) => {
    if (!globalLimit(ipOf(c))) throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please slow down.');
    if (c.req.path.startsWith('/api/auth/') && c.req.method === 'POST' && !authLimit(`auth:${ipOf(c)}`)) throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Try again in a minute.');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      if (origin) {
        const host = c.req.header('host');
        let ok = false; try { ok = new URL(origin).host === host; } catch { /* invalid */ }
        if (!ok) throw new ApiError(403, 'BAD_ORIGIN', 'Cross-site requests are not allowed.');
      }
    }
    await next();
  });
  app.use('/api/*', authMiddleware(db));

  app.get('/api/health', (c) => c.json({ ok: true, prizesEnabled: false }));
  app.route('/api', authRoutes(db, cfg));
  app.route('/api', catalogRoutes(db));
  app.route('/api', socialRoutes(db));
  app.route('/api', roomRoutes(db, hub, cfg));
  app.route('/api', creatorRoutes(db, hub, cfg, provider, limits?.ai));
  app.route('/api', adminRoutes(db, hub));
  app.all('/api/*', () => { throw new ApiError(404, 'NOT_FOUND', 'That endpoint does not exist.'); });

  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
    console.error('Unhandled error', err);
    return c.json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.' } }, 500);
  });

  // ---- shareable game art (SVG) ----
  app.get('/og/:slug', async (c) => {
    const slug = c.req.param('slug').replace(/\.svg$/, '');
    const g = (await db.query<{ title: string; tagline: string; accent_hue: number }>(`SELECT title, tagline, accent_hue FROM games WHERE slug=$1 AND status='PUBLISHED'`, [slug])).rows[0];
    const hue = g?.accent_hue ?? 330;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="hsl(${hue} 45% 14%)"/><circle cx="1010" cy="140" r="260" fill="hsl(${hue} 80% 60%)" opacity=".25"/><circle cx="1100" cy="520" r="120" fill="hsl(${(hue + 60) % 360} 80% 60%)" opacity=".35"/><text x="80" y="330" font-family="Arial,sans-serif" font-weight="800" font-size="84" fill="#fff">${esc((g?.title ?? 'Dopamine').slice(0, 26))}</text><text x="80" y="400" font-family="Arial,sans-serif" font-size="38" fill="#ffffffcc">${esc((g?.tagline ?? 'Games worth sharing').slice(0, 60))}</text><text x="80" y="560" font-family="Arial,sans-serif" font-weight="700" font-size="34" fill="hsl(${hue} 90% 72%)">Dopamine</text></svg>`;
    return c.body(svg, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=600' });
  });

  // ---- built web app with Open Graph metadata for shared links ----
  if (cfg.webDist && existsSync(join(cfg.webDist, 'index.html'))) {
    const root = resolve(cfg.webDist);
    const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
    const render = (meta: { title: string; description: string; path: string; slug?: string }) => {
      const url = `${cfg.publicUrl}${meta.path}`;
      const img = `${cfg.publicUrl}/og/${meta.slug ?? 'dopamine'}.svg`;
      const tags = [
        `<title>${esc(meta.title)}</title>`, `<meta name="description" content="${esc(meta.description)}">`, `<link rel="canonical" href="${esc(url)}">`,
        `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="Dopamine">`, `<meta property="og:title" content="${esc(meta.title)}">`,
        `<meta property="og:description" content="${esc(meta.description)}">`, `<meta property="og:url" content="${esc(url)}">`, `<meta property="og:image" content="${esc(img)}">`,
        `<meta name="twitter:card" content="summary_large_image">`,
      ].join('\n    ');
      return indexHtml.replace(/<title>[^<]*<\/title>/, '').replace('<!--OG-->', tags);
    };
    app.get('*', async (c) => {
      const path = c.req.path;
      const file = normalize(join(root, path));
      if (file.startsWith(root) && path !== '/' && existsSync(file) && statSync(file).isFile()) {
        return c.body(readFileSync(file), 200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
      }
      let meta = { title: 'Dopamine: games worth sharing', description: 'Discover original social games, invite a friend and play together.', path };
      let slug: string | undefined;
      const g = path.match(/^\/g\/([a-z0-9-]+)$/);
      if (g) {
        const row = (await db.query<{ title: string; tagline: string; dn: string }>(`SELECT g.title, g.tagline, cr.display_name AS dn FROM games g JOIN creators cr ON cr.id=g.creator_id WHERE g.slug=$1 AND g.status='PUBLISHED'`, [g[1]])).rows[0];
        if (row) { meta = { title: `${row.title} on Dopamine`, description: `${row.tagline} Made by ${row.dn}. Play it with a friend.`, path }; slug = g[1]; }
      }
      const j = path.match(/^\/join\/([A-Za-z0-9]{6})$/);
      if (j) {
        try {
          const room = await loadRoom(db, j[1]!);
          meta = { title: `Join a game of ${room.title}`, description: 'A friend invited you to play on Dopamine. Open the link to join their room.', path: `/join/${room.code}` };
          slug = room.slug;
        } catch { /* generic tags */ }
      }
      return c.html(render({ ...meta, slug }));
    });
  }
  return app;
}
