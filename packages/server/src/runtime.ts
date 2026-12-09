import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, migrate } from './db.js';
import { Hub } from './hub.js';
import { seedBase, seedDemo } from './seed.js';

export async function createRuntime() {
  const cfg = loadConfig();
  if (process.env.VERCEL && !cfg.databaseUrl) {
    throw new Error('DATABASE_URL is required when running on Vercel.');
  }

  const db = await createDb({ url: cfg.databaseUrl, dir: cfg.pgliteDir });
  try {
    const applied = await migrate(db);
    if (applied.length) console.log('Applied migrations:', applied.join(', '));
    await seedBase(db);
    if (cfg.seedDemo) {
      await seedDemo(db, process.env.ADMIN_PASSWORD);
      console.log('Demo data ready. Set SEED_DEMO=false in production.');
    }

    const hub = new Hub(db);
    await hub.recover();
    await hub.start();
    const app = createApp({ db, hub, cfg });
    return { app, cfg, db, hub };
  } catch (error) {
    await db.close();
    throw error;
  }
}
