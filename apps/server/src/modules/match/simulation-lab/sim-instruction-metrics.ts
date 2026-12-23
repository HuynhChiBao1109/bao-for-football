import { EMatchEvent } from "../enums";
import { MatchRenderPlayer, MatchSnapshot } from "../match-simulation.util";
import { getDepthFromOwnGoal, getMarkLeashDepth } from "../match-player-instruction.util";
import { getActiveInstructions } from "../../team/player-instructions";
import type { PlayerInstructions, TeamPlayerInstructions } from "../../team/player-instructions";

/**
 * logic.md 7.8 IM2: what the players who carry an instruction do in a match,
 * from the snapshot stream. The same players are measured in the control arm
 * (no instruction applied), so the two arms pair up match by match.
 */

/**
 * The `--instructions` file: instructions by position for the home side. A key
 * is "*" (every player), a position group (GK, CB, FB, CDM, CM, CAM, W, ST) or
 * an exact lineup role (LB, RCM, ...); the more exact key wins group by group.
 * Each player keeps only the groups that work at his slot (PI7).
 */
export type SimInstructionPlan = { [position: string]: PlayerInstructions };

type Side = "home" | "away";

const PITCH_WIDTH_M = 68;
const PITCH_LENGTH_M = 105;
/** A pass that gains at least this much ground toward the goal is a forward pass. */
const FORWARD_PASS_METERS = 8;
/** Depth of the ball (units from the own goal line) past which it is in the other half / the final third. */
const HALF_DEPTH = 46;
const FINAL_THIRD_DEPTH = 62;
/** Standing still (less than this step, units) with the target further away than this: stuck. */
const STUCK_STEP_UNITS = 0.02;
const STUCK_TARGET_UNITS = 4;

const POSITION_GROUPS: Record<string, string> = {
  GK: "GK",
  CB: "CB",
  LCB: "CB",
  RCB: "CB",
  LB: "FB",
  RB: "FB",
  LWB: "FB",
  RWB: "FB",
  CDM: "CDM",
  DM: "CDM",
  LDM: "CDM",
  RDM: "CDM",
  CM: "CM",
  LCM: "CM",
  RCM: "CM",
  CAM: "CAM",
  AM: "CAM",
  LW: "W",
  RW: "W",
  LM: "W",
  RM: "W",
  ST: "ST",
  LST: "ST",
  RST: "ST",
  CF: "ST",
  SS: "ST",
};

/**
 * The instruction map of a side from a plan and its kick-off lineup, keyed by
 * userPlayerId; players for whom nothing works at their slot are left out.
 */
export function buildPlanInstructions(
  plan: SimInstructionPlan,
  lineup: readonly Pick<MatchRenderPlayer, "userPlayerId" | "role">[],
): TeamPlayerInstructions {
  const result: TeamPlayerInstructions = {};
  for (const player of lineup) {
    const role = String(player.role ?? "").toUpperCase();
    const merged: PlayerInstructions = {
      ...(plan["*"] ?? {}),
      ...(plan[POSITION_GROUPS[role] ?? role] ?? {}),
      ...(plan[role] ?? {}),
    };
    const active = getActiveInstructions(merged, role);
    if (active) result[String(player.userPlayerId)] = active;
  }
  return result;
}

