import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Db } from './db.js';
import type { AuthUser, Env } from './lib.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_COOKIE = 'dp_session';
export const SESSION_DAYS = 30;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, saltHex, hashHex] = stored.split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function createSession(db: Db, userId: string, userAgent?: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO auth_sessions (user_id, token_hash, user_agent, expires_at) VALUES ($1,$2,$3, now() + ($4 || ' days')::interval)`,
    [userId, sha(token), userAgent?.slice(0, 200) ?? null, String(SESSION_DAYS)],
  );
  return token;
}

export async function userFromToken(db: Db, token: string | undefined): Promise<AuthUser | undefined> {
  if (!token) return undefined;
  const r = await db.query<{ id: string; username: string; status: string; sid: string }>(
    `SELECT u.id, u.username, u.status, s.id AS sid FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.status <> 'DELETED'`, [sha(token)]);
  const row = r.rows[0];
  if (!row) return undefined;
  const roles = (await db.query<{ role: string }>('SELECT role FROM user_roles WHERE user_id = $1', [row.id])).rows.map((x) => x.role);
  return { id: row.id, username: row.username, status: row.status, roles, sessionId: row.sid };
}

export function tokenFromRequest(c: Context | { header: (n: string) => string | undefined }, cookieHeader?: string): string | undefined {
  const bearer = ('req' in c ? c.req.header('authorization') : c.header('authorization'))?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) return bearer;
  if ('req' in c) return getCookie(c as Context, SESSION_COOKIE);
  return cookieHeader?.split(';').map((p) => p.trim().split('=')).find(([k]) => k === SESSION_COOKIE)?.[1];
}

export const authMiddleware = (db: Db): MiddlewareHandler<Env> => async (c, next) => {
  const user = await userFromToken(db, tokenFromRequest(c));
  if (user) {
    c.set('user', user);
    // Cheap activity stamp; ignore failures.
    db.query('UPDATE auth_sessions SET last_seen_at = now() WHERE id = $1 AND last_seen_at < now() - interval \'5 minutes\'', [user.sessionId]).catch(() => {});
  }
  await next();
};
