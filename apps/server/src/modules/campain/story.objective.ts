/** logic.md 1.8 S5: does a finished match meet a story stage's objective? */
import { normalizeToken, type StoryObjective } from "./story.parser";

export type StageMatchResult = {
  goalsFor: number;
  goalsAgainst: number;
  /** Names of the user's players who scored, one entry per goal. */
  scorers: string[];
  /** The opponent scored the first goal of the match. */
  concededFirst: boolean;
};

export type ObjectiveCheck = { code: string; label: string; met: boolean };

export function describeObjective(objective: StoryObjective): string[] {
  const labels = [objective.result === "win" ? "Thắng trận" : "Không thua"];
  if (objective.goalDiff) labels.push(`Thắng cách biệt từ ${objective.goalDiff} bàn`);
  if (objective.cleanSheet) labels.push("Giữ sạch lưới");
  if (objective.minGoals) labels.push(`Ghi ít nhất ${objective.minGoals} bàn`);
  if (objective.scorer) labels.push(`${objective.scorer} ghi bàn`);
  if (objective.comeback) labels.push("Bị dẫn trước rồi lội ngược dòng");
  return labels;
}

export function evaluateObjective(objective: StoryObjective, result: StageMatchResult) {
  const checks: ObjectiveCheck[] = [];
  const won = result.goalsFor > result.goalsAgainst;
  checks.push(
    objective.result === "win"
      ? { code: "win", label: "Thắng trận", met: won }
      : { code: "not_lose", label: "Không thua", met: result.goalsFor >= result.goalsAgainst },
  );
  if (objective.goalDiff) {
    checks.push({
      code: "goal_diff",
      label: `Thắng cách biệt từ ${objective.goalDiff} bàn`,
      met: result.goalsFor - result.goalsAgainst >= objective.goalDiff,
    });
  }
  if (objective.cleanSheet) {
    checks.push({ code: "clean_sheet", label: "Giữ sạch lưới", met: result.goalsAgainst === 0 });
  }
  if (objective.minGoals) {
    checks.push({
      code: "min_goals",
      label: `Ghi ít nhất ${objective.minGoals} bàn`,
      met: result.goalsFor >= objective.minGoals,
    });
  }
  if (objective.scorer) {
    const wanted = normalizeToken(objective.scorer);
    checks.push({
      code: "scorer",
      label: `${objective.scorer} ghi bàn`,
      met: result.scorers.some((name) => normalizeToken(name) === wanted),
    });
  }
  if (objective.comeback) {
    checks.push({
      code: "comeback",
      label: "Bị dẫn trước rồi lội ngược dòng",
      met: result.concededFirst && won,
    });
  }
  return { met: checks.every((check) => check.met), checks };
}
