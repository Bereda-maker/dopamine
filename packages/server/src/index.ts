import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config';
import { createDb, migrate } from './db';
import { Hub } from './hub';
import { seedBase, seedDemo } from './seed';
import { attachWs } from './ws';

const cfg = loadConfig();
const db = await createDb({ url: cfg.databaseUrl, dir: cfg.pgliteDir });
const applied = await migrate(db);
if (applied.length) console.log('Applied migrations:', applied.join(', '));
await seedBase(db);
if (cfg.seedDemo) {
  await seedDemo(db, process.env.ADMIN_PASSWORD);
  console.log('Demo data ready. Sign in as admin@dopamine.local / sacha@dopamine.local (see README for passwords). Set SEED_DEMO=false in production.');
}
const hub = new Hub(db);
await hub.recover();
hub.start();
const app = createApp({ db, hub, cfg });
const server = serve({ fetch: app.fetch, port: cfg.port }, (i) => console.log(`Dopamine server on http://localhost:${i.port}`));
attachWs(server as unknown as Server, db, hub);
const shutdown = async () => { hub.stop(); await db.close(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
