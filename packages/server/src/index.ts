import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { createRuntime } from './runtime.js';
import { attachWs } from './ws.js';

const { app, cfg, db, hub } = await createRuntime();
const server = serve({ fetch: app.fetch, port: cfg.port }, (i) => console.log(`Dopamine server on http://localhost:${i.port}`));
attachWs(server as unknown as Server, db, hub);

const shutdown = async () => {
  await hub.stop();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
