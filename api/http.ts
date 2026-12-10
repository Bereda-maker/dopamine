import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRuntime } from '../packages/server/src/runtime.js';

const { app } = await createRuntime();
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade', 'host',
]);

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  try {
    const proto = String(request.headers['x-forwarded-proto'] ?? 'https').split(',')[0]!.trim();
    const host = String(request.headers['x-forwarded-host'] ?? request.headers.host ?? 'localhost').split(',')[0]!.trim();
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value === undefined || HOP_BY_HOP.has(name.toLowerCase())) continue;
      for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
    }
    const method = request.method ?? 'GET';
    const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(request) as ReadableStream<Uint8Array>;
    const webRequest = new Request(`${proto}://${host}${request.url ?? '/'}`, {
      method,
      headers,
      body,
      ...(body ? { duplex: 'half' as const } : {}),
    });
    const result = await app.fetch(webRequest);
    response.statusCode = result.status;
    result.headers.forEach((value, name) => response.setHeader(name, value));
    if (method === 'HEAD') {
      response.end();
      return;
    }
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error('Vercel HTTP adapter failed', error);
    if (response.headersSent) {
      response.destroy(error instanceof Error ? error : undefined);
      return;
    }
    response.statusCode = 500;
    response.setHeader('content-type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.' } }));
  }
}