/** Sums over the tracked players of one match. */
export type SimInstructionMetrics = {
  players: number;
  /** Live-ball frames × tracked players while the opponent has the ball. */
  defFrames: number;
  /** ... of which he is the primary or the second presser. */
  pressFrames: number;
  /** Depth from his own goal line (units), summed. */
  defDepthSum: number;
  /** The same while the ball is in the opponent's own half. */
  defHighBallFrames: number;
  defHighBallDepthSum: number;
  /** Units covered while the opponent has the ball. */
  defRunUnits: number;
  /** Live-ball frames × tracked players while his team has the ball (he does not hold it). */
  attFrames: number;
  attDepthSum: number;
  attOffCentreSum: number;
  /** The same with the ball in the final third. */
  attFinalThirdFrames: number;
  attFinalThirdDepthSum: number;
  /** Decisions he took as the ball carrier, by kind. */
  decisions: number;
  shootDecisions: number;
  dribbleDecisions: number;
  passDecisions: number;
  crossDecisions: number;
  riskyPassDecisions: number;
  /** Events he is the actor of. */
  passes: number;
  forwardPasses: number;
  crosses: number;
  dribbles: number;
  tackles: number;
  fouls: number;
  /** Crosses of his team, and how often a tracked player was sent into the box at one. */
  teamCrosses: number;
  boxRuns: number;
  staminaEndSum: number;
  /** His team's match: goals, and the team totals of the engine. */
  goalsFor: number;
  goalsAgainst: number;
  teamTackles: number;
  teamFouls: number;
  teamShots: number;
  /** `man` (IM): tracked players with a man to mark (the plan's orders resolved as at kick-off, MM1). */
  markPairs: number;
  /** Frames × markers while the opponents have the ball and the man is inside the marker's leash (MM7). */
  markFrames: number;
  /** The gap marker – man in those frames (units): the sum and the median of the match. */
  markGapSum: number;
  markGapMedian: number;
  /** How often a marked man got the ball (he owns it after a frame in which he did not). */
  targetReceptions: number;
  /** `tight`: frames × tracked players marking an opponent (any marking job), and the gap to him (units). */
  zoneMarkFrames: number;
  zoneMarkGapSum: number;
  /**
   * Sanity of the movement: live-ball frames × tracked players, the longest
   * step one of them took in a frame (units; a jump shows up here) and the
   * frames in which he stood still although his target was far away.
   */
  liveFrames: number;
  maxStepUnits: number;
  stuckFrames: number;
};

function emptyMetrics(): SimInstructionMetrics {
  return {
    players: 0,
    defFrames: 0,
    pressFrames: 0,
    defDepthSum: 0,
    defHighBallFrames: 0,
    defHighBallDepthSum: 0,
    defRunUnits: 0,
    attFrames: 0,
    attDepthSum: 0,
    attOffCentreSum: 0,
    attFinalThirdFrames: 0,
    attFinalThirdDepthSum: 0,
    decisions: 0,
    shootDecisions: 0,
    dribbleDecisions: 0,
    passDecisions: 0,
    crossDecisions: 0,
    riskyPassDecisions: 0,
    passes: 0,
    forwardPasses: 0,
    crosses: 0,
    dribbles: 0,
    tackles: 0,
    fouls: 0,
    teamCrosses: 0,
    boxRuns: 0,
    staminaEndSum: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    teamTackles: 0,
    teamFouls: 0,
    teamShots: 0,
    markPairs: 0,
    markFrames: 0,
    markGapSum: 0,
    markGapMedian: 0,
    targetReceptions: 0,
    zoneMarkFrames: 0,
    zoneMarkGapSum: 0,
    liveFrames: 0,
    maxStepUnits: 0,
    stuckFrames: 0,
  };
}

const ownGoalY = (side: Side) => (side === "home" ? 96 : 4);

/**
 * The metrics of the tracked players of `side` over one match. `markTargets`:
 * marker id → the opponent his man-marking order points at, the same in both
 * arms (the control arm applies no order, so its lineup carries no target).
 */
