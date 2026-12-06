/** Creator fund calculation. Pure, integer cents, fully configurable, auditable. */
export interface FundConfig {
  /** Share of positive margin in basis points. 2500 = 25%. */
  creatorShareBps: number;
  maxPointsPerPlayerTitlePerMonth: number;
}
export const DEFAULT_FUND_CONFIG: FundConfig = { creatorShareBps: 2500, maxPointsPerPlayerTitlePerMonth: 1 };

export interface MarginInput { packSalesCents: number; prizeCostCents: number; variableCostCents: number }
export interface PlayRecord {
  playerId: string;
  gameId: string;
  /** UTC calendar day, YYYY-MM-DD. */
  day: string;
  /** True when this play was triggered by a dedicated return bonus. */
  bonusTriggered?: boolean;
}
export interface FundInput {
  /** Month in YYYY-MM. */
  period: string;
  margin: MarginInput;
  /** Full play history up to the end of the period (needed to know who is returning). */
  plays: PlayRecord[];
  verifiedAdultIds: ReadonlySet<string>;
  /** Fraudulent or linked accounts are excluded entirely. */
  excludedPlayerIds: ReadonlySet<string>;
  gameCreator: ReadonlyMap<string, string>;
  config?: FundConfig;
}
export interface GameLine { gameId: string; creatorId: string; points: number; shareBps: number }
export interface CreatorLine { creatorId: string; points: number; payoutCents: number }
export interface FundResult {
  period: string;
  marginCents: number;
  fundCents: number;
  totalPoints: number;
  games: GameLine[];
  creators: CreatorLine[];
  steps: string[];
}

export function computeFund(input: FundInput): FundResult {
  const cfg = input.config ?? DEFAULT_FUND_CONFIG;
  const { packSalesCents, prizeCostCents, variableCostCents } = input.margin;
  for (const v of [packSalesCents, prizeCostCents, variableCostCents]) {
    if (!Number.isInteger(v) || v < 0) throw new Error('Margin inputs must be non-negative integer cents');
  }
  const marginCents = packSalesCents - prizeCostCents - variableCostCents;
  const fundCents = marginCents > 0 ? Math.floor((marginCents * cfg.creatorShareBps) / 10_000) : 0;
  const steps = [
    `Margin = pack sales ${packSalesCents} - prize cost ${prizeCostCents} - variable costs ${variableCostCents} = ${marginCents} cents`,
    `Creator fund = ${cfg.creatorShareBps / 100}% of positive margin = ${fundCents} cents`,
  ];

  const inPeriod = (day: string) => day.startsWith(input.period);
  const firstDay = new Map<string, string>(); // player|game -> earliest day ever
  for (const p of input.plays) {
    const k = `${p.playerId}|${p.gameId}`;
    const cur = firstDay.get(k);
    if (cur === undefined || p.day < cur) firstDay.set(k, p.day);
  }
  const pointKeys = new Set<string>();
  for (const p of input.plays) {
    if (!inPeriod(p.day) || p.bonusTriggered) continue;
    if (!input.verifiedAdultIds.has(p.playerId) || input.excludedPlayerIds.has(p.playerId)) continue;
    const first = firstDay.get(`${p.playerId}|${p.gameId}`)!;
    if (p.day > first) pointKeys.add(`${p.playerId}|${p.gameId}`); // a return on a different, later day
  }
  const perGame = new Map<string, number>();
  for (const k of pointKeys) {
    const gameId = k.split('|')[1]!;
    perGame.set(gameId, (perGame.get(gameId) ?? 0) + Math.min(1, cfg.maxPointsPerPlayerTitlePerMonth));
  }
  const totalPoints = [...perGame.values()].reduce((a, b) => a + b, 0);
  steps.push(`Eligible points = ${totalPoints} (one per verified adult per title, for a return on a later day, excluding flagged accounts and bonus-triggered returns)`);

  const games: GameLine[] = [...perGame.entries()]
    .map(([gameId, points]) => ({
      gameId, points, creatorId: input.gameCreator.get(gameId) ?? 'unknown',
      shareBps: totalPoints ? Math.round((points / totalPoints) * 10_000) : 0,
    }))
    .sort((a, b) => a.gameId.localeCompare(b.gameId));

  const perCreator = new Map<string, number>();
  for (const g of games) perCreator.set(g.creatorId, (perCreator.get(g.creatorId) ?? 0) + g.points);
  // Largest-remainder allocation so payouts sum exactly to the fund.
  const entries = [...perCreator.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const base = entries.map(([creatorId, points]) => {
    const exact = totalPoints ? (fundCents * points) / totalPoints : 0;
    return { creatorId, points, payoutCents: Math.floor(exact), rem: exact - Math.floor(exact) };
  });
  let left = totalPoints ? fundCents - base.reduce((a, b) => a + b.payoutCents, 0) : 0;
  [...base].sort((a, b) => b.rem - a.rem || a.creatorId.localeCompare(b.creatorId)).forEach((b) => {
    if (left > 0) { b.payoutCents += 1; left -= 1; }
  });
  const creators = base.map(({ creatorId, points, payoutCents }) => ({ creatorId, points, payoutCents }));
  steps.push('Payout per creator = fund x creator points / total points, rounded so the total equals the fund exactly');
  return { period: input.period, marginCents, fundCents, totalPoints, games, creators, steps };
}
