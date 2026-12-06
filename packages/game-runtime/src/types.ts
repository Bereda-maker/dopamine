export type Direction = 'N' | 'E' | 'S' | 'W';
export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];
export type Role = 'DRIVER' | 'NAVIGATOR';
export type Phase = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
export type Connection = 'CONNECTED' | 'DISCONNECTED';

/** A straight road between two intersections. Barriers close an edge from `closesAtTurn` onward (both directions). */
export interface MapNode { id: string; x: number; y: number }
export interface MapEdge { a: string; b: string }
export interface MapBarrier { a: string; b: string; closesAtTurn: number }
export interface GetawayMap {
  id: string;
  name: string;
  nodes: MapNode[];
  edges: MapEdge[];
  barriers: MapBarrier[];
  start: string;
  dock: string;
}

export interface GetawayConfig {
  turns: number;
  turnMs: number;
  /** How long a disconnected player may take to return before the session is abandoned. */
  reconnectGraceMs: number;
  /** Max navigator calls per turn (anti-spam). */
  maxCallsPerTurn: number;
}

export const DEFAULT_CONFIG: GetawayConfig = {
  turns: 3,
  turnMs: 30_000,
  reconnectGraceMs: 45_000,
  maxCallsPerTurn: 5,
};

export interface PlayerState {
  id: string;
  role: Role;
  connection: Connection;
  disconnectedAt: number | null;
}

export type TurnResult = 'MOVED' | 'BARRIER_HIT' | 'TIMEOUT';
export interface TurnRecord {
  turn: number;
  result: TurnResult;
  /** Direction the driver chose (null on timeout). Never contains map ids. */
  direction: Direction | null;
}

export type OutcomeReason = 'DOCK_REACHED' | 'BOAT_DEPARTED' | 'PLAYER_DISCONNECTED';
export interface Outcome {
  result: 'WIN' | 'LOSS' | 'ABANDONED';
  reason: OutcomeReason;
  /** Always true until a regulated prize backend is approved. Prize logic never lives in this package. */
  simulated: true;
  prize: null;
}

export interface GetawayState {
  schemaVersion: 1;
  sessionId: string;
  seed: string;
  map: GetawayMap;
  config: GetawayConfig;
  phase: Phase;
  players: [PlayerState, PlayerState];
  turn: number;
  carNode: string;
  turnDeadline: number | null;
  /** Set while any player is disconnected; the turn clock is frozen. */
  pausedAt: number | null;
  callsThisTurn: Direction[];
  history: TurnRecord[];
  outcome: Outcome | null;
  processedActionIds: string[];
  eventSeq: number;
  startedAt: number;
  endedAt: number | null;
}

// ---- Actions (client -> server) ----
export type PlayerAction =
  | { type: 'CALL_DIRECTION'; actionId: string; direction: Direction }
  | { type: 'MOVE'; actionId: string; direction: Direction };

// ---- Events (server -> both clients). Public information only. ----
export type GameEvent = { seq: number } & (
  | { type: 'TURN_STARTED'; turn: number }
  | { type: 'CALL_MADE'; turn: number; direction: Direction }
  | { type: 'CAR_MOVED'; turn: number; direction: Direction }
  | { type: 'BARRIER_HIT'; turn: number; direction: Direction }
  | { type: 'TURN_TIMEOUT'; turn: number }
  | { type: 'PLAYER_DISCONNECTED'; playerId: string }
  | { type: 'PLAYER_RECONNECTED'; playerId: string }
  | { type: 'SESSION_ENDED'; outcome: Outcome }
);

export type ErrorCode =
  | 'SESSION_NOT_ACTIVE'
  | 'UNKNOWN_PLAYER'
  | 'NOT_YOUR_ROLE'
  | 'INVALID_ACTION'
  | 'INVALID_DIRECTION'
  | 'NO_ROAD'
  | 'PAUSED'
  | 'TOO_MANY_CALLS';

export type Result =
  | { ok: true; state: GetawayState; events: GameEvent[]; duplicate?: boolean }
  | { ok: false; state: GetawayState; error: { code: ErrorCode; message: string } };

// ---- Per-player views ----
interface BaseView {
  sessionId: string;
  phase: Phase;
  turn: number;
  totalTurns: number;
  turnDeadline: number | null;
  paused: boolean;
  partnerConnection: Connection;
  latestCall: Direction | null;
  history: TurnRecord[];
  outcome: Outcome | null;
}
export interface DriverView extends BaseView {
  role: 'DRIVER';
  /** Roads visible at the current intersection. Includes roads that may be blocked. */
  availableDirections: Direction[];
}
export interface NavigatorView extends BaseView {
  role: 'NAVIGATOR';
  map: GetawayMap;
  carNode: string;
  callsRemaining: number;
}
export type PlayerView = DriverView | NavigatorView;
/** Full map is revealed to both players once the session has ended (replay/results). */
export type EndedReveal = { map: GetawayMap; finalCarNode: string };
export type PlayerViewWithReveal = PlayerView & { reveal: EndedReveal | null };
