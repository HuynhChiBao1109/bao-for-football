/**
 * logic.md 1.11 LG7–LG8: a match between two generated clubs. The user never
 * watches it, so the score is drawn from the strength of the two instead of
 * being played by the engine; the numbers come from engine matches.
 */
import type { MatchGoalRecord, SimulationRosterPlayer } from "../match/match-types";
import { LEAGUE_BALANCE } from "./league.config";

/** The same record as a goal of an engine match (logic.md 22.2 TK2). */
export type LeagueGoal = MatchGoalRecord;

export type LeagueMatchTeam = { strength: number; players: readonly SimulationRosterPlayer[] };

/** LG7: the goals each side can expect. */
export function getExpectedGoals(homeStrength: number, awayStrength: number) {
  const gap = Math.abs(homeStrength - awayStrength);
  const stronger = LEAGUE_BALANCE.goalsPerTeam * Math.exp(LEAGUE_BALANCE.strongerRate * gap);
  const weaker = LEAGUE_BALANCE.goalsPerTeam * Math.exp(-LEAGUE_BALANCE.weakerRate * gap);
  return homeStrength >= awayStrength ? { home: stronger, away: weaker } : { home: weaker, away: stronger };
}

function drawPoisson(mean: number, random: () => number): number {
  const limit = Math.exp(-mean);
  let goals = 0;
  for (let product = random(); product > limit && goals < LEAGUE_BALANCE.maxGoals; product *= random()) goals += 1;
  return goals;
}

/**
 * LG8: how often a position scores and assists, from the goals of the engine
 * matches. `ST` is a lone striker; two of them share the goals.
 */
const SCORING_WEIGHT: Record<string, number> = {
  ST: 10, CAM: 4, LW: 3, RW: 3, LM: 2, RM: 2, CM: 1.5, CDM: 0.6, CB: 0.6, LB: 0.5, RB: 0.5, LWB: 0.5, RWB: 0.5, GK: 0,
};
const ASSIST_WEIGHT: Record<string, number> = {
  LW: 4, RW: 4, LM: 4, RM: 4, CAM: 3.5, CM: 2.3, ST: 2, CDM: 1.5, LB: 1, RB: 1, LWB: 1, RWB: 1, CB: 0.4, GK: 0.05,
};
const STRIKER_PAIR_SHARE = 0.65;

/** LST, RCM, LCB…: the side of a central position does not matter here. */
function getPosition(player: SimulationRosterPlayer): string {
  const position = String(player.savedPosition ?? player.positions[0]?.position ?? "CM").toUpperCase();
  return position.replace(/^[LR](ST|CM|CB|CDM|CAM)$/, "$1");
}

function pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number, random: () => number): T | null {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  if (!(total > 0)) return null;
  let roll = random() * total;
  return items.find((item) => (roll -= weightOf(item)) < 0) ?? items[items.length - 1];
}

/** "1"–"90", and now and then a goal in added time. */
function drawMinute(random: () => number): { at: number; label: string } {
  const minute = 1 + Math.floor(random() * 94);
  return minute <= 90 ? { at: minute, label: String(minute) } : { at: minute, label: `90+${minute - 90}` };
}

export function simulateLeagueMatch(
  home: LeagueMatchTeam,
  away: LeagueMatchTeam,
  random: () => number,
): { homeScore: number; awayScore: number; goals: LeagueGoal[] } {
  const expected = getExpectedGoals(home.strength, away.strength);
  const score = { home: drawPoisson(expected.home, random), away: drawPoisson(expected.away, random) };
  const goals = (["home", "away"] as const).flatMap((side) => {
    const { players } = side === "home" ? home : away;
    const strikers = players.filter((player) => getPosition(player) === "ST").length;
    // Squared: the best finisher of a team stands out, whoever plays there.
    const scoring = (player: SimulationRosterPlayer) =>
      (SCORING_WEIGHT[getPosition(player)] ?? 1) *
      (strikers > 1 && getPosition(player) === "ST" ? STRIKER_PAIR_SHARE : 1) *
      (Number(player.stats.finish ?? 50) / 50) ** 2;
    const assisting = (player: SimulationRosterPlayer) =>
      (ASSIST_WEIGHT[getPosition(player)] ?? 1) * (Number(player.stats.vision ?? 50) / 50) ** 2;
    return Array.from({ length: score[side] }, () => {
      const minute = drawMinute(random);
      const scorer = pickWeighted(players, scoring, random);
      const passer =
        random() < LEAGUE_BALANCE.assistRate
          ? pickWeighted(players.filter((player) => player !== scorer), assisting, random)
          : null;
      return { side, minute, scorer, passer };
    });
  });
  return {
    homeScore: score.home,
    awayScore: score.away,
    goals: goals
      .filter((goal) => goal.scorer)
      .sort((left, right) => left.minute.at - right.minute.at)
      .map(({ side, minute, scorer, passer }) => ({
        side,
        minute: minute.label,
        playerId: scorer.userPlayerId,
        name: scorer.name,
        assistId: passer?.userPlayerId ?? null,
        assistName: passer?.name ?? null,
      })),
  };
}
