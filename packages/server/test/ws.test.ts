import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { countWinningPlans } from '@dopamine/game-runtime';
import { attachWs } from '../src/ws';
import { boot, type Ctx } from './helpers';

let ctx: Ctx; let server: Server; let port: number;
beforeAll(async () => {
  ctx = await boot();
  server = serve({ fetch: ctx.app.fetch, port: 0 }) as unknown as Server;
  attachWs(server, ctx.db, ctx.hub);
  await new Promise((r) => server.once('listening', r));
  port = (server.address() as AddressInfo).port;
}, 60_000);
afterAll(() => { server.close(); });

function open(code: string, token: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?code=${code}`, { headers: { authorization: `Bearer ${token}` } });
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const ready = new Promise<void>((res, rej) => { ws.once('open', () => res()); ws.once('unexpected-response', (_q, r) => rej(new Error(`HTTP ${r.statusCode}`))); ws.once('error', rej); });
  const waitFor = async (pred: (m: any) => boolean, ms = 3000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 15)); }
    throw new Error('timeout waiting for message');
  };
  return { ws, msgs, ready, waitFor };
}

describe('websocket transport', () => {
  it('rejects unauthenticated, non-member and malformed connections', async () => {
    const a = await ctx.register('wa'); const x = await ctx.register('wx');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'getaway-plan' }, a.token)).body.room;
    await expect(open(room.code, 'bad-token').ready).rejects.toThrow(/401/);
    await expect(open(room.code, x.token).ready).rejects.toThrow(/403/);
    await expect(open('NOPE', a.token).ready).rejects.toThrow(/400/);
  });

  it('plays a full round over real sockets', async () => {
    const a = await ctx.register('wa'); const b = await ctx.register('wb');
    const room = (await ctx.api('POST', '/rooms', { gameSlug: 'old-town-run' }, a.token)).body.room;
    await ctx.api('POST', `/rooms/${room.code}/join`, undefined, b.token);
    await ctx.api('POST', `/rooms/${room.code}/ready`, { ready: true }, b.token);
    const A = open(room.code, a.token); const B = open(room.code, b.token);
    await Promise.all([A.ready, B.ready]);
    await A.waitFor((m) => m.t === 'room' && m.room.members.every((x: any) => x.connection === 'CONNECTED'));
    expect((await ctx.api('POST', `/rooms/${room.code}/start`, undefined, a.token)).status).toBe(200);
    const av = (await A.waitFor((m) => m.t === 'game')).view; const bv = (await B.waitFor((m) => m.t === 'game')).view;
    const nav = av.role === 'NAVIGATOR' ? av : bv; const drvSock = av.role === 'DRIVER' ? A : B;
    // garbage and oversized frames do not crash anything
    drvSock.ws.send('not json'); drvSock.ws.send(JSON.stringify({ t: 'action', action: { type: 'MOVE', direction: 'UP', actionId: 'q' } }));
    await drvSock.waitFor((m) => m.t === 'rejected' && m.code === 'INVALID_ACTION');
    const plan = countWinningPlans(nav.map, nav.totalTurns)[0]!;
    plan.forEach((d, i) => drvSock.ws.send(JSON.stringify({ t: 'action', action: { type: 'MOVE', actionId: `w${i}`, direction: d } })));
    const done = await A.waitFor((m) => m.t === 'game' && m.view.phase === 'COMPLETED');
    expect(done.view.outcome).toMatchObject({ result: 'WIN', simulated: true, prize: null });
    // closing a socket marks the player disconnected in the lobby snapshot
    B.ws.close();
    const snap = await A.waitFor((m) => m.t === 'room' && m.room.status === 'FINISHED' && m.room.members.some((x: any) => x.connection === 'DISCONNECTED'));
    expect(snap.room.members.find((x: any) => x.connection === 'DISCONNECTED')).toBeTruthy();
    A.ws.close();
  });
});
