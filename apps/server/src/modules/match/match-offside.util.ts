/**
 * Offside line, offside calls, run mistiming and onside discipline.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { resolveAttackAwareness } from "src/modules/player/player-stats.util";
import { TrajectoryPoint } from "./match-skills.util";
import { PlayerAIState, SIM_TICK_SECONDS } from "./match-movement.util";
import type { AttackingRunDecision } from "./match-attacking-runs.util";
import type {
  Side,
  RunTimingState,
  OffsideLineInfo,
  OffsideDebug,
  OffsideSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  distance,
  normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";
import { getClampedPlayerAiTendency } from "./match-player.util";

/** logic.md 25.31 TB4: the ball comes down beyond the deepest outfield defender. */
export function isBehindLastDefender(
  target: TrajectoryPoint,
  defending: InternalLineupPlayer[],
  possession: Side,
  positionState: PositionState,
): boolean {
  const depthOf = (y: number) => (possession === "home" ? y - 4 : 96 - y);
  const deepest = Math.min(
    ...defending
      .filter((player) => player.role !== "GK")
      .map((player) => depthOf(getPlayerPosition(positionState, player).y)),
  );
  return Number.isFinite(deepest) && depthOf(target.y) < deepest - 0.5;
}

export function evaluateOffside(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  possession: Side;
  previousPositionState: PositionState;
}): {
  isOffside: boolean;
  warning: boolean;
  lineY: number;
  safeLineY: number;
  distanceToLine: number;
  lineInfo: OffsideLineInfo;
} {
  const lineInfo = getOffsideLine(
    input.possession,
    input.defending,
    input.ball,
    input.previousPositionState,
  );
  const isOffside = isInOffsidePosition({
    attacker: input.receiver,
    attackerPosition: input.receiverPosition,
    attackingSide: input.possession,
    defenders: input.defending,
    ball: input.ball,
    previousPositionState: input.previousPositionState,
  });
  const distanceToLine = getDistanceToOffsideLine(input.receiverPosition, lineInfo);
  const warning =
    !isOffside &&
    distanceToLine <= 3.2 &&
    isInOpponentHalf(input.receiverPosition, input.possession);

  return {
    isOffside,
    warning,
    lineY: lineInfo.effectiveOffsideLineY,
    safeLineY: lineInfo.safeLineY,
    distanceToLine,
    lineInfo,
  };
}

export function getOffsideLine(
  attackingSide: Side,
  defenders: InternalLineupPlayer[],
  ball: TrajectoryPoint,
  previousPositionState: PositionState,
  predictionSeconds = 0,
): OffsideLineInfo {
  const direction = attackDirection(attackingSide);
  const defendingGoalY = attackingSide === "home" ? 0 : 100;
  const defenderYs = defenders
    .map((defender) => {
      const position = previousPositionState.players.get(defender.userPlayerId);
      return position
        ? {
            x: position.x + Number(position.vx ?? 0) * predictionSeconds,
            y: position.y + Number(position.vy ?? 0) * predictionSeconds,
          }
        : defender.anchors;
    })
    .map((position) => position.y)
    .sort((left, right) => (attackingSide === "home" ? left - right : right - left));
  const fallback = attackingSide === "home" ? 18 : 82;
  const secondLastDefenderY = defenderYs[1] ?? defenderYs[0] ?? fallback;
  const effectiveOffsideLineY =
    attackingSide === "home"
      ? Math.min(secondLastDefenderY, ball.y)
      : Math.max(secondLastDefenderY, ball.y);
  const offsideBuffer = 1.6;
  const safeLineY =
    attackingSide === "home"
      ? effectiveOffsideLineY + offsideBuffer
      : effectiveOffsideLineY - offsideBuffer;

  return {
    secondLastDefenderY,
    ballY: ball.y,
    effectiveOffsideLineY,
    safeLineY: clamp(safeLineY, 4, 96),
    direction,
    defendingGoalY,
  };
}

function isInOffsidePosition(input: {
  attacker: InternalLineupPlayer;
  attackerPosition: TrajectoryPoint;
  attackingSide: Side;
  defenders: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  previousPositionState: PositionState;
}) {
  const line = getOffsideLine(
    input.attackingSide,
    input.defenders,
    input.ball,
    input.previousPositionState,
  );
  const attackingHalf = isInOpponentHalf(input.attackerPosition, input.attackingSide);
  const aheadOfBall =
    input.attackingSide === "home"
      ? input.attackerPosition.y < input.ball.y - 0.1
      : input.attackerPosition.y > input.ball.y + 0.1;
  const beyondSecondLast =
    input.attackingSide === "home"
      ? input.attackerPosition.y < line.secondLastDefenderY - 0.1
      : input.attackerPosition.y > line.secondLastDefenderY + 0.1;

  return attackingHalf && aheadOfBall && beyondSecondLast;
}

