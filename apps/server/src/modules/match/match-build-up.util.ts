import type { MidfieldDuty, PossessionZone } from "./match-midfield.util";
import type { MatchRole } from "./match-roles.util";

/**
 * Team rules on top of the raw value of a pass or a shot: build-up from the
 * back, long balls, passes back and the crowded box (logic.md 26.4–26.6).
 * Pure functions; every number is in points of the 0–100 option scale.
 */

export type BuildUpPoint = { x: number; y: number };

export const BUILD_UP_BALANCE = Object.freeze({
  /** A lofted pass longer than this (metres) counts as a long ball. */
  longBallMeters: 28,
  /** A pass along the ground this long is a long ball too. */
  longGroundPassMeters: 33,
  longBallPenalty: 12,
  /** Extra cost when a safe short option is on. */
  longBallOutletPenalty: 27,
  longBallLaunchScale: 1.2,
  /** Completion of the best short option that counts as "safe" / "none". */
  safeOutlet: 0.65,
  timedRunCompletion: 0.55,
  /** U1: passes to a marked teammate or of a few metres in front of the own goal. */
  markedReceiverGap: 4,
  markedReceiverPenalty: 15,
  goalFrontDepth: 18,
  goalFrontHalfWidth: 22,
  goalFrontShortMeters: 9,
  goalFrontPenalty: 16,
  freeMidfielderBonus: 9,
  freeFullBackBonus: 4,
  /** V1 / V2: passes back. */
  backPassFreeMeters: 14,
  backPassPerMeter: 1.5,
  backPassMaxPenalty: 30,
  skipMidfieldBackPenalty: 13,
  /** H1: lay the ball off to the nearest midfielder. */
  layoffMeters: 17,
  layoffBonus: 9,
  /** H3: shield the ball while the support arrives. */
  holdUpBonus: 12,
  /** K1–K5. */
  boxDepth: 16.5,
  boxHalfWidth: 31,
  crowdedBoxPlayers: 5,
  shotLaneHalfWidth: 3.2,
  crowdedShotMeters: 16,
  crowdedShotBase: 14,
  crowdedShotPerBlocker: 9,
  crowdedShotPerPlayer: 4,
  crowdedShotMaxPenalty: 44,
  recycleBonus: 11,
  switchFromCrowdBonus: 8,
  /** K3: cross or cut-back with at least two team-mates in the box. */
  deliveryBonus: 9,
  /** C1–C6: limits on the best short outlet (0–1) below which the ball is cleared. */
  clearDepth: 23,
  clearHalfWidth: 34,
  clearOutlet: 0.56,
  clearPressure: 0.5,
  reboundClearDepth: 17,
  reboundClearOutlet: 0.72,
  reboundClearPressure: 0.25,
  sidelineDepth: 40,
  sidelineOffCentre: 37,
  sidelineOutlet: 0.44,
  sidelinePressure: 0.7,
  protectLeadMinute: 80,
  protectLeadDepth: 34,
  protectLeadOutlet: 0.66,
  protectLeadPressure: 0.4,
});

export type BuildUpPassInput = {
  zone: PossessionZone;
  carrierRole: MatchRole;
  receiverRole: MatchRole;
  receiverDuty: MidfieldDuty | null;
  isLofted: boolean;
  isSwitch: boolean;
  passMeters: number;
  /** Metres toward the opponent's goal; negative when the ball goes back. */
  forwardMeters: number;
  /** Real chance that the pass arrives. */
  completion: number;
  /** Units between the target and the nearest opponent. */
  receiverGap: number;
  /** Target: units from the own goal line, and from the middle of the pitch. */
  targetOwnDepth: number;
  targetOffCentre: number;
  closePressure: number;
  directness: number;
  prefersPossession: boolean;
  hasTimedRun: boolean;
  /**
   * logic.md 7.7 PS7: share of the U8 long-ball penalty a coach's long-ball
   * style keeps (missing = 1, no style).
   */
  longBallPenaltyScale?: number;
  /** logic.md 28 MF8: the ball side is crowded and this switch finds the free far side. */
  isCrowdSwitch?: boolean;
  /** Best completion among the other short passes / short passes to a midfielder. */
  bestShortCompletion: number;
  bestMidfieldCompletion: number;
};

export type BuildUpVerdict = { adjustment: number; codes: string[] };

