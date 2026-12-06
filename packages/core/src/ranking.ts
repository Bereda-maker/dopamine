/**
 * Discovery score. Deliberately has NO playtime or spend input.
 * Signals: distinct returning players, invitations that led to completed rounds,
 * player reports, quality (completion rate), and a decaying new-release boost.
 */
export interface RankStats {
  distinctPlayers: number;
  distinctReturning: number;
  invitesCompleted: number;
  completedSessions: number;
  startedSessions: number;
  reports: number;
  publishedAt: Date;
}
export interface RankConfig { wReturning: number; wInvites: number; wQuality: number; newBoostMax: number; newBoostDays: number; reportPenaltyMax: number }
export const DEFAULT_RANK: RankConfig = { wReturning: 0.35, wInvites: 0.25, wQuality: 0.2, newBoostMax: 0.3, newBoostDays: 14, reportPenaltyMax: 0.5 };

export function rankScore(s: RankStats, now: Date, c: RankConfig = DEFAULT_RANK): number {
  const sat = (x: number, k: number) => x / (x + k); // saturating 0..1, diminishing returns
  const returning = sat(s.distinctReturning, 10);
  const invites = sat(s.invitesCompleted, 10);
  const quality = s.startedSessions >= 5 ? s.completedSessions / s.startedSessions : 0.5; // neutral until evidence exists
  const ageDays = Math.max(0, (now.getTime() - s.publishedAt.getTime()) / 86_400_000);
  const boost = Math.max(0, 1 - ageDays / c.newBoostDays) * c.newBoostMax;
  const reportRate = s.reports / Math.max(20, s.completedSessions);
  const penalty = Math.min(c.reportPenaltyMax, reportRate * 5);
  return c.wReturning * returning + c.wInvites * invites + c.wQuality * quality + boost - penalty;
}
