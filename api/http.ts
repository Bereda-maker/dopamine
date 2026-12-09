import { getRequestListener } from '@hono/node-server';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRuntime } from '../packages/server/src/runtime.js';

const { app } = await createRuntime();
const handle = getRequestListener(app.fetch);

export default function handler(request: IncomingMessage, response: ServerResponse) {
  return handle(request, response);
}
