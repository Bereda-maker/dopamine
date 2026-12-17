import { randomBytes } from 'node:crypto';
import {
  abandonSession, applyPlayerAction, createSession, markDisconnected, markReconnected, tick, viewFor,
  type GameEvent, type GetawayState, type Result,
} from '@dopamine/game-runtime';
import { specToRuntime, type GameSpec } from '@dopamine/core';
import type { Db } from './db.js';
import { ApiError, track } from './lib.js';

export interface Client { send(data: string): void; close(): void }
interface Live { sessionId: string; state: GetawayState; isTest: boolean; gameId: string; persistedSeq: number }
type HubHintMessage =
  | { id: number; userId: string; username: string; displayName: string; avatarColor: string; avatarUrl: string | null; body: string; createdAt: Date | string }
  | { userId: string; reason: 'KICKED' | 'LEFT' | 'CLOSED' };

const EXPIRY_MS = 2 * 60 * 60 * 1000;
export { EXPIRY_MS };

/** Owns live sessions and sockets. All mutation of a room's live state is serialised per room. */
export class Hub {
  private clients = new Map<string, Map<string, Set<Client>>>(); // roomId -> userId -> sockets
  private live = new Map<string, Live>();
  private locks = new Map<string, Promise<unknown>>();
  private timer?: NodeJS.Timeout;
  private lastSweep = 0;
  private lastHeartbeat = 0;
  private instanceId = randomBytes(12).toString('hex');
  private unlisten?: () => Promise<void>;

  constructor(private db: Db, private now: () => number = Date.now) {}

  async start(intervalMs = 500) {
    const ext = this.db as Db & { listen?: (channel: string, handler: (payload: string) => void) => Promise<() => Promise<void>>; notify?: (channel: string, payload: string) => Promise<void> };
    if (ext.listen && !this.unlisten) this.unlisten = await ext.listen('hub_state', (payload) => {
      try {
        const hint = JSON.parse(payload) as { instanceId?: string; roomId?: string; type?: string; message?: HubHintMessage };
        if (!hint.roomId || hint.instanceId === this.instanceId) return;
        void this.receiveHint(hint).catch(() => {});
      } catch { /* malformed hint */ }
    });
    this.timer = setInterval(() => void this.tickAll().catch(() => {}), intervalMs); this.timer.unref?.();
    await this.heartbeat();
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    await this.db.query('DELETE FROM room_presence WHERE instance_id=$1', [this.instanceId]).catch(() => {});
    if (this.unlisten) { await this.unlisten(); this.unlisten = undefined; }
  }

