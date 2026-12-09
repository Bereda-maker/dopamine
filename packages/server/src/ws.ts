import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { createLimiter } from '@dopamine/core';
import { tokenFromRequest, userFromToken } from './auth.js';
import type { Db } from './db.js';
import type { Hub } from './hub.js';
import { loadRoom } from './rooms.js';

export function attachWs(server: Server, db: Db, hub: Hub) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on('upgrade', async (req, socket, head) => {
    const reject = (code: number, msg: string) => { socket.write(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
    try {
      const url = new URL(req.url ?? '', 'http://x');
      if (url.pathname !== '/ws') return reject(404, 'Not Found');
      const origin = req.headers.origin;
      if (origin) { let ok = false; try { ok = new URL(origin).host === req.headers.host; } catch { /* invalid */ } if (!ok) return reject(403, 'Forbidden'); }
      const hdr = { header: (n: string) => (req.headers[n.toLowerCase()] as string | undefined) };
      const token = tokenFromRequest(hdr, req.headers.cookie) ?? url.searchParams.get('token') ?? undefined;
      const user = await userFromToken(db, token);
      if (!user) return reject(401, 'Unauthorized');
      const room = await loadRoom(db, url.searchParams.get('code') ?? '');
      const member = await db.query('SELECT 1 FROM room_members WHERE room_id=$1 AND user_id=$2 AND left_at IS NULL', [room.id, user.id]);
      if (!member.rows.length) return reject(403, 'Forbidden');
      wss.handleUpgrade(req, socket, head, (ws) => bind(ws, room.id, user.id));
    } catch { reject(400, 'Bad Request'); }
  });

  function bind(ws: WebSocket, roomId: string, userId: string) {
    const client = { send: (d: string) => { if (ws.readyState === ws.OPEN) ws.send(d); }, close: () => ws.close(4000, 'closed') };
    const limit = createLimiter(40, 5000);
    let alive = true;
    ws.on('pong', () => { alive = true; });
    const hb = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); void hub.heartbeat(roomId, userId); }, 20_000);
    void hub.connect(roomId, userId, client);
    ws.on('message', async (data) => {
      if (!limit('m')) return client.send(JSON.stringify({ t: 'rejected', code: 'RATE_LIMITED', message: 'Slow down.' }));
      let msg: { t?: string; action?: unknown };
      try { msg = JSON.parse(data.toString()); } catch { return; }
      if (msg.t === 'ping') return client.send(JSON.stringify({ t: 'pong' }));
      if (msg.t === 'action') {
        const st = (await db.query<{ status: string }>('SELECT status FROM users WHERE id=$1', [userId])).rows[0]?.status;
        if (st === 'SUSPENDED' || st === 'DELETED') return client.send(JSON.stringify({ t: 'rejected', code: 'ACCOUNT_SUSPENDED', message: 'Your account cannot take actions.' }));
        await hub.handleAction(roomId, userId, msg.action);
      }
    });
    ws.on('close', () => { clearInterval(hb); void hub.disconnect(roomId, userId, client); });
    ws.on('error', () => ws.terminate());
  }
  return wss;
}