export const OFFSIDE_BALANCE = Object.freeze({
  /** Chance a runner near the line sets off early: base + predicted risk × riskWeight. */
  mistimeBase: 0.05,
  mistimeRiskWeight: 0.75,
  /** How far (pitch units) an early runner is ahead of where the AI expected. */
  mistimeMinUnits: 0.8,
  mistimeRangeUnits: 2.4,
});

/**
 * Runners do not time every run perfectly (plan.md Phase 7). A runner moving
 * on the line sometimes sets off early: the further the AI's predicted offside
 * risk, and the weaker his anticipation, the likelier. That is where offsides
 * come from; with perfect timing none were ever given.
 */
export function applyRunMistiming(input: {
  position: TrajectoryPoint;
  receiver: InternalLineupPlayer;
  runState: string | null;
  predictedOffsideRisk: number;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint {
  if (!input.runState || !["TriggerRun", "CurveRun", "PrepareRun"].includes(input.runState)) {
    return input.position;
  }
  const balance = OFFSIDE_BALANCE;
  // logic.md 25.27 AA1: reading when to go is mostly attackAwareness.
  const anticipation =
    (resolveAttackAwareness(input.receiver.raw.stats) * 0.6 +
      input.receiver.raw.stats.vision * 0.2 +
      input.receiver.raw.stats.balance * 0.1 +
      input.receiver.raw.stats.acceleration * 0.1) /
    100;
  const chance = clamp(
    (balance.mistimeBase + input.predictedOffsideRisk * balance.mistimeRiskWeight) *
      (1.35 - anticipation * 0.6),
    0,
    0.6,
  );
  const random = createDeterministicSkillRandom(
    input.nextTick * 13 + 3,
    input.receiver.userPlayerId * 7 + 11,
  );
  if (random() >= chance) return input.position;
  const early = balance.mistimeMinUnits + random() * balance.mistimeRangeUnits;
  return {
    x: input.position.x,
    y: clamp(input.position.y + attackDirection(input.possession) * early, 3, 97),
  };
}

export function captureOffsideSnapshot(input: {
  passer: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  passStartTick: number;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  possession: Side;
  previousPositionState: PositionState;
  passReleaseTimeSeconds?: number;
  predictedBallPosition?: TrajectoryPoint;
}): OffsideSnapshot {
  const passReleaseTimeSeconds = Math.max(0, input.passReleaseTimeSeconds ?? 0);
  const predictedBallPosition = input.predictedBallPosition ?? input.ball;
  const offsideLineAtPass = getOffsideLine(
    input.possession,
    input.defending,
    predictedBallPosition,
    input.previousPositionState,
    passReleaseTimeSeconds,
  );
  const inOpponentHalf = isInOpponentHalf(input.receiverPosition, input.possession);
  const aheadOfBall =
    input.possession === "home"
      ? input.receiverPosition.y < predictedBallPosition.y - 0.1
      : input.receiverPosition.y > predictedBallPosition.y + 0.1;
  const beyondSecondLast =
    input.possession === "home"
      ? input.receiverPosition.y < offsideLineAtPass.secondLastDefenderY - 0.1
      : input.receiverPosition.y > offsideLineAtPass.secondLastDefenderY + 0.1;
  const wasReceiverOffsideAtPass = inOpponentHalf && aheadOfBall && beyondSecondLast;

  return {
    passerId: input.passer.userPlayerId,
    receiverId: input.receiver.userPlayerId,
    passStartTick: input.passStartTick,
    ballStartPosition: { x: input.ball.x, y: input.ball.y },
    receiverPositionAtPass: { x: input.receiverPosition.x, y: input.receiverPosition.y },
    offsideLineAtPass,
    wasReceiverOffsideAtPass,
    involvedPlayers: [input.passer.userPlayerId, input.receiver.userPlayerId],
    passReleaseTimeSeconds,
    predictedBallPosition,
    predictedDefenderLineY: offsideLineAtPass.secondLastDefenderY,
  };
}

export function checkOffsideOnReceive(receiver: InternalLineupPlayer, snapshot: OffsideSnapshot | null) {
  const receiverWasOffsideAtPass = Boolean(
    snapshot?.receiverId === receiver.userPlayerId && snapshot.wasReceiverOffsideAtPass,
  );

  return {
    receiverWasOffsideAtPass,
    offsideCalledOnReceive: receiverWasOffsideAtPass,
  };
}

function getDistanceToOffsideLine(position: TrajectoryPoint, line: OffsideLineInfo) {
  return line.direction < 0
    ? position.y - line.effectiveOffsideLineY
    : line.effectiveOffsideLineY - position.y;
}

function isInOpponentHalf(position: TrajectoryPoint, attackingSide: Side) {
  return attackingSide === "home" ? position.y < 50 : position.y > 50;
}

export function getOffsideAwareTarget(input: {
  player: InternalLineupPlayer;
  playerPosition: TrajectoryPoint;
  desiredTarget: TrajectoryPoint;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  isIntendedReceiver: boolean;
  tick: number;
}): { target: TrajectoryPoint; aiState: PlayerAIState } {
  const role = normalizeRole(input.player.role);
  if (role === "GK" || role === "CB" || input.player.side !== input.possession) {
    return { target: input.desiredTarget, aiState: "HOLD_POSITION" };
  }

  const currentOffside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.playerPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const targetOffside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.desiredTarget,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const direction = attackDirection(input.possession);
  const runTimingBuffer = role === "ST" ? 0.9 : role === "W" ? 1.3 : 2;
  const safeY = clamp(
    currentOffside.lineInfo.effectiveOffsideLineY - direction * runTimingBuffer,
    6,
    94,
  );
  const lateralMicro =
    Math.sin(input.tick * SIM_TICK_SECONDS * 1.15 + input.player.userPlayerId * 0.73) * 2.6;
  const passReady =
    input.isIntendedReceiver &&
    !currentOffside.isOffside &&
    distance(input.playerPosition, input.ball) <= 42;

  if (currentOffside.isOffside) {
    return {
      target: {
        x: clamp(input.playerPosition.x + lateralMicro * 0.6, 8, 92),
        y: safeY,
      },
      aiState: role === "ST" || role === "W" ? "CHECK_BACK_ONSIDE" : "DROP_SHORT",
    };
  }

  if (targetOffside.isOffside && !passReady) {
    const state: PlayerAIState =
      role === "ST"
        ? "RUN_ON_SHOULDER"
        : role === "W"
          ? "CURVED_RUN"
          : role === "CM"
            ? "THIRD_MAN_RUN"
            : "STAY_ONSIDE";

    return {
      target: {
        x: clamp(input.desiredTarget.x + lateralMicro, 8, 92),
        y: safeY,
      },
      aiState: state,
    };
  }

  if (currentOffside.warning && !passReady) {
    const state: PlayerAIState =
      role === "ST" ? "DELAY_RUN" : role === "W" ? "DIAGONAL_RUN" : "STAY_ONSIDE";
    return {
      target: {
        x: clamp(input.desiredTarget.x + lateralMicro, 8, 92),
        y: lerp(input.desiredTarget.y, safeY, 0.58),
      },
      aiState: state,
    };
  }

  if (passReady && (role === "ST" || role === "W")) {
    return {
      target: input.desiredTarget,
      aiState: role === "W" ? "DIAGONAL_RUN" : "ATTACK_SPACE_BEHIND",
    };
  }

  return {
    target: input.desiredTarget,
    aiState: role === "FB" ? "OVERLAP" : role === "CM" ? "THIRD_MAN_RUN" : "ATTACK_SPACE",
  };
}

/** logic.md 25.26 V2–V3. */
export const ONSIDE_DISCIPLINE_BALANCE = Object.freeze({
  baseChance: 0.62,
  awarenessGain: 0.3,
  eagernessCost: 0.14,
  minChance: 0.5,
  maxChance: 0.96,
  /** A misread line lasts this many ticks before the next read. */
  readTicks: 3,
  /** How far past the line a misread run goes (units), and more when eager. */
  overstepUnits: 1.2,
  eagerOverstepUnits: 1.6,
});

/**
 * Attack awareness 0–1 (logic.md 25.26 V2): the stored attackAwareness, else
 * the one fallback of logic.md 5.0 / 25.27 (resolveAttackAwareness).
 */
export function getAttackAwarenessShare(player: InternalLineupPlayer) {
  const stats = player.raw.stats;
  const awareness = resolveAttackAwareness(stats);
  return clamp((awareness * 0.7 + stats.vision * 0.3) / 100, 0, 1);
}

/** V2: the chance he reads the line right during this read. */
export function getOnsideReadChance(input: { awareness: number; eagerness: number }) {
  const balance = ONSIDE_DISCIPLINE_BALANCE;
  return clamp(
    balance.baseChance +
      balance.awarenessGain * clamp(input.awareness, 0, 1) -
      balance.eagernessCost * clamp(input.eagerness, 0, 1),
    balance.minChance,
    balance.maxChance,
  );
}

/**
 * V1–V3: an attacker's run target from an intent or the run scheduler goes
 * through the same offside check as a tactical one. Reading the line is a
 * chance; a misread run oversteps by a metre or two, it never runs on to a
 * target deep behind the line.
 */
export function applyOnsideDiscipline(input: {
  player: InternalLineupPlayer;
  position: TrajectoryPoint;
  target: TrajectoryPoint;
  aiState: PlayerAIState;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  positionState: PositionState;
  tick: number;
}): { target: TrajectoryPoint; aiState: PlayerAIState } {
  const checked = getOffsideAwareTarget({
    player: input.player,
    playerPosition: input.position,
    desiredTarget: input.target,
    possession: input.possession,
    ball: input.ball,
    defending: input.defending,
    previousPositionState: input.positionState,
    isIntendedReceiver: false,
    tick: input.tick,
  });
  if (distance(checked.target, input.target) < 0.05) {
    return { target: input.target, aiState: input.aiState };
  }
  const balance = ONSIDE_DISCIPLINE_BALANCE;
  const eagerness = clamp(
    clamp((input.player.raw.stats.speed - 70) / 30, 0, 1) * 0.5 +
      getClampedPlayerAiTendency(input.player, "riskTaking", 0.5, 0, 1) * 0.5,
    0,
    1,
  );
  const readChance = getOnsideReadChance({
    awareness: getAttackAwarenessShare(input.player),
    eagerness,
  });
  const read = createDeterministicSkillRandom(
    Math.floor(input.tick / balance.readTicks) * 131 + 17,
    input.player.userPlayerId,
  )();
  if (read < readChance) return checked;

  // V3: misread. Already offside: he stops there instead of running on.
  const direction = attackDirection(input.possession);
  if (checked.aiState === "CHECK_BACK_ONSIDE" || checked.aiState === "DROP_SHORT") {
    return { target: { x: input.target.x, y: input.position.y }, aiState: input.aiState };
  }
  // Not yet: a step or two past the line, not the deep target.
  const limitY =
    checked.target.y + direction * (balance.overstepUnits + balance.eagerOverstepUnits * eagerness);
  const y = (input.target.y - limitY) * direction > 0 ? limitY : input.target.y;
  return { target: { x: input.target.x, y }, aiState: input.aiState };
}

export function buildOffsideDebug(input: {
  player: InternalLineupPlayer;
  playerPosition: TrajectoryPoint;
  possession: Side;
  ball: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  runTimingState: PlayerAIState;
  isIntendedReceiver: boolean;
  runTiming?: AttackingRunDecision | null;
}): OffsideDebug {
  if (input.player.side !== input.possession) {
    return {
      isOffsidePosition: false,
      offsideLineY: 50,
      safeLineY: 50,
      distanceToOffsideLine: 99,
      runTimingState: "STAY_ONSIDE",
      isRequestingThroughBall: false,
      isCheckingBack: false,
      isLegalReceiver: false,
    };
  }

  const offside = evaluateOffside({
    receiver: input.player,
    receiverPosition: input.playerPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });

  return {
    isOffsidePosition: offside.isOffside,
    offsideLineY: Number(offside.lineY.toFixed(2)),
    safeLineY: Number(offside.safeLineY.toFixed(2)),
    distanceToOffsideLine: Number(offside.distanceToLine.toFixed(2)),
    runTimingState: normalizeRunTimingState(input.runTimingState),
    isRequestingThroughBall:
      input.isIntendedReceiver &&
      (input.runTimingState === "ATTACK_SPACE_BEHIND" ||
        input.runTimingState === "DIAGONAL_RUN" ||
        input.runTimingState === "RUN_ON_SHOULDER"),
    isCheckingBack:
      input.runTimingState === "CHECK_BACK_ONSIDE" || input.runTimingState === "DROP_SHORT",
    isLegalReceiver: !offside.isOffside && input.runTiming?.predictedStatus !== "offside",
    status: offside.isOffside ? "offside" : offside.warning ? "near_line" : "onside",
    predictedStatus: input.runTiming?.predictedStatus,
    predictedRunnerPosition: input.runTiming?.predictedRunnerPosition,
    predictedOffsideLineY: input.runTiming?.predictedOffsideLine,
    runTarget: input.runTiming?.target,
    runPath: input.runTiming?.path,
    timingState: input.runTiming?.state,
    runSignals: input.runTiming?.signals,
  };
}

function normalizeRunTimingState(state: PlayerAIState): RunTimingState {
  if (
    state === "STAY_ONSIDE" ||
    state === "CHECK_BACK_ONSIDE" ||
    state === "CURVED_RUN" ||
    state === "DELAY_RUN" ||
    state === "ATTACK_SPACE_BEHIND" ||
    state === "RUN_ON_SHOULDER" ||
    state === "DIAGONAL_RUN" ||
    state === "THIRD_MAN_RUN" ||
    state === "BACK_POST_RUN" ||
    state === "DROP_SHORT"
  ) {
    return state;
  }

  if (state === "OVERLAP" || state === "UNDERLAP") return "DELAY_RUN";
  if (state === "ATTACK_SPACE") return "ATTACK_SPACE_BEHIND";
  if (state === "PASS_SUPPORT" || state === "SUPPORT_ATTACK") return "STAY_ONSIDE";
  return "STAY_ONSIDE";
}