export function computeInstructionMetrics(
  timeline: MatchSnapshot[],
  side: Side,
  trackedIds: readonly number[],
  markTargets: Readonly<Record<number, number>> = {},
): SimInstructionMetrics {
  const result = emptyMetrics();
  const tracked = new Set(trackedIds.map(Number));
  result.players = tracked.size;
  const goalY = ownGoalY(side);
  const forward = side === "home" ? -1 : 1;
  const playersOf = (snapshot: MatchSnapshot) =>
    side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
  const opponentsOf = (snapshot: MatchSnapshot) =>
    side === "home" ? snapshot.awayPlayers : snapshot.homePlayers;
  const riskyStyles = new Set(["through", "long", "lob"]);
  const markedIds = new Set(Object.values(markTargets).map(Number));
  result.markPairs = Object.keys(markTargets).length;
  const markGaps: number[] = [];
  let lastOwnerId: number | null = null;

  timeline.forEach((snapshot) => {
    if (snapshot.matchStep !== "play") return;
    const highlight = snapshot.highlight;
    const event = highlight?.event ?? null;
    const ballDepth = Math.abs(snapshot.ball.y - goalY);
    const ownBall = snapshot.possession === side;
    const mine = playersOf(snapshot).filter((player) => tracked.has(player.userPlayerId));
    const opponents = opponentsOf(snapshot);
    const ownerId = snapshot.ball.ownerPlayerId ?? null;
    if (ownerId != null && ownerId !== lastOwnerId && markedIds.has(ownerId)) {
      result.targetReceptions += 1;
    }
    lastOwnerId = ownerId;

    // Where he stands and what he does without the ball.
    const defensive = snapshot.tactical?.defensiveDecision;
    for (const player of mine) {
      const depth = Math.abs(player.y - goalY);
      if (player.move) {
        const step = Math.hypot(player.move.toX - player.move.fromX, player.move.toY - player.move.fromY);
        result.liveFrames += 1;
        result.maxStepUnits = Math.max(result.maxStepUnits, step);
        const toTarget = Math.hypot(
          Number(player.targetX ?? player.x) - player.x,
          Number(player.targetY ?? player.y) - player.y,
        );
        if (step < STUCK_STEP_UNITS && toTarget > STUCK_TARGET_UNITS) result.stuckFrames += 1;
      }
      if (!ownBall) {
        result.defFrames += 1;
        result.defDepthSum += depth;
        if (ballDepth > HALF_DEPTH) {
          result.defHighBallFrames += 1;
          result.defHighBallDepthSum += depth;
        }
        if (player.move) {
          result.defRunUnits += Math.hypot(
            player.move.toX - player.move.fromX,
            player.move.toY - player.move.fromY,
          );
        }
        if (
          defensive?.side === side &&
          (defensive.primaryPresserId === player.userPlayerId ||
            defensive.secondaryPresserIds.includes(player.userPlayerId))
        ) {
          result.pressFrames += 1;
        }
        // `man`: how near his man he is while the man is inside his leash.
        const targetId = markTargets[player.userPlayerId];
        const man = targetId == null ? null : opponents.find((item) => item.userPlayerId === targetId);
        if (man && man.card !== "red" && getDepthFromOwnGoal(man, side) <= getMarkLeashDepth(player.role)) {
          const markGap = Math.hypot(player.x - man.x, player.y - man.y);
          result.markFrames += 1;
          result.markGapSum += markGap;
          markGaps.push(markGap);
        }
        // `tight`: how near the opponent he marks this frame he is.
        const marking = player.defensiveAssignment;
        if (
          marking?.opponentId != null &&
          (marking.state === "MarkOpponent" || marking.state === "TrackRunner")
        ) {
          const opponent = opponents.find((item) => item.userPlayerId === marking.opponentId);
          if (opponent) {
            result.zoneMarkFrames += 1;
            result.zoneMarkGapSum += Math.hypot(player.x - opponent.x, player.y - opponent.y);
          }
        }
      } else if (snapshot.ball.ownerPlayerId !== player.userPlayerId) {
        result.attFrames += 1;
        result.attDepthSum += depth;
        result.attOffCentreSum += Math.abs(player.x - 50);
        if (ballDepth >= FINAL_THIRD_DEPTH) {
          result.attFinalThirdFrames += 1;
          result.attFinalThirdDepthSum += depth;
        }
      }
    }

    // What he chooses on the ball.
    const decision = snapshot.tactical?.attackingDecision;
    if (decision && tracked.has(decision.actorPlayerId) && ownBall) {
      result.decisions += 1;
      if (decision.kind === "shoot") result.shootDecisions += 1;
      else if (decision.kind === "dribble") result.dribbleDecisions += 1;
      else if (decision.kind === "pass") {
        result.passDecisions += 1;
        if ((decision.passStyle as string) === "cross") result.crossDecisions += 1;
        if (riskyStyles.has(decision.passStyle as string)) result.riskyPassDecisions += 1;
      }
    }

    // Events.
    const isCross = event === EMatchEvent.PASS && (highlight.passStyle as string) === "cross";
    if (isCross && highlight.teamSide === side) {
      result.teamCrosses += 1;
      result.boxRuns += mine.filter(
        (player) =>
          player.userPlayerId !== highlight.actorPlayerId &&
          player.move?.intent === "attack_space" &&
          (player.aiState === "ATTACK_SPACE" || player.aiState === "BACK_POST_RUN"),
      ).length;
    }
    const actorId = highlight?.actorPlayerId;
    if (actorId == null || !tracked.has(actorId) || highlight.teamSide !== side) return;
    if (event === EMatchEvent.PASS) {
      result.passes += 1;
      if (isCross) result.crosses += 1;
      const fromY = Number(snapshot.ball.fromY ?? snapshot.ball.y);
      const gained = (((snapshot.ball.y - fromY) * forward) / 100) * PITCH_LENGTH_M;
      if (gained >= FORWARD_PASS_METERS) result.forwardPasses += 1;
    } else if (event === EMatchEvent.DRIBBLE) {
      result.dribbles += 1;
    } else if (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE) {
      result.tackles += 1;
    } else if (event === EMatchEvent.FOUL) {
      result.fouls += 1;
    }
  });

  if (markGaps.length) {
    markGaps.sort((left, right) => left - right);
    const middle = Math.floor(markGaps.length / 2);
    result.markGapMedian =
      markGaps.length % 2 ? markGaps[middle] : (markGaps[middle - 1] + markGaps[middle]) / 2;
  }

  const last = timeline.at(-1);
  if (last) {
    for (const player of playersOf(last)) {
      if (tracked.has(player.userPlayerId)) result.staminaEndSum += Number(player.stamina ?? 0);
    }
    result.goalsFor = Number(side === "home" ? last.homeScore : last.awayScore) || 0;
    result.goalsAgainst = Number(side === "home" ? last.awayScore : last.homeScore) || 0;
    result.teamTackles = Number(last.matchStats?.[side]?.tackles ?? 0);
    result.teamFouls = Number(last.matchStats?.[side]?.fouls ?? 0);
    result.teamShots = Number(last.matchStats?.[side]?.shots ?? 0);
  }
  return result;
}