  async heartbeat(roomId?: string, userId?: string) {
    if (roomId && userId) {
      await this.db.query('UPDATE room_presence SET last_seen=now() WHERE room_id=$1 AND user_id=$2 AND instance_id=$3', [roomId, userId, this.instanceId]).catch(() => {});
      return;
    }
    for (const [roomId, users] of this.clients) {
      for (const [userId, sockets] of users) {
        if (sockets.size) await this.db.query('UPDATE room_presence SET last_seen=now() WHERE room_id=$1 AND user_id=$2 AND instance_id=$3', [roomId, userId, this.instanceId]).catch(() => {});
      }
    }
  }
  private async hint(roomId: string, type = 'room', message?: unknown) {
    const notify = (this.db as Db & { notify?: (channel: string, payload: string) => Promise<void> }).notify;
    if (!notify) return;
    try {
      const payload = JSON.stringify({ instanceId: this.instanceId, roomId, type, ...(message ? { message } : {}) });
      if (Buffer.byteLength(payload, 'utf8') < 7900) await notify.call(this.db, 'hub_state', payload);
    } catch { /* optional */ }
  }
  private async receiveHint(hint: { roomId?: string; type?: string; message?: HubHintMessage }) {
    const roomId = hint.roomId!;
    if (hint.type === 'drop' && hint.message && 'reason' in hint.message) {
      const { userId, reason } = hint.message;
      this.sendTo(roomId, userId, { t: 'closed', reason });
      for (const c of this.clients.get(roomId)?.get(userId) ?? []) { try { c.close(); } catch { /* ignore */ } }
      this.clients.get(roomId)?.delete(userId);
      await this.db.query('DELETE FROM room_presence WHERE room_id=$1 AND user_id=$2 AND instance_id=$3', [roomId, userId, this.instanceId]).catch(() => {});
      return;
    }
    if (hint.type === 'close') {
      for (const userId of this.clients.get(roomId)?.keys() ?? []) {
        this.sendTo(roomId, userId, { t: 'closed', reason: 'CLOSED' });
        for (const c of this.clients.get(roomId)?.get(userId) ?? []) { try { c.close(); } catch { /* ignore */ } }
      }
      this.clients.delete(roomId);
      this.live.delete(roomId);
      await this.db.query('DELETE FROM room_presence WHERE room_id=$1 AND instance_id=$2', [roomId, this.instanceId]).catch(() => {});
      return;
    }
    if (hint.type === 'chat' && hint.message && 'id' in hint.message) { await this.broadcastChat(roomId, hint.message); return; }
    const snap = await this.snapshot(roomId);
    if (snap) for (const userId of this.clients.get(roomId)?.keys() ?? []) this.sendTo(roomId, userId, { t: 'room', room: snap });
    const live = await this.hydrate(roomId);
    if (live) this.pushGame(roomId, live, []);
  }
  private async hydrate(roomId: string, broadcast = false) {
    const row = (await this.db.query<{ id: string; state: GetawayState; is_test: boolean; game_id: string }>(
      `SELECT id,state,is_test,game_id FROM game_sessions WHERE room_id=$1 ORDER BY started_at DESC LIMIT 1`, [roomId])).rows[0];
    if (!row) { this.live.delete(roomId); return undefined; }
    const state = typeof row.state === 'string' ? JSON.parse(row.state) as GetawayState : row.state;
    const live = this.live.get(roomId);
    const target: Live = live?.sessionId === row.id ? live : { sessionId: row.id, state, isTest: row.is_test, gameId: row.game_id, persistedSeq: 0 };
    target.state = state; this.live.set(roomId, target);
    if (broadcast) this.pushGame(roomId, target, []);
    return target;
  }
  private async mutate(roomId: string, sessionId: string, compute: (state: GetawayState) => Extract<Result, { ok: true }> | undefined) {
    let applied: { live: Live; events: GameEvent[] } | undefined;
    await this.db.tx(async (t) => {
      const row = (await t.query<{ state: GetawayState; is_test: boolean; game_id: string }>('SELECT state,is_test,game_id FROM game_sessions WHERE id=$1 FOR UPDATE', [sessionId])).rows[0];
      if (!row) return;
      const state = typeof row.state === 'string' ? JSON.parse(row.state) as GetawayState : row.state;
      const res = compute(state);
      if (!res) { const old = this.live.get(roomId); if (old?.sessionId === sessionId) old.state = state; return; }
      const ended = res.state.phase !== 'IN_PROGRESS';
      await t.query('UPDATE game_sessions SET state=$2::jsonb, status=$3, result=$4::jsonb, ended_at=$5 WHERE id=$1', [sessionId, JSON.stringify(res.state), res.state.phase, res.state.outcome ? JSON.stringify(res.state.outcome) : null, ended ? new Date(res.state.endedAt ?? this.now()) : null]);
      for (const e of res.events) await t.query('INSERT INTO game_events (session_id, seq, type, payload) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING', [sessionId, e.seq, e.type, JSON.stringify(e)]);
      if (ended) await t.query(`UPDATE game_rooms SET status='FINISHED', last_activity_at=now() WHERE id=$1 AND status='IN_GAME'`, [roomId]);
      const old = this.live.get(roomId);
      const target: Live = old?.sessionId === sessionId ? old : { sessionId, state, isTest: row.is_test, gameId: row.game_id, persistedSeq: 0 };
      target.state = res.state; this.live.set(roomId, target); applied = { live: target, events: res.events };
    });
    if (applied) {
      const ended = applied.live.state.phase !== 'IN_PROGRESS';
      if (ended && !applied.live.isTest) await track(this.db, applied.live.state.phase === 'COMPLETED' ? 'session_completed' : 'session_abandoned', null, applied.live.gameId, { sessionId, result: applied.live.state.outcome?.result });
      this.pushGame(roomId, applied.live, applied.events);
      if (ended || applied.events.some((e) => e.type === 'PLAYER_DISCONNECTED' || e.type === 'PLAYER_RECONNECTED')) await this.roomChanged(roomId);
      else await this.hint(roomId);
    }
    return applied;
  }

