import { COACH_PLAY_STYLES } from "../../team/team-tactics";
import type { SimMatchRecord } from "./sim-batch";
import type { SimStyleSideMetrics } from "./sim-style-metrics";

/**
 * logic.md 7.7 PS11: the per-style signature table and the matchup matrix of
 * a batch that plays coach styles.
 */

export type SimStyleRow = {
  style: string;
  teamMatches: number;
  winShare: number;
  goals: number;
  goalsAgainst: number;
  shots: number;
  possession: number;
  passCompletion: number;
  longBallShare: number;
  crosses: number;
  defensiveLineM: number;
  /** Line height while the opponent has the ball in its own half. */
  highLineM: number;
  regains: number;
  highRegains: number;
  regainShots: number;
  regainToShotSeconds: number;
  regainToShotPasses: number;
  ballSidePlayers: number;
  widthM: number;
};

export type SimStyleReport = {
  rows: SimStyleRow[];
  /** matrix[a][b] = share of points (win 1, draw 0.5) of style a against style b. */
  matrix: Record<string, Record<string, { share: number; matches: number }>>;
};

type Bucket = SimStyleSideMetrics & { teamMatches: number; points: number };

function round(value: number, digits = 3) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

export function buildStyleReport(records: SimMatchRecord[]): SimStyleReport {
  const buckets = new Map<string, Bucket>();
  const pairs = new Map<string, { points: number; matches: number }>();
  const add = (style: string, side: SimStyleSideMetrics, points: number) => {
    const bucket =
      buckets.get(style) ??
      ({ ...Object.fromEntries(Object.keys(side).map((key) => [key, 0])), teamMatches: 0, points: 0 } as Bucket);
    (Object.keys(side) as Array<keyof SimStyleSideMetrics>).forEach((key) => {
      bucket[key] += side[key];
    });
    bucket.teamMatches += 1;
    bucket.points += points;
    buckets.set(style, bucket);
  };
  records.forEach((record) => {
    if (!record.styleMetrics) return;
    const home = record.matchup.homeStyle ?? "none";
    const away = record.matchup.awayStyle ?? "none";
    const homeSide = record.styleMetrics.home;
    const awaySide = record.styleMetrics.away;
    const homePoints = homeSide.goals > awaySide.goals ? 1 : homeSide.goals === awaySide.goals ? 0.5 : 0;
    add(home, homeSide, homePoints);
    add(away, awaySide, 1 - homePoints);
    if (home !== away) {
      const forward = pairs.get(`${home}|${away}`) ?? { points: 0, matches: 0 };
      forward.points += homePoints;
      forward.matches += 1;
      pairs.set(`${home}|${away}`, forward);
      const backward = pairs.get(`${away}|${home}`) ?? { points: 0, matches: 0 };
      backward.points += 1 - homePoints;
      backward.matches += 1;
      pairs.set(`${away}|${home}`, backward);
    }
  });

  const order = ["none", ...COACH_PLAY_STYLES].filter((style) => buckets.has(style));
  const rows = order.map((style): SimStyleRow => {
    const b = buckets.get(style)!;
    const n = Math.max(1, b.teamMatches);
    return {
      style,
      teamMatches: b.teamMatches,
      winShare: round(b.points / n),
      goals: round(b.goals / n),
      goalsAgainst: round(b.goalsAgainst / n),
      shots: round(b.shots / n),
      possession: round(b.possessionShare / n),
      passCompletion: round(b.passesAttempted ? b.passesCompleted / b.passesAttempted : 0),
      longBallShare: round(b.passes ? b.longPasses / b.passes : 0),
      crosses: round(b.crosses / n),
      defensiveLineM: round(b.defendingFrames ? b.defensiveLineSum / b.defendingFrames : 0, 1),
      highLineM: round(b.highLineFrames ? b.highLineSum / b.highLineFrames : 0, 1),
      regains: round(b.regains / n, 2),
      highRegains: round(b.highRegains / n, 2),
      regainShots: round(b.regainShots / n, 2),
      regainToShotSeconds: round(b.regainShots ? b.regainToShotSeconds / b.regainShots : 0, 1),
      regainToShotPasses: round(b.regainShots ? b.regainToShotPasses / b.regainShots : 0, 2),
      ballSidePlayers: round(b.ballSideFrames ? b.ballSideSum / b.ballSideFrames : 0, 2),
      widthM: round(b.attackingFrames ? b.widthSum / b.attackingFrames : 0, 1),
    };
  });

  const matrix: SimStyleReport["matrix"] = {};
  order.forEach((a) => {
    matrix[a] = {};
    order.forEach((b) => {
      const pair = pairs.get(`${a}|${b}`);
      if (pair) matrix[a][b] = { share: round(pair.points / pair.matches), matches: pair.matches };
    });
  });
  return { rows, matrix };
}