type Rate = {
  key: string;
  label: string;
  value: (m: SimInstructionMetrics) => number | null;
};

const ratio = (top: number, bottom: number) => (bottom > 0 ? top / bottom : null);
const unitsToMetersAlong = (units: number) => (units / 100) * PITCH_LENGTH_M;
const unitsToMetersAcross = (units: number) => (units / 100) * PITCH_WIDTH_M;

/** What each match is reduced to for the A/B table (null: nothing to measure in that match). */
export const INSTRUCTION_RATES: readonly Rate[] = [
  { key: "pressShare", label: "Khung là người áp sát / khung mất bóng", value: (m) => ratio(m.pressFrames, m.defFrames) },
  { key: "defDepth", label: "Độ sâu khi mất bóng (m từ khung thành nhà)", value: (m) => { const v = ratio(m.defDepthSum, m.defFrames); return v == null ? null : unitsToMetersAlong(v); } },
  { key: "defDepthHighBall", label: "Độ sâu khi đối thủ cầm bóng ở sân của họ (m)", value: (m) => { const v = ratio(m.defHighBallDepthSum, m.defHighBallFrames); return v == null ? null : unitsToMetersAlong(v); } },
  { key: "defRun", label: "Quãng chạy khi mất bóng (đv / khung)", value: (m) => ratio(m.defRunUnits, m.defFrames) },
  { key: "attDepth", label: "Độ cao khi đội cầm bóng (m)", value: (m) => { const v = ratio(m.attDepthSum, m.attFrames); return v == null ? null : unitsToMetersAlong(v); } },
  { key: "attDepthFinalThird", label: "Độ cao khi bóng ở 1/3 cuối (m)", value: (m) => { const v = ratio(m.attFinalThirdDepthSum, m.attFinalThirdFrames); return v == null ? null : unitsToMetersAlong(v); } },
  { key: "attOffCentre", label: "Độ lệch trục giữa khi đội cầm bóng (m)", value: (m) => { const v = ratio(m.attOffCentreSum, m.attFrames); return v == null ? null : unitsToMetersAcross(v); } },
  { key: "shootShare", label: "Quyết định sút / quyết định khi cầm bóng", value: (m) => ratio(m.shootDecisions, m.decisions) },
  { key: "dribbleShare", label: "Quyết định rê / quyết định khi cầm bóng", value: (m) => ratio(m.dribbleDecisions, m.decisions) },
  { key: "passShare", label: "Quyết định chuyền / quyết định khi cầm bóng", value: (m) => ratio(m.passDecisions, m.decisions) },
  { key: "crossShare", label: "Quyết định tạt / quyết định khi cầm bóng", value: (m) => ratio(m.crossDecisions, m.decisions) },
  { key: "riskyPassShare", label: "Chuyền xuyên tuyến, dài, bổng / quyết định chuyền", value: (m) => ratio(m.riskyPassDecisions, m.passDecisions) },
  { key: "forwardPassShare", label: "Đường chuyền tiến ≥ 8 m / đường chuyền", value: (m) => ratio(m.forwardPasses, m.passes) },
  { key: "crosses", label: "Quả tạt / cầu thủ / trận", value: (m) => ratio(m.crosses, m.players) },
  { key: "dribbles", label: "Pha rê / cầu thủ / trận", value: (m) => ratio(m.dribbles, m.players) },
  { key: "tackles", label: "Pha tắc / cầu thủ / trận", value: (m) => ratio(m.tackles, m.players) },
  { key: "fouls", label: "Lỗi / cầu thủ / trận", value: (m) => ratio(m.fouls, m.players) },
  { key: "boxRunsPerCross", label: "Lần vào vòng cấm / cầu thủ / quả tạt của đội", value: (m) => ratio(m.boxRuns, m.teamCrosses * m.players) },
  { key: "markGap", label: "Khoảng cách tới mục tiêu kèm 1 đối 1 (đv, trung vị của trận)", value: (m) => (m.markFrames ? m.markGapMedian : null) },
  { key: "targetReceptions", label: "Số lần mục tiêu kèm 1 đối 1 có bóng / mục tiêu / trận", value: (m) => ratio(m.targetReceptions, m.markPairs) },
  { key: "zoneMarkShare", label: "Khung đang kèm một đối thủ / khung mất bóng", value: (m) => ratio(m.zoneMarkFrames, m.defFrames) },
  { key: "zoneMarkGap", label: "Khoảng cách tới đối thủ đang kèm (đv)", value: (m) => ratio(m.zoneMarkGapSum, m.zoneMarkFrames) },
  { key: "maxStep", label: "Bước dài nhất trong một khung (đv, lớn nhất của trận)", value: (m) => (m.liveFrames ? m.maxStepUnits : null) },
  { key: "stuckShare", label: "Khung đứng yên khi đích còn xa hơn 4 đv / khung bóng sống", value: (m) => ratio(m.stuckFrames, m.liveFrames) },
  { key: "staminaEnd", label: "Thể lực cuối trận", value: (m) => ratio(m.staminaEndSum, m.players) },
  { key: "teamTackles", label: "Pha tắc của đội / trận", value: (m) => m.teamTackles },
  { key: "teamFouls", label: "Lỗi của đội / trận", value: (m) => m.teamFouls },
  { key: "teamShots", label: "Cú sút của đội / trận", value: (m) => m.teamShots },
  { key: "goalsFor", label: "Bàn thắng của đội / trận", value: (m) => m.goalsFor },
  { key: "goalsAgainst", label: "Bàn thua của đội / trận", value: (m) => m.goalsAgainst },
  { key: "points", label: "Điểm số (thắng 1, hoà 0,5)", value: (m) => (m.goalsFor > m.goalsAgainst ? 1 : m.goalsFor === m.goalsAgainst ? 0.5 : 0) },
];

