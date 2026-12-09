import { createServer } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { createRuntime } from '../packages/server/src/runtime.js';
import { attachWs } from '../packages/server/src/ws.js';

const { app, db, hub } = await createRuntime();
const server = createServer(getRequestListener(app.fetch));
attachWs(server, db, hub);

export default server;
