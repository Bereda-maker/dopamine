import { DEFAULT_CONFIG, DIRECTIONS } from './types.js';
import type {
  Direction, GameEvent, GetawayConfig, GetawayMap, GetawayState, Outcome, PlayerAction,
  PlayerState, PlayerViewWithReveal, Result, Role, ErrorCode, TurnRecord,
} from './types.js';
import { MAPS } from './maps.js';
import { hashSeed, mulberry32 } from './rng.js';
import { countWinningPlans, isBlocked, roadsFrom, validateMap } from './geometry.js';

const PROCESSED_CAP = 64;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export interface CreateSessionInput {
  sessionId: string;
  seed: string;
  playerIds: [string, string];
  now: number;
  config?: Partial<GetawayConfig>;
  /** Optional explicit roles; otherwise assigned from the seed. */
  driverId?: string;
  mapId?: string;
  /** Creator-supplied map. Must pass validateMap and be winnable. */
  map?: GetawayMap;
}

export function createSession(input: CreateSessionInput): GetawayState {
  const [p1, p2] = input.playerIds;
  if (!p1 || !p2 || p1 === p2) throw new Error('Getaway Plan needs exactly two distinct players');
  const rand = mulberry32(hashSeed(input.seed));
  const map = input.map ?? (input.mapId
    ? MAPS.find((m) => m.id === input.mapId)
    : MAPS[Math.floor(rand() * MAPS.length)]);
  if (!map) throw new Error(`Unknown map ${input.mapId}`);
  const driverId = input.driverId ?? (rand() < 0.5 ? p1 : p2);
  if (driverId !== p1 && driverId !== p2) throw new Error('driverId must be one of the players');
  const config = { ...DEFAULT_CONFIG, ...input.config };
  if (input.map) {
    const problems = validateMap(input.map);
    if (problems.length) throw new Error(`Invalid map: ${problems.join('; ')}`);
    if (countWinningPlans(input.map, config.turns).length === 0) throw new Error('Invalid map: not winnable');
  }
  const mk = (id: string): PlayerState => ({
    id, role: id === driverId ? 'DRIVER' : 'NAVIGATOR', connection: 'CONNECTED', disconnectedAt: null,
  });
  return {
    schemaVersion: 1,
    sessionId: input.sessionId,
    seed: input.seed,
    map: clone(map),
    config,
    phase: 'IN_PROGRESS',
    players: [mk(p1), mk(p2)],
    turn: 1,
    carNode: map.start,
    turnDeadline: input.now + config.turnMs,
    pausedAt: null,
    callsThisTurn: [],
    history: [],
    outcome: null,
    processedActionIds: [],
    eventSeq: 0,
    startedAt: input.now,
    endedAt: null,
  };
}

// ---------- helpers ----------
function emit(s: GetawayState, events: GameEvent[], e: DistributiveOmit<GameEvent, 'seq'>) {
  s.eventSeq += 1;
  events.push({ ...e, seq: s.eventSeq } as GameEvent);
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function fail(state: GetawayState, code: ErrorCode, message: string): Result {
  return { ok: false, state, error: { code, message } };
}

function end(s: GetawayState, events: GameEvent[], outcome: Outcome, now: number) {
  s.phase = outcome.result === 'ABANDONED' ? 'ABANDONED' : 'COMPLETED';
  s.outcome = outcome;
  s.turnDeadline = null;
  s.pausedAt = null;
  s.endedAt = now;
  emit(s, events, { type: 'SESSION_ENDED', outcome });
}

const outcome = (result: Outcome['result'], reason: Outcome['reason']): Outcome => ({
  result, reason, simulated: true, prize: null,
});

/** Resolve the current turn with `record`, then either end the session or start the next turn. */
function resolveTurn(s: GetawayState, events: GameEvent[], record: TurnRecord, nextDeadlineBase: number, now: number) {
  s.history.push(record);
  if (s.carNode === s.map.dock) return end(s, events, outcome('WIN', 'DOCK_REACHED'), now);
  if (s.turn >= s.config.turns) return end(s, events, outcome('LOSS', 'BOAT_DEPARTED'), now);
  s.turn += 1;
  s.callsThisTurn = [];
  s.turnDeadline = nextDeadlineBase + s.config.turnMs;
  emit(s, events, { type: 'TURN_STARTED', turn: s.turn });
}

// ---------- validation of untrusted input ----------
export function parsePlayerAction(raw: unknown): PlayerAction | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.type !== 'CALL_DIRECTION' && r.type !== 'MOVE') return null;
  if (typeof r.actionId !== 'string' || r.actionId.length < 1 || r.actionId.length > 64) return null;
  if (typeof r.direction !== 'string' || !DIRECTIONS.includes(r.direction as Direction)) return null;
  return { type: r.type, actionId: r.actionId, direction: r.direction as Direction };
}