export type SimInstructionComparison = {
  key: string;
  label: string;
  /** Matches both arms could measure. */
  matches: number;
  control: number;
  treated: number;
  /** Mean of the per-match differences (treated − control) and its standard error. */
  difference: number;
  standardError: number;
  /** treated / control (null when the control is 0). */
  ratio: number | null;
};

/**
 * The A/B table: each rate in the control arm and in the treated arm, paired
 * match by match (the two arms play the same matchups and seeds).
 */
export function compareInstructionArms(
  control: readonly (SimInstructionMetrics | null | undefined)[],
  treated: readonly (SimInstructionMetrics | null | undefined)[],
): SimInstructionComparison[] {
  return INSTRUCTION_RATES.map((rate) => {
    const pairs: Array<[number, number]> = [];
    const count = Math.min(control.length, treated.length);
    for (let index = 0; index < count; index += 1) {
      const left = control[index] ? rate.value(control[index]) : null;
      const right = treated[index] ? rate.value(treated[index]) : null;
      if (left == null || right == null) continue;
      pairs.push([left, right]);
    }
    const n = pairs.length;
    const mean = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const controlMean = mean(pairs.map(([left]) => left));
    const treatedMean = mean(pairs.map(([, right]) => right));
    const differences = pairs.map(([left, right]) => right - left);
    const difference = mean(differences);
    const variance =
      n > 1
        ? differences.reduce((sum, value) => sum + (value - difference) ** 2, 0) / (n - 1)
        : 0;
    return {
      key: rate.key,
      label: rate.label,
      matches: n,
      control: controlMean,
      treated: treatedMean,
      difference,
      standardError: n > 1 ? Math.sqrt(variance / n) : 0,
      ratio: controlMean !== 0 ? treatedMean / controlMean : null,
    };
  });
}
