import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Db {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Run a multi-statement script (migrations). No parameters. */
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  listen?(channel: string, handler: (payload: string) => void): Promise<() => Promise<void>>;
  notify?(channel: string, payload: string): Promise<void>;
}

/** `DATABASE_URL` set -> PostgreSQL via pg. Otherwise embedded Postgres (PGlite): in-memory, or on disk if PGLITE_DIR is set. */
export async function createDb(opts: { url?: string; dir?: string } = {}): Promise<Db> {
  if (opts.url) {
    const { default: pg } = await import('pg');
    // Reserve one connection for LISTEN while leaving another available for ordinary queries.
    const connectionUrl = new URL(opts.url);
    for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslpassword', 'uselibpqcompat']) {
      connectionUrl.searchParams.delete(key);
    }
    const ca = readFileSync(new URL('../certs/prod-ca-2021.crt', import.meta.url), 'utf8');
    const pool = new pg.Pool({
      connectionString: connectionUrl.toString(),
      max: 2,
      ssl: { ca, rejectUnauthorized: true },
    });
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
      listen: async (channel, handler) => {
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(channel)) {
          throw new Error('invalid PostgreSQL channel identifier');
        }
        const client = await pool.connect();
        const quotedChannel = `"${channel}"`;
        const onNotification = (message: { channel: string; payload?: string }) => {
          if (message.channel === channel && message.payload !== undefined) handler(message.payload);
        };
        try {
          client.on('notification', onNotification);
          await client.query(`LISTEN ${quotedChannel}`);
        } catch (error) {
          client.off('notification', onNotification);
          client.release();
          throw error;
        }
        let stopped = false;
        return async () => {
          if (stopped) return;
          stopped = true;
          client.off('notification', onNotification);
          try {
            await client.query(`UNLISTEN ${quotedChannel}`);
          } finally {
            client.release();
          }
        };
      },
      notify: async (channel, payload) => {
        await pool.query('SELECT pg_notify($1, $2)', [channel, payload]);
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
  const dir = process.env.MIGRATIONS_DIR ? resolve(process.env.MIGRATIONS_DIR) : join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  await db.tx(async (t) => {
    await t.query('SELECT pg_advisory_xact_lock(4214113)');
    await t.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    await t.query('ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY');
    const done = new Set((await t.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = readFileSync(join(dir, f), 'utf8');
      await t.exec(sql);
      await t.query('INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [f]);
      applied.push(f);
    }
  });
  return applied;
}