// ---------- player actions ----------
export function applyPlayerAction(state: GetawayState, playerId: string, rawAction: unknown, now: number): Result {
  const action = parsePlayerAction(rawAction);
  if (!action) return fail(state, 'INVALID_ACTION', 'Malformed action.');
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return fail(state, 'UNKNOWN_PLAYER', 'You are not part of this session.');
  if (state.processedActionIds.includes(action.actionId)) {
    return { ok: true, state, events: [], duplicate: true };
  }
  if (state.phase !== 'IN_PROGRESS') return fail(state, 'SESSION_NOT_ACTIVE', 'This round has ended.');
  if (state.pausedAt !== null) return fail(state, 'PAUSED', 'Waiting for your partner to reconnect.');
  // Deadline passed but tick not yet processed: settle timeouts first so late actions can't sneak in.
  let preEvents: GameEvent[] = [];
  if (state.turnDeadline !== null && now >= state.turnDeadline) {
    const ticked = tick(state, now);
    if (ticked.ok) {
      state = ticked.state;
      preEvents = ticked.events;
      if (state.phase !== 'IN_PROGRESS') {
        return { ok: false, state, error: { code: 'SESSION_NOT_ACTIVE', message: 'This round has ended.' } };
      }
    }
  }

  const required: Role = action.type === 'MOVE' ? 'DRIVER' : 'NAVIGATOR';
  if (player.role !== required) {
    return fail(state, 'NOT_YOUR_ROLE', action.type === 'MOVE' ? 'Only the driver can move the car.' : 'Only the navigator can call directions.');
  }

  const s = clone(state);
  const events: GameEvent[] = [...preEvents];

  if (action.type === 'CALL_DIRECTION') {
    if (s.callsThisTurn.length >= s.config.maxCallsPerTurn) {
      return fail(state, 'TOO_MANY_CALLS', 'Too many calls this turn.');
    }
    s.callsThisTurn.push(action.direction);
    emit(s, events, { type: 'CALL_MADE', turn: s.turn, direction: action.direction });
  } else {
    const next = roadsFrom(s.map, s.carNode).get(action.direction);
    if (!next) return fail(state, 'NO_ROAD', 'There is no road in that direction.');
    if (isBlocked(s.map, s.carNode, next, s.turn)) {
      emit(s, events, { type: 'BARRIER_HIT', turn: s.turn, direction: action.direction });
      resolveTurn(s, events, { turn: s.turn, result: 'BARRIER_HIT', direction: action.direction }, now, now);
    } else {
      s.carNode = next;
      emit(s, events, { type: 'CAR_MOVED', turn: s.turn, direction: action.direction });
      resolveTurn(s, events, { turn: s.turn, result: 'MOVED', direction: action.direction }, now, now);
    }
  }
  s.processedActionIds.push(action.actionId);
  if (s.processedActionIds.length > PROCESSED_CAP) s.processedActionIds.shift();
  return { ok: true, state: s, events };
}