/** Points a pass gains or loses for what it does to the team's build-up. */
export function evaluateBuildUpPass(input: BuildUpPassInput): BuildUpVerdict {
  const balance = BUILD_UP_BALANCE;
  const codes: string[] = [];
  let adjustment = 0;
  const add = (points: number, code: string) => {
    if (Math.abs(points) < 0.05) return;
    adjustment += points;
    codes.push(code);
  };
  const isForwardCarrier = ["ST", "W", "AM"].includes(input.carrierRole);

  // U8, L1–L3: the long ball is the exception, not the way out.
  if (
    input.zone !== "finish" &&
    (input.isLofted
      ? input.passMeters > balance.longBallMeters
      : input.passMeters > balance.longGroundPassMeters) &&
    input.forwardMeters > -4
  ) {
    const outlet = clamp((input.bestShortCompletion - 0.5) / 0.35, 0, 1);
    if (input.hasTimedRun && input.completion >= balance.timedRunCompletion) {
      codes.push("L1");
    } else if (input.bestShortCompletion < balance.safeOutlet && input.closePressure >= 0.4) {
      add(-4, "L2");
    } else {
      const isFreeSwitch =
        input.isSwitch &&
        input.receiverGap >= 10 &&
        (input.forwardMeters < 16 || input.isCrowdSwitch === true);
      add(
        -(balance.longBallPenalty + balance.longBallOutletPenalty * outlet) *
          (1.15 - input.directness * 0.9) *
          (input.zone === "launch" ? balance.longBallLaunchScale : 1) *
          (isFreeSwitch ? 0.3 : 1) *
          (input.longBallPenaltyScale ?? 1),
        isFreeSwitch ? "U6" : "U8",
      );
    }
  }

  if (input.zone === "launch") {
    // U1: never into a marked man or sideways in front of the own goal.
    add(
      -clamp(1 - input.receiverGap / balance.markedReceiverGap, 0, 1) *
        balance.markedReceiverPenalty,
      "U1",
    );
    if (
      input.targetOwnDepth <= balance.goalFrontDepth &&
      input.targetOffCentre <= balance.goalFrontHalfWidth &&
      input.passMeters < balance.goalFrontShortMeters
    ) {
      add(
        -balance.goalFrontPenalty *
          clamp(1.25 - input.passMeters / balance.goalFrontShortMeters, 0.25, 1),
        "U1",
      );
    }
    if (input.receiverRole === "FB" && input.receiverGap >= 7 && input.completion >= 0.75) {
      add(balance.freeFullBackBonus, "U5");
    }
  }
  if (
    input.zone !== "finish" &&
    (input.receiverDuty === "anchor" || input.receiverDuty === "connector") &&
    ["GK", "CB", "FB"].includes(input.carrierRole) &&
    input.forwardMeters > 2 &&
    input.receiverGap >= 5 &&
    input.completion >= 0.72
  ) {
    add(balance.freeMidfielderBonus * clamp(input.receiverGap / 9, 0.5, 1), "U2");
  }

  // V1–V4: the ball does not travel back over the midfield.
  const isRecycleByBackLine =
    ["GK", "CB", "FB"].includes(input.carrierRole) && input.zone === "launch";
  if (input.forwardMeters < -4 && !isRecycleByBackLine) {
    const excess = Math.max(0, input.passMeters - balance.backPassFreeMeters);
    const nothingElse =
      input.closePressure >= 0.66 &&
      Math.max(input.bestShortCompletion, input.bestMidfieldCompletion) < 0.55;
    const scale = (nothingElse ? 0.3 : 1) * (input.prefersPossession ? 0.8 : 1);
    add(-Math.min(balance.backPassMaxPenalty, excess * balance.backPassPerMeter) * scale, "V1");
    if (
      isForwardCarrier &&
      ["CB", "GK"].includes(input.receiverRole) &&
      input.bestMidfieldCompletion >= 0.62
    ) {
      add(-balance.skipMidfieldBackPenalty * scale, "V2");
    }
  }

  // H1: a forward who is closed down lays it off to the nearest midfielder.
  if (
    isForwardCarrier &&
    input.receiverDuty != null &&
    input.passMeters <= balance.layoffMeters &&
    input.completion >= 0.68 &&
    input.closePressure >= 0.45
  ) {
    add(balance.layoffBonus * clamp(0.3 + input.closePressure, 0.5, 1), "H1");
  }
  return { adjustment, codes };
}

export type BoxCrowd = {
  /** Opponents (without the keeper) inside the 16 m area. */
  boxPlayers: number;
  /** Opponents standing in the way of the shot. */
  laneBlockers: number;
  isCrowded: boolean;
};

/** 26.6: how many opponents defend the box and how many block this very shot. */
export function evaluateBoxCrowd(input: {
  shooter: BuildUpPoint;
  goal: BuildUpPoint;
  /** Opponents without the goalkeeper. */
  opponents: BuildUpPoint[];
}): BoxCrowd {
  const balance = BUILD_UP_BALANCE;
  const boxPlayers = input.opponents.filter(
    (opponent) =>
      Math.abs(opponent.y - input.goal.y) <= balance.boxDepth &&
      Math.abs(opponent.x - input.goal.x) <= balance.boxHalfWidth,
  ).length;
  const dx = input.goal.x - input.shooter.x;
  const dy = input.goal.y - input.shooter.y;
  const length = Math.max(0.01, Math.hypot(dx, dy));
  const laneBlockers = input.opponents.filter((opponent) => {
    const along =
      ((opponent.x - input.shooter.x) * dx + (opponent.y - input.shooter.y) * dy) / length;
    const aside =
      Math.abs((opponent.x - input.shooter.x) * dy - (opponent.y - input.shooter.y) * dx) / length;
    return along > 0.5 && along < length && aside <= balance.shotLaneHalfWidth;
  }).length;
  return {
    boxPlayers,
    laneBlockers,
    isCrowded:
      laneBlockers >= 2 || (boxPlayers >= balance.crowdedBoxPlayers && laneBlockers >= 1),
  };
}

