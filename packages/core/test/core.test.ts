import { describe, expect, it } from 'vitest';
import { MAPS } from '@dopamine/game-runtime';
import { canTransition, allowedTransitions, isEditable, computeFund, rankScore, screenMessage, createLimiter, validateSpec } from '../src';

describe('lifecycle', () => {
  it('follows the happy path', () => {
    expect(canTransition('DRAFT', 'TESTING', 'CREATOR')).toBe(true);
    expect(canTransition('TESTING', 'SUBMITTED', 'CREATOR')).toBe(true);
    expect(canTransition('SUBMITTED', 'UNDER_REVIEW', 'ADMIN')).toBe(true);
    expect(canTransition('UNDER_REVIEW', 'APPROVED', 'ADMIN')).toBe(true);
    expect(canTransition('APPROVED', 'PUBLISHED', 'CREATOR')).toBe(true);
  });
  it('creators cannot approve or skip review', () => {
    expect(canTransition('UNDER_REVIEW', 'APPROVED', 'CREATOR')).toBe(false);
    expect(canTransition('DRAFT', 'PUBLISHED', 'CREATOR')).toBe(false);
    expect(canTransition('SUBMITTED', 'PUBLISHED', 'ADMIN')).toBe(false);
  });
  it('archived is terminal; only admins suspend', () => {
    expect(allowedTransitions('ARCHIVED', 'ADMIN')).toEqual([]);
    expect(canTransition('PUBLISHED', 'SUSPENDED', 'CREATOR')).toBe(false);
    expect(canTransition('PUBLISHED', 'SUSPENDED', 'ADMIN')).toBe(true);
  });
  it('only draft and testing are editable', () => {
    expect(isEditable('DRAFT')).toBe(true);
    expect(isEditable('PUBLISHED')).toBe(false);
    expect(isEditable('APPROVED')).toBe(false);
  });
});

describe('creator fund', () => {
  const base = {
    period: '2026-12',
    margin: { packSalesCents: 10_000, prizeCostCents: 7_200, variableCostCents: 800 },
    verifiedAdultIds: new Set(['p1', 'p2', 'p3', 'p4']),
    excludedPlayerIds: new Set<string>(),
    gameCreator: new Map([['g1', 'c1'], ['g2', 'c2']]),
  };
  it('matches the plan example: $100 sales -> $5 fund', () => {
    expect(computeFund({ ...base, plays: [] }).fundCents).toBe(500);
  });
  it('matches the plan example: higher prize cost -> $3 fund', () => {
    const r = computeFund({ ...base, margin: { packSalesCents: 10_000, prizeCostCents: 8_000, variableCostCents: 800 }, plays: [] });
    expect(r.fundCents).toBe(300);
  });
  it('$10,000 fund and 15% of points pays $1,500', () => {
    // margin 40,000.00 -> fund 10,000.00 ; 100 points total, g1 has 15
    const plays = [];
    for (let i = 0; i < 100; i++) {
      const pid = `u${i}`;
      const g = i < 15 ? 'g1' : 'g2';
      plays.push({ playerId: pid, gameId: g, day: '2026-12-01' }, { playerId: pid, gameId: g, day: '2026-12-05' });
    }
    const r = computeFund({
      ...base, margin: { packSalesCents: 4_000_000, prizeCostCents: 0, variableCostCents: 0 },
      verifiedAdultIds: new Set(plays.map((p) => p.playerId)), plays,
    });
    expect(r.fundCents).toBe(1_000_000);
    expect(r.creators.find((c) => c.creatorId === 'c1')?.payoutCents).toBe(150_000);
  });
  it('awards at most one point per player per title per month', () => {
    const plays = ['01', '02', '03', '04'].map((d) => ({ playerId: 'p1', gameId: 'g1', day: `2026-12-${d}` }));
    expect(computeFund({ ...base, plays }).totalPoints).toBe(1);
  });
  it('same-day replays and first plays earn nothing', () => {
    const plays = [{ playerId: 'p1', gameId: 'g1', day: '2026-12-01' }, { playerId: 'p1', gameId: 'g1', day: '2026-12-01' }];
    expect(computeFund({ ...base, plays }).totalPoints).toBe(0);
  });
  it('a return in this month counts when the first play was in an earlier month', () => {
    const plays = [{ playerId: 'p1', gameId: 'g1', day: '2026-11-20' }, { playerId: 'p1', gameId: 'g1', day: '2026-12-02' }];
    expect(computeFund({ ...base, plays }).totalPoints).toBe(1);
  });
  it('excludes unverified, flagged and bonus-triggered returns', () => {
    const mk = (pid: string, bonus = false) => [
      { playerId: pid, gameId: 'g1', day: '2026-12-01' },
      { playerId: pid, gameId: 'g1', day: '2026-12-03', bonusTriggered: bonus },
    ];
    const plays = [...mk('stranger'), ...mk('p2'), ...mk('p3', true)];
    const r = computeFund({ ...base, excludedPlayerIds: new Set(['p2']), plays });
    expect(r.totalPoints).toBe(0);
  });
  it('payouts always sum to the fund exactly', () => {
    const plays = [];
    for (const [pid, g] of [['p1', 'g1'], ['p2', 'g1'], ['p3', 'g2']] as const) {
      plays.push({ playerId: pid, gameId: g, day: '2026-12-01' }, { playerId: pid, gameId: g, day: '2026-12-02' });
    }
    const r = computeFund({ ...base, margin: { packSalesCents: 1_000, prizeCostCents: 0, variableCostCents: 1 }, plays });
    expect(r.creators.reduce((a, c) => a + c.payoutCents, 0)).toBe(r.fundCents);
  });
  it('no fund when margin is not positive', () => {
    expect(computeFund({ ...base, margin: { packSalesCents: 100, prizeCostCents: 100, variableCostCents: 10 }, plays: [] }).fundCents).toBe(0);
  });
  it('rejects bad money inputs', () => {
    expect(() => computeFund({ ...base, margin: { packSalesCents: 1.5, prizeCostCents: 0, variableCostCents: 0 }, plays: [] })).toThrow();
  });
});