// ---------- system inputs (trusted: only called by the server) ----------
export function tick(state: GetawayState, now: number): Result {
  if (state.phase !== 'IN_PROGRESS') return { ok: true, state, events: [] };
  const s = clone(state);
  const events: GameEvent[] = [];

  if (s.pausedAt !== null) {
    if (now - s.pausedAt >= s.config.reconnectGraceMs) {
      end(s, events, outcome('ABANDONED', 'PLAYER_DISCONNECTED'), now);
      return { ok: true, state: s, events };
    }
    return { ok: true, state, events: [] };
  }
  let changed = false;
  while (s.phase === 'IN_PROGRESS' && s.turnDeadline !== null && now >= s.turnDeadline) {
    changed = true;
    const deadline = s.turnDeadline;
    emit(s, events, { type: 'TURN_TIMEOUT', turn: s.turn });
    resolveTurn(s, events, { turn: s.turn, result: 'TIMEOUT', direction: null }, deadline, deadline);
  }
  return changed ? { ok: true, state: s, events } : { ok: true, state, events: [] };
}

export function markDisconnected(state: GetawayState, playerId: string, now: number): Result {
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return fail(state, 'UNKNOWN_PLAYER', 'Unknown player.');
  if (state.phase !== 'IN_PROGRESS' || state.players[idx]!.connection === 'DISCONNECTED') {
    return { ok: true, state, events: [] };
  }
  const s = clone(state);
  const events: GameEvent[] = [];
  s.players[idx]!.connection = 'DISCONNECTED';
  s.players[idx]!.disconnectedAt = now;
  if (s.pausedAt === null) s.pausedAt = now;
  emit(s, events, { type: 'PLAYER_DISCONNECTED', playerId });
  return { ok: true, state: s, events };
}

export function markReconnected(state: GetawayState, playerId: string, now: number): Result {
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return fail(state, 'UNKNOWN_PLAYER', 'Unknown player.');
  if (state.phase !== 'IN_PROGRESS' || state.players[idx]!.connection === 'CONNECTED') {
    return { ok: true, state, events: [] };
  }
  const s = clone(state);
  const events: GameEvent[] = [];
  s.players[idx]!.connection = 'CONNECTED';
  s.players[idx]!.disconnectedAt = null;
  emit(s, events, { type: 'PLAYER_RECONNECTED', playerId });
  if (s.players.every((p) => p.connection === 'CONNECTED') && s.pausedAt !== null) {
    // Resume: give back the time that was frozen.
    if (s.turnDeadline !== null) s.turnDeadline += now - s.pausedAt;
    s.pausedAt = null;
  }
  return { ok: true, state: s, events };
}

// ---------- per-player projection: the only thing that may be sent to a client ----------
export function viewFor(state: GetawayState, playerId: string): PlayerViewWithReveal | null {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) return null;
  const partner = state.players.find((p) => p.id !== playerId)!;
  const ended = state.phase !== 'IN_PROGRESS';
  const base = {
    sessionId: state.sessionId,
    phase: state.phase,
    turn: state.turn,
    totalTurns: state.config.turns,
    turnDeadline: state.turnDeadline,
    paused: state.pausedAt !== null,
    partnerConnection: partner.connection,
    latestCall: state.callsThisTurn.at(-1) ?? null,
    history: state.history,
    outcome: state.outcome,
    reveal: ended ? { map: state.map, finalCarNode: state.carNode } : null,
  };
  if (me.role === 'DRIVER') {
    return { ...base, role: 'DRIVER', availableDirections: [...roadsFrom(state.map, state.carNode).keys()].sort() };
  }
  return {
    ...base,
    role: 'NAVIGATOR',
    map: state.map,
    carNode: state.carNode,
    callsRemaining: state.config.maxCallsPerTurn - state.callsThisTurn.length,
  };
}

/** Trusted: end the session because a player deliberately left mid-round. */
export function abandonSession(state: GetawayState, now: number): Result {
  if (state.phase !== 'IN_PROGRESS') return { ok: true, state, events: [] };
  const s = clone(state);
  const events: GameEvent[] = [];
  end(s, events, outcome('ABANDONED', 'PLAYER_DISCONNECTED'), now);
  return { ok: true, state: s, events };
}
