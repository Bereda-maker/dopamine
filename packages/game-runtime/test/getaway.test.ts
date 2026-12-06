import { describe, expect, it } from 'vitest';
import {
  MAPS, abandonSession, applyPlayerAction, countWinningPlans, createSession, markDisconnected, markReconnected,
  parsePlayerAction, roadsFrom, tick, validateMap, viewFor, DEFAULT_CONFIG,
} from '../src';
import type { GetawayState, Result, Direction } from '../src';

const T0 = 1_000_000;
const mk = (mapId = 'harbor-loop', driverId = 'alice') =>
  createSession({ sessionId: 's1', seed: 'seed', playerIds: ['alice', 'bob'], now: T0, mapId, driverId });

function ok(r: Result): GetawayState {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
}
let n = 0;
const move = (s: GetawayState, who: string, d: Direction, now: number) =>
  applyPlayerAction(s, who, { type: 'MOVE', actionId: `a${++n}`, direction: d }, now);
const call = (s: GetawayState, who: string, d: Direction, now: number) =>
  applyPlayerAction(s, who, { type: 'CALL_DIRECTION', actionId: `a${++n}`, direction: d }, now);

describe('maps', () => {
  for (const m of MAPS) {
    it(`${m.id} is structurally valid`, () => expect(validateMap(m)).toEqual([]));
    it(`${m.id} has exactly one winning plan within 3 turns`, () => {
      expect(countWinningPlans(m, DEFAULT_CONFIG.turns)).toHaveLength(1);
    });
  }
});

describe('session creation', () => {
  it('is deterministic for a seed', () => {
    const a = createSession({ sessionId: 'x', seed: 'same', playerIds: ['a', 'b'], now: 0 });
    const b = createSession({ sessionId: 'x', seed: 'same', playerIds: ['a', 'b'], now: 0 });
    expect(a).toEqual(b);
  });
  it('assigns one driver and one navigator', () => {
    expect(mk().players.map((p) => p.role).sort()).toEqual(['DRIVER', 'NAVIGATOR']);
  });
  it('rejects identical players', () => {
    expect(() => createSession({ sessionId: 'x', seed: 's', playerIds: ['a', 'a'], now: 0 })).toThrow();
  });
});