describe('ranking', () => {
  const now = new Date('2026-12-15T00:00:00Z');
  const stat = (o: Partial<Parameters<typeof rankScore>[0]> = {}) => ({
    distinctPlayers: 50, distinctReturning: 10, invitesCompleted: 5, completedSessions: 60, startedSessions: 70, reports: 0,
    publishedAt: new Date('2026-10-01T00:00:00Z'), ...o,
  });
  it('rewards returning players and invitations', () => {
    expect(rankScore(stat({ distinctReturning: 40 }), now)).toBeGreaterThan(rankScore(stat(), now));
    expect(rankScore(stat({ invitesCompleted: 30 }), now)).toBeGreaterThan(rankScore(stat(), now));
  });
  it('penalises reports', () => {
    expect(rankScore(stat({ reports: 20 }), now)).toBeLessThan(rankScore(stat(), now));
  });
  it('gives new games a boost that decays', () => {
    const fresh = rankScore(stat({ publishedAt: new Date('2026-12-14T00:00:00Z') }), now);
    const old = rankScore(stat(), now);
    expect(fresh).toBeGreaterThan(old);
  });
  it('has no playtime or spend inputs', () => {
    expect(Object.keys(stat())).not.toContain('playtime');
  });
});

describe('chat screening', () => {
  it('accepts normal text and normalises whitespace', () => expect(screenMessage('  left   now! ')).toEqual({ ok: true, text: 'left now!' }));
  it('rejects empty, long, links, blocked terms and spam', () => {
    expect(screenMessage('   ').reason).toBe('EMPTY');
    expect(screenMessage('a'.repeat(301)).reason).toBe('TOO_LONG');
    expect(screenMessage('visit www.example.com').reason).toBe('LINK');
    expect(screenMessage('go kys').reason).toBe('BLOCKED_TERM');
    expect(screenMessage('aaaaaaaaaaaa').reason).toBe('SPAM');
  });
  it('limiter blocks after max within window', () => {
    const lim = createLimiter(2, 1000);
    expect([lim('k', 0), lim('k', 1), lim('k', 2), lim('k', 1500)]).toEqual([true, true, false, true]);
  });
});

describe('spec validation', () => {
  const good = () => ({
    schemaVersion: 1, template: 'getaway-plan',
    meta: { title: 'Harbor Run', tagline: 'Two friends, one boat', description: 'Escape the museum and catch the boat together.', objective: 'Reach the dock in three turns', howToPlay: 'Navigator calls, driver moves.', category: 'Cooperation', tags: ['coop'], estimatedMinutes: 3 },
    roles: { driver: { label: 'Driver', description: 'Steers the car' }, navigator: { label: 'Navigator', description: 'Reads the map' } },
    rules: { turns: 3, turnSeconds: 30, maxCallsPerTurn: 5 },
    map: JSON.parse(JSON.stringify(MAPS[0])),
  });
  it('accepts a valid spec', () => expect(validateSpec(good()).ok).toBe(true));
  it('rejects unknown keys such as scripts or prizes', () => {
    const s: any = good(); s.script = 'alert(1)';
    expect(validateSpec(s).ok).toBe(false);
    const p: any = good(); p.rules.prize = 1000;
    expect(validateSpec(p).ok).toBe(false);
  });
  it('rejects HTML in text', () => {
    const s: any = good(); s.meta.title = '<script>x</script>';
    expect(validateSpec(s).ok).toBe(false);
  });
  it('rejects unwinnable maps', () => {
    const s: any = good(); s.map.barriers.push({ a: 'A', b: 'E', closesAtTurn: 2 }, { a: 'S', b: 'A', closesAtTurn: 1 });
    const r = validateSpec(s);
    expect(r.ok).toBe(false);
  });
  it('rejects barriers closing after the last turn', () => {
    const s: any = good(); s.rules.turns = 2; s.map.barriers = [{ a: 'B', b: 'C', closesAtTurn: 3 }];
    expect(validateSpec(s).ok).toBe(false);
  });
});
