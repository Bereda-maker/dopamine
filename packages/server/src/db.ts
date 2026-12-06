import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Db {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Run a multi-statement script (migrations). No parameters. */
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** `DATABASE_URL` set -> PostgreSQL via pg. Otherwise embedded Postgres (PGlite): in-memory, or on disk if PGLITE_DIR is set. */
export async function createDb(opts: { url?: string; dir?: string } = {}): Promise<Db> {
  if (opts.url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: opts.url, max: 10 });
    const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db => ({
      query: (s, p) => c.query(s, p) as never,
      exec: async (s) => { await c.query(s); },
      tx: async () => { throw new Error('nested transaction'); },
      close: async () => {},
    });
    return {
      query: (s, p) => pool.query(s, p as unknown[]) as never,
      exec: async (s) => { await pool.query(s); },
      tx: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const r = await fn(wrap(client));
          await client.query('COMMIT');
          return r;
        } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = opts.dir ? new PGlite(opts.dir) : new PGlite();
  await pg.waitReady;
  return {
    query: (s, p) => pg.query(s, p as unknown[]) as never,
    exec: async (s) => { await pg.exec(s); },
    tx: (fn) => pg.transaction((t) => fn({
      query: (s, p) => t.query(s, p as unknown[]) as never,
      exec: async (s) => { await t.exec(s); },
      tx: async () => { throw new Error('nested transaction'); },
      close: async () => {},
    })),
    close: () => pg.close(),
  };
}

export async function migrate(db: Db): Promise<string[]> {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(join(dir, f), 'utf8');
    await db.tx(async (t) => {
      await t.exec(sql);
      await t.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
    });
    applied.push(f);
  }
  return applied;
}