describe('gameplay', () => {
  it('wins when the driver follows the unique plan (harbor-loop: N,N,E)', () => {
    let s = mk();
    s = ok(move(s, 'alice', 'N', T0 + 1000));
    s = ok(move(s, 'alice', 'N', T0 + 2000));
    const r = move(s, 'alice', 'E', T0 + 3000);
    s = ok(r);
    expect(s.phase).toBe('COMPLETED');
    expect(s.outcome).toEqual({ result: 'WIN', reason: 'DOCK_REACHED', simulated: true, prize: null });
  });

  it('a barrier wastes the turn and the car stays put', () => {
    let s = mk();
    s = ok(move(s, 'alice', 'E', T0 + 1)); // S -> B
    const r = move(s, 'alice', 'N', T0 + 2); // B -> C blocked on turn 2
    expect(r.ok && r.events.map((e) => e.type)).toContain('BARRIER_HIT');
    s = ok(r);
    expect(s.carNode).toBe('B');
    expect(s.turn).toBe(3);
  });

  it('loses after three turns without reaching the dock', () => {
    let s = mk();
    s = ok(move(s, 'alice', 'E', T0 + 1));
    s = ok(move(s, 'alice', 'W', T0 + 2));
    s = ok(move(s, 'alice', 'E', T0 + 3));
    expect(s.outcome?.result).toBe('LOSS');
    expect(s.outcome?.reason).toBe('BOAT_DEPARTED');
  });

  it('rejects a move onto a non-existent road without consuming the turn', () => {
    const s = mk();
    const r = move(s, 'alice', 'W', T0 + 1);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.code).toBe('NO_ROAD');
    expect(r.state.turn).toBe(1);
  });

  it('navigator cannot move; driver cannot call', () => {
    const s = mk();
    const a = move(s, 'bob', 'N', T0 + 1);
    const b = call(s, 'alice', 'N', T0 + 1);
    expect(!a.ok && a.error.code).toBe('NOT_YOUR_ROLE');
    expect(!b.ok && b.error.code).toBe('NOT_YOUR_ROLE');
  });

  it('strangers are rejected', () => {
    const r = move(mk(), 'mallory', 'N', T0 + 1);
    expect(!r.ok && r.error.code).toBe('UNKNOWN_PLAYER');
  });

  it('is idempotent for duplicate action ids', () => {
    const s = mk();
    const act = { type: 'MOVE', actionId: 'dup-1', direction: 'N' };
    const first = applyPlayerAction(s, 'alice', act, T0 + 1);
    const second = applyPlayerAction(ok(first), 'alice', act, T0 + 2);
    expect(second.ok && second.duplicate).toBe(true);
    expect(ok(second).turn).toBe(2); // not applied twice
  });

  it('rate-limits navigator calls per turn', () => {
    let s = mk();
    for (let i = 0; i < DEFAULT_CONFIG.maxCallsPerTurn; i++) s = ok(call(s, 'bob', 'N', T0 + 1));
    const r = call(s, 'bob', 'N', T0 + 2);
    expect(!r.ok && r.error.code).toBe('TOO_MANY_CALLS');
  });

  it('rejects actions after the round has ended', () => {
    let s = mk();
    s = ok(move(s, 'alice', 'N', T0 + 1));
    s = ok(move(s, 'alice', 'N', T0 + 2));
    s = ok(move(s, 'alice', 'E', T0 + 3));
    const r = move(s, 'alice', 'N', T0 + 4);
    expect(!r.ok && r.error.code).toBe('SESSION_NOT_ACTIVE');
  });

  it('validates untrusted payloads', () => {
    for (const bad of [null, 'x', {}, { type: 'MOVE' }, { type: 'MOVE', actionId: 'a', direction: 'UP' },
      { type: 'TELEPORT', actionId: 'a', direction: 'N' }, { type: 'MOVE', actionId: '', direction: 'N' },
      { type: 'MOVE', actionId: 'x'.repeat(65), direction: 'N' }]) {
      expect(parsePlayerAction(bad)).toBeNull();
    }
    const r = applyPlayerAction(mk(), 'alice', { type: 'MOVE', direction: 'N' }, T0 + 1);
    expect(!r.ok && r.error.code).toBe('INVALID_ACTION');
  });

  it('does not mutate the input state', () => {
    const s = mk();
    const snapshot = JSON.stringify(s);
    move(s, 'alice', 'N', T0 + 1);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});

describe('timers', () => {
  it('times out a turn and advances', () => {
    const s = ok(tick(mk(), T0 + DEFAULT_CONFIG.turnMs));
    expect(s.turn).toBe(2);
    expect(s.history[0]?.result).toBe('TIMEOUT');
  });
  it('three timeouts lose the round, even if tick is very late', () => {
    const s = ok(tick(mk(), T0 + 10 * DEFAULT_CONFIG.turnMs));
    expect(s.outcome?.result).toBe('LOSS');
    expect(s.history).toHaveLength(3);
  });
  it('a late move settles the timeout first and cannot sneak into the expired turn', () => {
    const r = move(mk(), 'alice', 'N', T0 + DEFAULT_CONFIG.turnMs + 5);
    const s = ok(r);
    expect(s.history[0]?.result).toBe('TIMEOUT');
    expect(s.history[1]?.result).toBe('MOVED');
    expect(s.turn).toBe(3);
    expect(r.ok && r.events.some((e) => e.type === 'TURN_TIMEOUT')).toBe(true);
  });
  it('tick is a no-op before the deadline', () => {
    const s = mk();
    expect(ok(tick(s, T0 + 10))).toBe(s);
  });
});

describe('disconnects', () => {
  it('freezes the clock and blocks actions while a player is away', () => {
    let s = ok(markDisconnected(mk(), 'bob', T0 + 5000));
    expect(s.pausedAt).toBe(T0 + 5000);
    const r = move(s, 'alice', 'N', T0 + 6000);
    expect(!r.ok && r.error.code).toBe('PAUSED');
    s = ok(tick(s, T0 + 20_000)); // within grace; turn deadline would have passed unpaused? (30s) not yet
    expect(s.phase).toBe('IN_PROGRESS');
  });
  it('gives back the frozen time on reconnect', () => {
    let s = ok(markDisconnected(mk(), 'bob', T0 + 5000));
    s = ok(markReconnected(s, 'bob', T0 + 25_000));
    expect(s.pausedAt).toBeNull();
    expect(s.turnDeadline).toBe(T0 + DEFAULT_CONFIG.turnMs + 20_000);
  });
  it('abandons the session after the grace period', () => {
    let s = ok(markDisconnected(mk(), 'bob', T0 + 1000));
    s = ok(tick(s, T0 + 1000 + DEFAULT_CONFIG.reconnectGraceMs));
    expect(s.phase).toBe('ABANDONED');
    expect(s.outcome?.reason).toBe('PLAYER_DISCONNECTED');
  });
  it('stays paused until both players are back', () => {
    let s = ok(markDisconnected(mk(), 'bob', T0 + 1000));
    s = ok(markDisconnected(s, 'alice', T0 + 2000));
    s = ok(markReconnected(s, 'bob', T0 + 3000));
    expect(s.pausedAt).not.toBeNull();
    s = ok(markReconnected(s, 'alice', T0 + 4000));
    expect(s.pausedAt).toBeNull();
  });
});

describe('information hiding', () => {
  it("driver view contains no map, barrier or position data while in progress", () => {
    const s = mk();
    const v = viewFor(s, 'alice')!;
    expect(v.role).toBe('DRIVER');
    const json = JSON.stringify(v);
    expect(json).not.toContain('barriers');
    expect(json).not.toContain('closesAtTurn');
    expect(json).not.toContain('"nodes"');
    expect(json).not.toContain('carNode');
    expect(json).not.toContain(s.seed);
    expect(v.reveal).toBeNull();
    if (v.role === 'DRIVER') {
      expect(v.availableDirections).toEqual([...roadsFrom(s.map, s.carNode).keys()].sort());
    }
  });
  it('navigator view includes the map and barrier schedule', () => {
    const v = viewFor(mk(), 'bob')!;
    expect(v.role).toBe('NAVIGATOR');
    expect(v.role === 'NAVIGATOR' && v.map.barriers.length).toBeGreaterThan(0);
  });
  it('event stream carries directions only, never node ids or barrier info', () => {
    const r = move(mk(), 'alice', 'E', T0 + 1);
    const json = JSON.stringify(r.ok && r.events);
    expect(json).not.toMatch(/"(from|to|node|carNode)"/);
  });
  it('reveals the map to the driver only after the round ends', () => {
    let s = mk();
    s = ok(move(s, 'alice', 'N', T0 + 1));
    s = ok(move(s, 'alice', 'N', T0 + 2));
    s = ok(move(s, 'alice', 'E', T0 + 3));
    expect(viewFor(s, 'alice')!.reveal?.map.id).toBe('harbor-loop');
  });
  it('returns null for non-participants', () => {
    expect(viewFor(mk(), 'mallory')).toBeNull();
  });
});

describe('abandon', () => {
  it('ends an in-progress session as abandoned and is a no-op afterwards', () => {
    const s = ok(abandonSession(mk(), T0 + 5));
    expect(s.phase).toBe('ABANDONED');
    expect(s.outcome).toMatchObject({ result: 'ABANDONED', simulated: true, prize: null });
    expect(abandonSession(s, T0 + 6).ok && (abandonSession(s, T0 + 6) as any).events).toEqual([]);
  });
});

describe('custom maps', () => {
  it('accepts a valid creator map and rejects an unwinnable one', () => {
    const custom = JSON.parse(JSON.stringify(MAPS[1]));
    expect(createSession({ sessionId: 'c', seed: 's', playerIds: ['a', 'b'], now: 0, map: custom }).map.id).toBe(MAPS[1]!.id);
    custom.barriers.push({ a: 'S', b: 'Y', closesAtTurn: 1 }, { a: 'S', b: 'A', closesAtTurn: 1 });
    expect(() => createSession({ sessionId: 'c', seed: 's', playerIds: ['a', 'b'], now: 0, map: custom })).toThrow(/not winnable/);
  });
});