  private serial<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(roomId) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    this.locks.set(roomId, next);
    return next.finally(() => { if (this.locks.get(roomId) === next) this.locks.delete(roomId); });
  }

  isOnline(roomId: string, userId: string) { return (this.clients.get(roomId)?.get(userId)?.size ?? 0) > 0; }
  hasLive(roomId: string) { return this.live.get(roomId)?.state.phase === 'IN_PROGRESS'; }

  private sendTo(roomId: string, userId: string, msg: unknown) {
    const data = JSON.stringify(msg);
    for (const c of this.clients.get(roomId)?.get(userId) ?? []) { try { c.send(data); } catch { /* socket gone */ } }
  }
  private async memberIds(roomId: string): Promise<string[]> {
    return (await this.db.query<{ user_id: string }>('SELECT user_id FROM room_members WHERE room_id=$1 AND left_at IS NULL', [roomId])).rows.map((r) => r.user_id);
  }

  // ---------- room snapshots ----------
  async snapshot(roomId: string) {
    const r = (await this.db.query(
      `SELECT r.id, r.code, r.status, r.is_test, r.role_preference, r.expires_at, r.host_id, g.id AS game_id, g.slug, g.title, g.max_players, g.min_players, g.accent_hue,
         (SELECT id FROM game_sessions s WHERE s.room_id = r.id ORDER BY s.started_at DESC LIMIT 1) AS session_id
       FROM game_rooms r JOIN games g ON g.id = r.game_id WHERE r.id = $1`, [roomId])).rows[0];
    if (!r) return null;
    const ms = (await this.db.query(
      `SELECT m.user_id, m.ready, m.joined_at, u.username, p.display_name, p.avatar_color, p.avatar_url FROM room_members m JOIN users u ON u.id=m.user_id JOIN user_profiles p ON p.user_id=u.id
       WHERE m.room_id=$1 AND m.left_at IS NULL ORDER BY m.joined_at`, [roomId])).rows;
    const members = await Promise.all(ms.map(async (m) => {
      const presence = (await this.db.query("SELECT 1 FROM room_presence WHERE room_id=$1 AND user_id=$2 AND last_seen > now()-interval '45 seconds' LIMIT 1", [roomId, m.user_id])).rows.length > 0;
      const online = this.isOnline(roomId, m.user_id) || presence;
      const isHost = m.user_id === r.host_id;
      return {
        userId: m.user_id, username: m.username, displayName: m.display_name, avatarColor: m.avatar_color, avatarUrl: m.avatar_url, isHost, ready: isHost ? true : m.ready, connection: online ? 'CONNECTED' : 'DISCONNECTED',
        lobbyStatus: !online ? 'DISCONNECTED' : (isHost || m.ready) ? 'READY' : 'WAITING',
      };
    }));
    return {
      id: r.id, code: r.code, status: r.status, isTest: r.is_test, rolePreference: r.role_preference, expiresAt: r.expires_at, hostId: r.host_id,
      game: { id: r.game_id, slug: r.slug, title: r.title, minPlayers: r.min_players, maxPlayers: r.max_players, accentHue: r.accent_hue },
      members, sessionId: r.session_id,
      canStart: r.status === 'LOBBY' && members.length === r.max_players && members.every((m) => m.ready && m.connection === 'CONNECTED'),
    };
  }

  async roomChanged(roomId: string) {
    const snap = await this.snapshot(roomId);
    if (!snap) return;
    for (const userId of this.clients.get(roomId)?.keys() ?? []) this.sendTo(roomId, userId, { t: 'room', room: snap });
    await this.hint(roomId, 'room');
  }

  async chatPosted(roomId: string, msg: { id: number; userId: string; username: string; displayName: string; avatarColor: string; avatarUrl: string | null; body: string; createdAt: Date }) {
    await this.broadcastChat(roomId, msg);
    await this.hint(roomId, 'chat', msg);
  }
  private async broadcastChat(roomId: string, msg: { id: number; userId: string; username: string; displayName: string; avatarColor: string; avatarUrl: string | null; body: string; createdAt: Date | string }) {
    for (const userId of this.clients.get(roomId)?.keys() ?? []) {
      const blocked = (await this.db.query('SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=$2', [userId, msg.userId])).rows.length > 0;
      if (!blocked) this.sendTo(roomId, userId, { t: 'chat', message: msg });
    }
  }

  // ---------- connections ----------
  async connect(roomId: string, userId: string, client: Client) {
    await this.serial(roomId, async () => {
      const byUser = this.clients.get(roomId) ?? new Map<string, Set<Client>>();
      this.clients.set(roomId, byUser);
      const set = byUser.get(userId) ?? new Set<Client>();
      const wasOffline = set.size === 0;
      set.add(client); byUser.set(userId, set);
      await this.db.query('INSERT INTO room_presence (room_id,user_id,instance_id,last_seen) VALUES ($1,$2,$3,now()) ON CONFLICT (room_id,user_id,instance_id) DO UPDATE SET last_seen=now()', [roomId, userId, this.instanceId]).catch(() => {});
      let live = this.live.get(roomId);
      if (wasOffline || !live) live = await this.hydrate(roomId);
      if (live && wasOffline) await this.mutate(roomId, live.sessionId, (state) => { const r = markReconnected(state, userId, this.now()); return r.ok ? r : undefined; });
      const snap = await this.snapshot(roomId);
      if (snap) client.send(JSON.stringify({ t: 'room', room: snap }));
      if (live) client.send(JSON.stringify({ t: 'game', view: viewFor(live.state, userId), events: [], now: this.now() }));
      if (wasOffline) await this.roomChanged(roomId);
    });
  }

  async disconnect(roomId: string, userId: string, client: Client) {
    await this.serial(roomId, async () => {
      const set = this.clients.get(roomId)?.get(userId);
      if (!set) return;
      set.delete(client);
      if (set.size > 0) return;
      this.clients.get(roomId)!.delete(userId);
      await this.db.query('DELETE FROM room_presence WHERE room_id=$1 AND user_id=$2 AND instance_id=$3', [roomId, userId, this.instanceId]).catch(() => {});
      const anotherLease = (await this.db.query("SELECT 1 FROM room_presence WHERE room_id=$1 AND user_id=$2 AND last_seen > now()-interval '45 seconds' LIMIT 1", [roomId, userId])).rows.length > 0;
      const live = this.live.get(roomId);
      if (!anotherLease && live && live.state.phase === 'IN_PROGRESS') {
        await this.mutate(roomId, live.sessionId, (state) => { const r = markDisconnected(state, userId, this.now()); return r.ok ? r : undefined; });
      } else await this.roomChanged(roomId);
    });
  }

  /** Remove all sockets for a user (kicked/left) and tell them why. */
  dropUser(roomId: string, userId: string, reason: 'KICKED' | 'LEFT' | 'CLOSED') {
    this.sendTo(roomId, userId, { t: 'closed', reason });
    for (const c of this.clients.get(roomId)?.get(userId) ?? []) { try { c.close(); } catch { /* ignore */ } }
    this.clients.get(roomId)?.delete(userId);
    void this.db.query('DELETE FROM room_presence WHERE room_id=$1 AND user_id=$2 AND instance_id=$3', [roomId, userId, this.instanceId]).catch(() => {});
    void this.hint(roomId, 'drop', { userId, reason });
  }

  // ---------- gameplay ----------
  async startSession(roomId: string, hostId: string, spec: GameSpec, gameId: string, versionId: string, isTest: boolean): Promise<string> {
    return this.serial(roomId, async () => {
      const room = (await this.db.query<{ status: string; role_preference: string; host_id: string }>('SELECT status, role_preference, host_id FROM game_rooms WHERE id=$1', [roomId])).rows[0];
      if (!room || room.status !== 'LOBBY') throw new ApiError(409, 'ROOM_NOT_STARTABLE', 'This room cannot start a round right now.');
      const ids = await this.memberIds(roomId);
      if (ids.length !== 2) throw new ApiError(409, 'NEED_TWO_PLAYERS', 'Two players are needed to start.');
      const other = ids.find((i) => i !== hostId)!;
      const seed = randomBytes(8).toString('hex');
      const rt = specToRuntime(spec);
      const driverId = room.role_preference === 'HOST_DRIVER' ? hostId : room.role_preference === 'HOST_NAVIGATOR' ? other : undefined;
      const sessionId = (await this.db.query<{ id: string }>('SELECT gen_random_uuid() AS id')).rows[0]!.id;
      const state = createSession({ sessionId, seed, playerIds: [hostId, other], now: this.now(), config: rt.config, map: rt.map, driverId });
      await this.db.tx(async (t) => {
        const locked = (await t.query<{ status: string; role_preference: string; host_id: string }>('SELECT status, role_preference, host_id FROM game_rooms WHERE id=$1 FOR UPDATE', [roomId])).rows[0];
        const currentIds = (await t.query<{ user_id: string; ready: boolean }>('SELECT user_id,ready FROM room_members WHERE room_id=$1 AND left_at IS NULL ORDER BY joined_at', [roomId])).rows;
        if (!locked || locked.status !== 'LOBBY' || locked.host_id !== hostId || currentIds.length !== 2 || !currentIds.some((m) => m.user_id === hostId) || currentIds.some((m) => m.user_id !== hostId && !m.ready)) throw new ApiError(409, 'ROOM_NOT_STARTABLE', 'This room cannot start a round right now.');
        const connected = new Set((await t.query<{ user_id: string }>(`SELECT DISTINCT user_id FROM room_presence WHERE room_id=$1 AND last_seen > now()-interval '45 seconds'`, [roomId])).rows.map((m) => m.user_id));
        if (currentIds.some((m) => !connected.has(m.user_id))) throw new ApiError(409, 'PLAYER_OFFLINE', 'A player is disconnected. Wait for them to reconnect.');
        await t.query(`INSERT INTO game_sessions (id, room_id, game_id, version_id, is_test, state) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`, [sessionId, roomId, gameId, versionId, isTest, JSON.stringify(state)]);
        for (const p of state.players) await t.query('INSERT INTO game_players (session_id, user_id, role, is_host) VALUES ($1,$2,$3,$4)', [sessionId, p.id, p.role, p.id === hostId]);
        await t.query(`UPDATE game_rooms SET status='IN_GAME', last_activity_at=now() WHERE id=$1`, [roomId]);
      });
      const live: Live = { sessionId, state, isTest, gameId, persistedSeq: 0 };
      this.live.set(roomId, live);
      if (!isTest) await track(this.db, 'session_started', hostId, gameId, { sessionId });
      await this.roomChanged(roomId);
      this.pushGame(roomId, live, []);
      return sessionId;
    });
  }

  async handleAction(roomId: string, userId: string, raw: unknown) {
    await this.serial(roomId, async () => {
      const live = await this.hydrate(roomId);
      if (!live) return this.sendTo(roomId, userId, { t: 'rejected', code: 'SESSION_NOT_ACTIVE', message: 'There is no round in progress.' });
      let failure: { code: string; message: string } | undefined;
      await this.mutate(roomId, live.sessionId, (state) => {
        const res = applyPlayerAction(state, userId, raw, this.now());
        if (!res.ok) { failure = res.error; return res.state !== state ? { ok: true, state: res.state, events: [] } : undefined; }
        return res.duplicate ? undefined : res;
      });
      if (failure) {
        const actionId = typeof raw === 'object' && raw ? (raw as { actionId?: unknown }).actionId : undefined;
        this.sendTo(roomId, userId, { t: 'rejected', code: failure.code, message: failure.message, actionId });
      }
    });
  }

  async abandon(roomId: string) {
    await this.serial(roomId, async () => {
      const live = await this.hydrate(roomId);
      if (!live || live.state.phase !== 'IN_PROGRESS') return;
      await this.mutate(roomId, live.sessionId, (state) => { const r = abandonSession(state, this.now()); return r.ok ? r : undefined; });
    });
  }

  async tickAll() {
    for (const [roomId, live] of [...this.live.entries()]) {
      if (live.state.phase !== 'IN_PROGRESS') continue;
      await this.serial(roomId, async () => {
        const cur = this.live.get(roomId);
        if (!cur || cur.state.phase !== 'IN_PROGRESS') return;
        await this.mutate(roomId, cur.sessionId, (state) => { const r = tick(state, this.now()); return r.ok && r.state !== state ? r : undefined; });
      });
    }
    if (this.now() - this.lastHeartbeat > 15_000) { this.lastHeartbeat = this.now(); await this.heartbeat(); }
    if (this.now() - this.lastSweep > 60_000) {
      this.lastSweep = this.now();
      await this.db.query(`UPDATE game_rooms SET status='EXPIRED' WHERE expires_at < now() AND status IN ('LOBBY','FINISHED')`);
    }
  }

  private async apply(roomId: string, live: Live, res: Extract<Result, { ok: true }>) {
    live.state = res.state;
    const ended = live.state.phase !== 'IN_PROGRESS';
    await this.db.tx(async (t) => {
      await t.query('UPDATE game_sessions SET state=$2::jsonb, status=$3, result=$4::jsonb, ended_at=$5 WHERE id=$1', [
        live.sessionId, JSON.stringify(live.state), live.state.phase, live.state.outcome ? JSON.stringify(live.state.outcome) : null, ended ? new Date(live.state.endedAt ?? this.now()) : null,
      ]);
      for (const e of res.events) await t.query('INSERT INTO game_events (session_id, seq, type, payload) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING', [live.sessionId, e.seq, e.type, JSON.stringify(e)]);
      if (ended) await t.query(`UPDATE game_rooms SET status='FINISHED', last_activity_at=now() WHERE id=$1 AND status='IN_GAME'`, [roomId]);
    });
    if (ended && !live.isTest) await track(this.db, live.state.phase === 'COMPLETED' ? 'session_completed' : 'session_abandoned', null, live.gameId, { sessionId: live.sessionId, result: live.state.outcome?.result });
    this.pushGame(roomId, live, res.events);
    if (ended) await this.roomChanged(roomId);
    else if (res.events.some((e) => e.type === 'PLAYER_DISCONNECTED' || e.type === 'PLAYER_RECONNECTED')) await this.roomChanged(roomId);
  }

  private pushGame(roomId: string, live: Live, events: GameEvent[]) {
    for (const p of live.state.players) this.sendTo(roomId, p.id, { t: 'game', view: viewFor(live.state, p.id), events, now: this.now() });
  }

  /** Terminate sockets for a closed room. */
  async closeRoom(roomId: string) {
    await this.abandon(roomId);
    for (const userId of [...(this.clients.get(roomId)?.keys() ?? [])]) this.dropUser(roomId, userId, 'CLOSED');
    await this.hint(roomId, 'close');
    this.live.delete(roomId);
  }
  forgetLive(roomId: string) { const l = this.live.get(roomId); if (l && l.state.phase !== 'IN_PROGRESS') this.live.delete(roomId); }

  /** Boot recovery hydrates active sessions; durable games are never abandoned merely by restart. */
  async recover() {
    const rooms = (await this.db.query<{ room_id: string }>("SELECT DISTINCT room_id FROM game_sessions WHERE status='IN_PROGRESS'")).rows;
    for (const r of rooms) await this.hydrate(r.room_id);
  }
}
