import { randomInt } from 'node:crypto';
import type { GameSpec } from '@dopamine/core';
import type { Db } from './db.js';
import { EXPIRY_MS } from './hub.js';
import { ApiError, isBlockedEitherWay, track } from './lib.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export interface RoomRow {
  id: string; code: string; status: string; is_test: boolean; host_id: string; game_id: string; version_id: string; role_preference: string;
  expires_at: Date; max_players: number; slug: string; title: string; spec: GameSpec;
}

export async function loadRoom(db: Db, code: string): Promise<RoomRow> {
  const c = code.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(c)) throw new ApiError(404, 'ROOM_NOT_FOUND', 'That room code is not valid.');
  const r = (await db.query<RoomRow>(
    `SELECT r.id, r.code, r.status, r.is_test, r.host_id, r.game_id, r.version_id, r.role_preference, r.expires_at, g.max_players, g.slug, g.title, v.spec
     FROM game_rooms r JOIN games g ON g.id=r.game_id JOIN game_versions v ON v.id=r.version_id WHERE r.code=$1`, [c])).rows[0];
  if (!r) throw new ApiError(404, 'ROOM_NOT_FOUND', 'We could not find that room. Check the code or ask your friend for a new link.');
  if (r.status === 'CLOSED') throw new ApiError(410, 'ROOM_CLOSED', 'The host closed this room.');
  if (r.status === 'EXPIRED' || (new Date(r.expires_at).getTime() < Date.now() && r.status !== 'IN_GAME')) {
    if (r.status !== 'EXPIRED') await db.query(`UPDATE game_rooms SET status='EXPIRED' WHERE id=$1`, [r.id]);
    throw new ApiError(410, 'ROOM_EXPIRED', 'This room has expired. Ask your friend to create a new one.');
  }
  return r;
}

export async function activeMembers(db: Db, roomId: string) {
  return (await db.query<{ user_id: string; ready: boolean }>('SELECT user_id, ready FROM room_members WHERE room_id=$1 AND left_at IS NULL ORDER BY joined_at', [roomId])).rows;
}

export async function createRoom(db: Db, opts: { userId: string; gameId: string; versionId: string; isTest: boolean }): Promise<string> {
  const open = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM game_rooms WHERE host_id=$1 AND status IN ('LOBBY','IN_GAME','FINISHED') AND expires_at > now()`, [opts.userId])).rows[0]!.n;
  if (open >= 5) throw new ApiError(429, 'TOO_MANY_ROOMS', 'You have too many open rooms. Close one before creating another.');
  for (let i = 0; i < 8; i++) {
    const code = newCode();
    try {
      const id = await db.tx(async (t) => {
        const r = (await t.query<{ id: string }>(
          `INSERT INTO game_rooms (code, game_id, version_id, host_id, is_test, expires_at) VALUES ($1,$2,$3,$4,$5, $6) RETURNING id`,
          [code, opts.gameId, opts.versionId, opts.userId, opts.isTest, new Date(Date.now() + EXPIRY_MS)])).rows[0]!;
        await t.query('INSERT INTO room_members (room_id, user_id, ready) VALUES ($1,$2,true)', [r.id, opts.userId]);
        return r.id;
      });
      if (!opts.isTest) await track(db, 'room_created', opts.userId, opts.gameId, { code });
      return id;
    } catch (e) { if (!/duplicate key/.test(String(e))) throw e; }
  }
  throw new ApiError(500, 'ROOM_CODE', 'Could not allocate a room code. Try again.');
}

export async function assertCanJoin(db: Db, room: RoomRow, userId: string, isCreatorOfGame: boolean) {
  const members = await activeMembers(db, room.id);
  const already = members.some((m) => m.user_id === userId);
  if (already) return;
  if (room.status !== 'LOBBY') throw new ApiError(409, 'ROOM_IN_PROGRESS', 'A round is already in progress in this room.');
  if (members.length >= room.max_players) throw new ApiError(409, 'ROOM_FULL', 'This room is full.');
  for (const m of members) {
    if (await isBlockedEitherWay(db, userId, m.user_id)) throw new ApiError(403, 'CANNOT_JOIN', 'You cannot join this room.');
  }
  if (room.is_test && !isCreatorOfGame) {
    const inv = await db.query(`SELECT 1 FROM invitations WHERE room_id=$1 AND to_user=$2 AND status IN ('PENDING','ACCEPTED')`, [room.id, userId]);
    if (!inv.rows.length) throw new ApiError(403, 'INVITE_REQUIRED', 'This test room is invite-only.');
  }
}