/** K1 / K5 / K6: points a shot from outside the box loses when the box is packed. */
export function getCrowdedShotPenalty(input: {
  crowd: BoxCrowd;
  shotMeters: number;
  expectedGoal: number;
}) {
  const balance = BUILD_UP_BALANCE;
  if (!input.crowd.isCrowded || input.shotMeters < balance.crowdedShotMeters) return 0;
  const raw =
    balance.crowdedShotBase +
    Math.max(0, input.crowd.laneBlockers - 1) * balance.crowdedShotPerBlocker +
    Math.max(0, input.crowd.boxPlayers - balance.crowdedBoxPlayers + 1) *
      balance.crowdedShotPerPlayer;
  // A real chance is still taken.
  return Math.min(balance.crowdedShotMaxPenalty, raw) * clamp(1.5 - input.expectedGoal / 0.12, 0, 1);
}

/** K1 / K2: points for playing out of the crowd to a free man at the rim or on the far side. */
export function getRecycleBonus(input: {
  crowd: BoxCrowd;
  carrierGoalMeters: number;
  receiverGap: number;
  targetGoalMeters: number;
  lateralUnits: number;
  completion: number;
}) {
  const balance = BUILD_UP_BALANCE;
  if (!input.crowd.isCrowded || input.carrierGoalMeters > 34 || input.completion < 0.65) return 0;
  const isRim = input.targetGoalMeters >= 15 && input.targetGoalMeters <= 31;
  const rim = isRim && input.receiverGap >= 4 ? clamp(input.receiverGap / 8, 0.5, 1) : 0;
  const farSide = input.lateralUnits >= 30 && input.receiverGap >= 7 ? 1 : 0;
  return rim * balance.recycleBonus + farSide * balance.switchFromCrowdBonus;
}

export type ClearanceDecision = {
  code: "C1" | "C2" | "C3" | "C5" | "C6";
  kind: "foot" | "sideline";
};

/**
 * 25.7: when the player on the ball gets rid of it. A team that keeps the ball
 * on the ground needs a worse situation before it clears.
 */
export function evaluateClearance(input: {
  /** Units from the own goal line / from the middle of the pitch. */
  ownDepth: number;
  offCentre: number;
  closePressure: number;
  /** Best short pass that is on, 0–1 (already discounted for marked receivers). */
  bestOutlet: number;
  /** He won the ball this very moment from a rebound or a scramble. */
  isFirstTouchAfterScramble: boolean;
  isKeeper: boolean;
  prefersPossession: boolean;
  minute: number;
  /** Goals ahead (negative when behind). */
  lead: number;
}): ClearanceDecision | null {
  const balance = BUILD_UP_BALANCE;
  const patience = input.prefersPossession ? 0.08 : 0;
  const isNearGoal = input.offCentre <= balance.clearHalfWidth;
  const isUnder = (pressure: number, outlet: number) =>
    input.closePressure >= pressure && input.bestOutlet < outlet - patience;

  if (
    input.isFirstTouchAfterScramble &&
    !input.isKeeper &&
    isNearGoal &&
    input.ownDepth <= balance.reboundClearDepth &&
    isUnder(balance.reboundClearPressure, balance.reboundClearOutlet)
  ) {
    return { code: "C2", kind: "foot" };
  }
  if (
    input.ownDepth <= balance.clearDepth &&
    isNearGoal &&
    isUnder(balance.clearPressure, balance.clearOutlet)
  ) {
    return { code: input.isKeeper ? "C5" : "C1", kind: "foot" };
  }
  if (
    !input.isKeeper &&
    input.ownDepth <= balance.sidelineDepth &&
    input.offCentre >= balance.sidelineOffCentre &&
    isUnder(balance.sidelinePressure, balance.sidelineOutlet)
  ) {
    return { code: "C3", kind: "sideline" };
  }
  if (
    input.lead > 0 &&
    input.minute >= balance.protectLeadMinute &&
    input.ownDepth <= balance.protectLeadDepth &&
    isUnder(balance.protectLeadPressure, balance.protectLeadOutlet)
  ) {
    return { code: "C6", kind: "foot" };
  }
  return null;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}
