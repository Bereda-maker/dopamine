import { countWinningPlans } from '@dopamine/game-runtime';
import type { GameSpec } from '@dopamine/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createDb, migrate, type Db } from '../src/db';
import { Hub } from '../src/hub';
import { seedBase, seedDemo } from '../src/seed';
import { OfflineProvider, type LlmInput, type LlmProvider } from '../src/ai';

export class FakeClient {
  msgs: any[] = [];
  closed = false;
  send(d: string) { this.msgs.push(JSON.parse(d)); }
  close() { this.closed = true; }
  last(t: string) { return [...this.msgs].reverse().find((m) => m.t === t); }
}

export async function boot() {
  const db = await createDb();
  await migrate(db);
  await seedBase(db);
  await seedDemo(db, 'Admin-Test-Password-1');
  const clock = { t: Date.now() };
  const hub = new Hub(db, () => clock.t);
  const cfg = loadConfig({ PUBLIC_URL: 'http://localhost:8787', BILLING_MODE: 'test' });
  const offline = new OfflineProvider();
  const llm: LlmProvider & { impl?: (i: LlmInput) => Promise<{ text: string }> } = { name: 'test-llm', generate(i) { return llm.impl ? llm.impl(i) : offline.generate(i); } };
  const app = createApp({ db, hub, cfg, provider: llm, limits: { global: 100000, auth: 100000, ai: 100000 } });
  let n = 0;
  const api = async (method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api${path}`, {
      method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json as any };
  };
  const register = async (name?: string) => {
    const username = `${name ?? 'u'}${++n}${Math.random().toString(36).slice(2, 5)}`.slice(0, 20);
    const r = await api('POST', '/auth/register', { email: `${username}@test.dev`, username, password: 'correct-horse-battery', ageAttested: true });
    if (r.status !== 201) throw new Error(`register failed ${JSON.stringify(r.body)}`);
    return { token: r.body.token as string, id: r.body.me.id as string, username };
  };
  const login = async (email: string, password: string) => (await api('POST', '/auth/login', { email, password })).body.token as string;
  const adminLogin = () => login('admin@dopamine.local', 'Admin-Test-Password-1');
  /** Registers a player and gets them approved as a creator. */
  const makeCreator = async (name = 'cr') => {
    const u = await register(name); const admin = await adminLogin();
    const handle = `${name}_${Math.random().toString(36).slice(2, 8)}`;
    await api('POST', '/creator/apply', { displayName: 'Maker', handle, bio: 'I make small co-op games.', experience: 'Shipped a few small games.', agreementAccepted: true }, u.token);
    const app = (await api('GET', '/admin/creators', undefined, admin)).body.applications.find((a: any) => a.handle === handle);
    await api('POST', `/admin/applications/${app.id}/decide`, { decision: 'APPROVE' }, admin);
    const creatorId = (await db.query('SELECT id FROM creators WHERE handle=$1', [handle])).rows[0].id as string;
    return { ...u, creatorId, admin };
  };
  return { db, hub, app, api, clock, register, login, cfg, llm, adminLogin, makeCreator };
}
export type Ctx = Awaited<ReturnType<typeof boot>>;

/** Creates a room as `host`, has `guest` join and ready up, connects fake sockets and starts the round. */
export async function startRound(ctx: Ctx, host: { token: string; id: string }, guest: { token: string; id: string }, slug = 'getaway-plan') {
  const created = await ctx.api('POST', '/rooms', { gameSlug: slug }, host.token);
  if (created.status !== 201) throw new Error(JSON.stringify(created.body));
  const code = created.body.room.code as string;
  await ctx.api('POST', `/rooms/${code}/join`, undefined, guest.token);
  await ctx.api('POST', `/rooms/${code}/ready`, { ready: true }, guest.token);
  const roomId = created.body.room.id as string;
  const hc = new FakeClient(); const gc = new FakeClient();
  await ctx.hub.connect(roomId, host.id, hc); await ctx.hub.connect(roomId, guest.id, gc);
  const start = await ctx.api('POST', `/rooms/${code}/start`, undefined, host.token);
  if (start.status !== 200) throw new Error(JSON.stringify(start.body));
  return { code, roomId, hc, gc, sessionId: start.body.sessionId as string };
}

let aid = 0;
/** Plays the unique winning route using the navigator's map. */
export async function playToWin(ctx: Ctx, round: { roomId: string; hc: FakeClient; gc: FakeClient }, host: { id: string }, guest: { id: string }) {
  const views = [{ u: host.id, c: round.hc }, { u: guest.id, c: round.gc }].map((x) => ({ ...x, v: x.c.last('game').view }));
  const nav = views.find((x) => x.v.role === 'NAVIGATOR')!; const drv = views.find((x) => x.v.role === 'DRIVER')!;
  const plan = countWinningPlans(nav.v.map, nav.v.totalTurns)[0]!;
  for (const dir of plan) await ctx.hub.handleAction(round.roomId, drv.u, { type: 'MOVE', actionId: `a${++aid}`, direction: dir });
  return { navigatorId: nav.u, driverId: drv.u, plan };
}

export function makeSpec(base: any, title: string): GameSpec {
  return {
    schemaVersion: 1, template: 'getaway-plan',
    meta: { title, tagline: 'A tight little escape', description: 'Escape the old quarter together before the boat leaves.', objective: 'Reach the dock in three turns', howToPlay: 'Navigator calls the route. Driver picks roads.', category: 'Puzzle', tags: ['test'], estimatedMinutes: 3 },
    roles: { driver: { label: 'Driver', description: 'Steers' }, navigator: { label: 'Navigator', description: 'Reads the map' } },
    rules: { turns: 3, turnSeconds: 30, maxCallsPerTurn: 5 }, map: JSON.parse(JSON.stringify(base)),
  };
}
export const sql = (db: Db, q: string, p: unknown[] = []) => db.query(q, p);
