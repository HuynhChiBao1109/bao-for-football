import {
  getLoftedFlightKind,
  getLoftedFlightSeconds,
  isLoftedFlightStyle,
} from "./match-ball-flight.util";

export type MatchSide = "home" | "away";

export type MatchFlowPhase =
  | "balanced"
  | "counter_attack"
  | "protect_lead"
  | "chase_game"
  | "all_out_attack";

export type MatchFlow = {
  phase: MatchFlowPhase;
  urgency: number;
  riskDelta: number;
  tempoDelta: number;
  directnessDelta: number;
  shootingPriorityDelta: number;
  pressingDelta: number;
  compactnessDelta: number;
  movementTempo: number;
  fatigueLoad: number;
  /** Added to the playersInBox tactic: more runners attack the box when chasing (plan.md Phase 7). */
  boxPresenceDelta: number;
};

export type MatchAttackingTactics = {
  risk: number;
  tempo: number;
  directness: number;
  compactness: number;
  shootingPriority: number;
  dribbleFrequency: number;
  carryDirectness: number;
  riskTolerance: number;
};

export type MatchDefensiveTactics = {
  defensiveLine: number;
  pressingIntensity: number;
  compactness: number;
  markingStyle: "zonal" | "man" | "hybrid";
  riskTolerance: number;
  counterPress: number;
};

export type MatchPassStyle =
  | "short"
  | "long"
  | "through"
  | "one_touch"
  | "one_two"
  | "cross"
  | "switch"
  | "cut_back"
  | "back"
  | "lob";

export type MatchActionKind = "pass" | "shot" | "carry" | "tackle";
export type MatchMovementIntensity = "rest" | "walk" | "jog" | "sprint";
export type MatchPoint = { x: number; y: number };
export type MatchPassPresentation = {
  durationMs: number;
  trajectory: MatchPoint[];
};

// Four minutes of active play plus cinematic and dead-ball pauses yields a
// compact mobile manager-mode presentation for every simulated match type.
// 2026-12-21: four minutes (was five, and six before 2026-12-17).
export const MATCH_ACTIVE_DURATION_MS = 240_000;

/**
 * The stamina drain rates were tuned on a 360-second match. A shorter match
 * has fewer frames, so the drain is scaled up to leave players as tired at
 * 90:00 as before.
 */
const STAMINA_REFERENCE_ACTIVE_MS = 360_000;
const MATCH_LENGTH_FATIGUE_SCALE = STAMINA_REFERENCE_ACTIVE_MS / MATCH_ACTIVE_DURATION_MS;

const EMPTY_FLOW: Omit<MatchFlow, "phase"> = {
  urgency: 0,
  riskDelta: 0,
  tempoDelta: 0,
  directnessDelta: 0,
  shootingPriorityDelta: 0,
  pressingDelta: 0,
  compactnessDelta: 0,
  movementTempo: 1,
  fatigueLoad: 1,
  boxPresenceDelta: 0,
};

/**
 * Produces a score- and clock-aware plan shared by every auto-simulated match.
 * The modifiers stay deliberately small until the closing stages so player
 * quality and the configured team tactics remain the main deciding factors.
 */
type MatchFlowInput = {
  side: MatchSide;
  minute: number;
  homeScore: number;
  awayScore: number;
  possessionTicks?: number;
  ball?: MatchPoint;
  /** How many players fewer this side has than the opponent (red cards, plan.md 1.1). */
  playerDeficit?: number;
};

/**
 * A side playing short-handed sits deeper, presses less and stays compact,
 * on top of whatever the score and the clock ask for (plan.md 1.1).
 */
export function resolveMatchFlow(input: MatchFlowInput): MatchFlow {
  const flow = resolveScoreAndClockFlow(input);
  const deficit = Math.min(2, Math.max(0, Math.round(input.playerDeficit ?? 0)));
  if (!deficit) return flow;
  return {
    ...flow,
    riskDelta: flow.riskDelta - 0.04 * deficit,
    pressingDelta: flow.pressingDelta - 0.12 * deficit,
    compactnessDelta: flow.compactnessDelta + 0.06 * deficit,
    fatigueLoad: flow.fatigueLoad + 0.06 * deficit,
  };
}

function resolveScoreAndClockFlow(input: MatchFlowInput): MatchFlow {
  const minute = clamp(input.minute, 0, 90);
  const ownScore = input.side === "home" ? input.homeScore : input.awayScore;
  const opponentScore = input.side === "home" ? input.awayScore : input.homeScore;
  const scoreDifference = ownScore - opponentScore;
  const lateFactor = smoothStep(55, 90, minute);
  const closingFactor = smoothStep(72, 90, minute);
  const direction = input.side === "home" ? -1 : 1;
  const ballProgress = input.ball ? clamp((50 + direction * (input.ball.y - 50)) / 100, 0, 1) : 0.5;
  const isTransition = Number(input.possessionTicks ?? 99) <= 7;

  if (scoreDifference < 0) {
    const deficit = Math.min(3, Math.abs(scoreDifference));
    // A side behind always pushes a little, more and more from the 40th
    // minute, and goes all out late on (plan.md Phase 7).
    const urgency = clamp(
      0.18 +
        smoothStep(40, 85, minute) * (0.42 + deficit * 0.2) +
        (deficit >= 2 ? smoothStep(30, 65, minute) * 0.2 : 0),
      0,
      1,
    );
    const allOut = (minute >= 75 && urgency >= 0.6) || (deficit >= 2 && minute >= 62);
    return {
      phase: allOut ? "all_out_attack" : "chase_game",
      urgency,
      riskDelta: 0.08 + urgency * 0.2,
      tempoDelta: 0.06 + urgency * 0.18,
      directnessDelta: 0.05 + urgency * 0.17,
      shootingPriorityDelta: 0.04 + urgency * 0.2,
      pressingDelta: 0.08 + urgency * 0.2,
      compactnessDelta: -urgency * 0.09,
      movementTempo: 1.02 + urgency * 0.08,
      fatigueLoad: 1.03 + urgency * 0.18,
      boxPresenceDelta: 0.1 + urgency * 0.35,
    };
  }

  if (scoreDifference > 0 && minute >= 58) {
    const lead = Math.min(3, scoreDifference);
    const control = clamp(lateFactor * (0.5 + lead * 0.17), 0, 1);
    return {
      phase: "protect_lead",
      urgency: -control,
      riskDelta: -0.06 - control * 0.14,
      tempoDelta: -0.03 - control * 0.1,
      directnessDelta: -control * 0.05,
      shootingPriorityDelta: -control * 0.08,
      pressingDelta: -0.02 - control * 0.1,
      compactnessDelta: 0.05 + control * 0.12,
      movementTempo: 1 - control * 0.05,
      fatigueLoad: 1 - control * 0.12,
      boxPresenceDelta: -0.08 - control * 0.2,
    };
  }

  if (isTransition && ballProgress >= 0.42) {
    const transitionStrength = clamp(0.35 + ballProgress * 0.45, 0, 0.8);
    return {
      phase: "counter_attack",
      urgency: transitionStrength * 0.45,
      riskDelta: transitionStrength * 0.07,
      tempoDelta: transitionStrength * 0.14,
      directnessDelta: transitionStrength * 0.17,
      shootingPriorityDelta: transitionStrength * 0.06,
      pressingDelta: transitionStrength * 0.04,
      compactnessDelta: -transitionStrength * 0.04,
      movementTempo: 1 + transitionStrength * 0.08,
      fatigueLoad: 1 + transitionStrength * 0.09,
      boxPresenceDelta: transitionStrength * 0.1,
    };
  }

  if (scoreDifference === 0 && minute >= 80) {
    const winnerPush = closingFactor * 0.32;
    return {
      phase: "chase_game",
      urgency: winnerPush,
      riskDelta: winnerPush * 0.3,
      tempoDelta: winnerPush * 0.34,
      directnessDelta: winnerPush * 0.25,
      shootingPriorityDelta: winnerPush * 0.32,
      pressingDelta: winnerPush * 0.25,
      compactnessDelta: -winnerPush * 0.08,
      movementTempo: 1 + winnerPush * 0.08,
      fatigueLoad: 1 + winnerPush * 0.1,
      boxPresenceDelta: winnerPush * 0.4,
    };
  }

  return { phase: "balanced", ...EMPTY_FLOW };
}

export function applyMatchAttackingFlow<T extends MatchAttackingTactics>(
  tactics: T,
  flow: MatchFlow,
): T {
  // Spread first so fields the flow does not adjust (width, playersInBox, set
  // pieces…) reach the AI instead of being dropped (plan.md 1.8, L24.1-7).
  const playersInBox = (tactics as { playersInBox?: number }).playersInBox;
  return {
    ...tactics,
    ...(playersInBox != null || flow.boxPresenceDelta
      ? { playersInBox: clamp01((playersInBox ?? 0.5) + (flow.boxPresenceDelta ?? 0)) }
      : {}),
    risk: clamp01(tactics.risk + flow.riskDelta),
    tempo: clamp01(tactics.tempo + flow.tempoDelta),
    directness: clamp01(tactics.directness + flow.directnessDelta),
    compactness: clamp01(tactics.compactness + flow.compactnessDelta),
    shootingPriority: clamp01(tactics.shootingPriority + flow.shootingPriorityDelta),
    dribbleFrequency: clamp01(
      tactics.dribbleFrequency + flow.tempoDelta * 0.16 + flow.directnessDelta * 0.12,
    ),
    carryDirectness: clamp01(tactics.carryDirectness + flow.directnessDelta * 0.72),
    riskTolerance: clamp01(tactics.riskTolerance + flow.riskDelta * 0.9),
  };
}

export function applyMatchDefensiveFlow(
  tactics: MatchDefensiveTactics,
  flow: MatchFlow,
): MatchDefensiveTactics {
  return {
    ...tactics,
    defensiveLine: clamp01(tactics.defensiveLine + flow.pressingDelta * 0.42),
    pressingIntensity: clamp01(tactics.pressingIntensity + flow.pressingDelta),
    compactness: clamp01(tactics.compactness + flow.compactnessDelta),
    riskTolerance: clamp01(tactics.riskTolerance + flow.riskDelta * 0.72),
    counterPress: clamp01(tactics.counterPress + flow.pressingDelta * 0.82),
  };
}

export function getMatchActionDurationMs(input: {
  kind: MatchActionKind;
  distance: number;
  style?: MatchPassStyle | string | null;
  hasSkill?: boolean;
  outcome?: "goal" | "save" | "catch" | "miss" | null;
  /** logic.md 25.23 BF10: metres of a lofted pass (estimated from `distance` when missing). */
  meters?: number;
  /** BF10: a keeper's goal kick or long kick hangs longer. */
  isKeeper?: boolean;
  /** BF11: the passer's kick shifts the time in the air (1 = average). */
  flightScale?: number;
}): number {
  const distance = clamp(input.distance, 0, 100);

  if (input.kind === "pass" && isLoftedFlightStyle(input.style)) {
    // BF10–BF11: a lofted ball's time in the air, not a ground pass's pace.
    const meters = input.meters ?? distance * 0.9;
    const seconds =
      getLoftedFlightSeconds(meters, getLoftedFlightKind(String(input.style), Boolean(input.isKeeper))) *
      (input.flightScale ?? 1);
    return Math.round(clamp(seconds, 0.8, 3.8) * 1000);
  }

  if (input.kind === "pass") {
    const styleMultiplier: Record<MatchPassStyle, number> = {
      short: 0.95,
      long: 1.14,
      through: 0.96,
      one_touch: 0.78,
      one_two: 0.82,
      cross: 1.12,
      switch: 1.2,
      cut_back: 0.86,
      back: 0.92,
      lob: 1.16,
    };
    const multiplier = styleMultiplier[input.style as MatchPassStyle] ?? 0.98;
    const skillMultiplier = input.hasSkill ? 0.9 : 1;
    return Math.round(clamp((440 + distance * 14) * multiplier * skillMultiplier, 420, 1_350));
  }

  if (input.kind === "shot") {
    const outcomeDelay = input.outcome === "save" ? 130 : input.outcome === "catch" ? 170 : 0;
    const skillMultiplier = input.hasSkill ? 0.92 : 1;
    return Math.round(clamp((500 + distance * 7 + outcomeDelay) * skillMultiplier, 480, 1_050));
  }

  if (input.kind === "carry") {
    const skillMultiplier = input.hasSkill ? 0.88 : 1;
    return Math.round(clamp((500 + distance * 28) * skillMultiplier, 520, 1_100));
  }

  const skillMultiplier = input.hasSkill ? 0.92 : 1;
  return Math.round(clamp((560 + distance * 13) * skillMultiplier, 560, 850));
}

/** Builds a deterministic top-down curve. Lofted passes bend more while quick
 * combinations stay nearly straight and reach the receiver sooner. */
export function buildMatchPassTrajectory(input: {
  from: MatchPoint;
  to: MatchPoint;
  style: MatchPassStyle | string;
  frames: number;
  curveSign?: number;
}): MatchPoint[] {
  const frames = Math.max(2, Math.floor(input.frames));
  const dx = input.to.x - input.from.x;
  const dy = input.to.y - input.from.y;
  const length = Math.max(0.001, Math.hypot(dx, dy));
  const perpendicular = { x: -dy / length, y: dx / length };
  const lofted = ["long", "lob", "cross", "switch"].includes(input.style);
  const quick = ["one_touch", "one_two", "cut_back"].includes(input.style);
  const bend = lofted ? clamp(length * 0.055, 0.8, 3.8) : quick ? 0.12 : 0.34;
  const sign = Math.sign(input.curveSign ?? 1) || 1;

  return Array.from({ length: frames }, (_, index) => {
    const progress = (index + 1) / frames;
    const travel = quick
      ? 1 - Math.pow(1 - progress, 1.45)
      : lofted
        ? progress * progress * (3 - 2 * progress)
        : 1 - Math.pow(1 - progress, 1.22);
    const curve = Math.sin(Math.PI * progress) * bend * sign;
    return {
      x: clamp(input.from.x + dx * travel + perpendicular.x * curve, 0, 100),
      y: clamp(input.from.y + dy * travel + perpendicular.y * curve, 0, 100),
    };
  });
}

export function getMatchPassPresentation(input: {
  from: MatchPoint;
  intendedTarget: MatchPoint;
  style: MatchPassStyle | string;
  frames: number;
  curveSign?: number;
  hasSkill?: boolean;
  /** logic.md 25.23 BF10: a keeper's kick hangs longer. */
  isKeeper?: boolean;
  /** BF11: the passer's kick (getKickFlightScale); 1 = average. */
  flightScale?: number;
}): MatchPassPresentation {
  const intendedDistance = Math.hypot(
    input.intendedTarget.x - input.from.x,
    input.intendedTarget.y - input.from.y,
  );
  return {
    durationMs: getMatchActionDurationMs({
      kind: "pass",
      distance: intendedDistance,
      style: input.style,
      hasSkill: input.hasSkill,
      meters: Math.hypot(
        (input.intendedTarget.x - input.from.x) * 0.68,
        (input.intendedTarget.y - input.from.y) * 1.05,
      ),
      isKeeper: input.isKeeper,
      flightScale: input.flightScale,
    }),
    trajectory: buildMatchPassTrajectory({
      from: input.from,
      to: input.intendedTarget,
      style: input.style,
      frames: input.frames,
      curveSign: input.curveSign,
    }),
  };
}

/** Retargets only the outcome end of an already chosen pass. The original
 * release timing and curve are retained for interceptions and offside calls. */
export function retargetMatchTrajectory(
  trajectory: MatchPoint[],
  outcomeTarget: MatchPoint,
): MatchPoint[] {
  if (!trajectory.length) return [{ ...outcomeTarget }];
  const sourceEnd = trajectory[trajectory.length - 1];
  const correction = {
    x: outcomeTarget.x - sourceEnd.x,
    y: outcomeTarget.y - sourceEnd.y,
  };
  const divisor = Math.max(1, trajectory.length - 1);
  return trajectory.map((point, index) => {
    const progress = index / divisor;
    const correctionShare = progress * progress;
    return {
      x: clamp(point.x + correction.x * correctionShare, 0, 100),
      y: clamp(point.y + correction.y * correctionShare, 0, 100),
    };
  });
}

export function getDifficultPassDistancePenalty(style: string, distance: number): number {
  if (style === "cross") {
    return clamp01((distance - 20) / 45) * 0.1;
  }
  if (style === "long" || style === "switch" || style === "lob") {
    return clamp01((distance - 32) / 55) * 0.055;
  }
  return 0;
}

export function getMatchClockAdvanceSeconds(durationMs: number, clockFrozen: boolean): number {
  if (clockFrozen) return 0;
  // logic.md 25.23 BF10: a long ball hangs up to ~3.8 s; the clock follows it.
  return clamp(Number(durationMs) / 1000, 0.12, 4);
}

/** A snapshot contains the destination state for the action it presents, so
 * movement integrates using that snapshot's duration, bounded for stability. */
export function getMatchMovementDeltaSeconds(input: {
  durationMs: number;
  isOpenPlay: boolean;
  baseTickSeconds: number;
  /** logic.md 25.23 BF12: everybody keeps running while a long ball is in the air. */
  isBallFlight?: boolean;
  /** BF15: a lofted ball's frame is all flight: players run for the whole of it. */
  isLoftedFlight?: boolean;
}): number {
  if (!input.isOpenPlay) return input.baseTickSeconds;
  if (input.isLoftedFlight) return clamp(Number(input.durationMs) / 1000, 0.24, 3.8);
  return clamp((Number(input.durationMs) / 1000) * 0.72, 0.24, input.isBallFlight ? 3 : 0.9);
}

export function getMatchMovementIntensity(
  intent: string,
  movedDistance: number,
): MatchMovementIntensity {
  if (movedDistance <= 0.04) return "rest";
  if (["anchor", "hold_depth", "hold_line", "hold_width"].includes(intent)) return "walk";
  if (
    [
      "run",
      "press",
      "chase",
      "attack_space",
      "overlap",
      "underlap",
      "cut_inside",
      "track",
      "recover",
    ].includes(intent)
  ) {
    return "sprint";
  }
  return "jog";
}

export function updateMatchStamina(input: {
  current: number;
  natural: number;
  intensity: MatchMovementIntensity;
  elapsedSeconds: number;
  fatigueLoad?: number;
  halfTimeRecovery?: boolean;
}): number {
  const natural = clamp(input.natural, 1, 100);
  let current = clamp(input.current, Math.max(28, natural * 0.42), natural);

  if (input.halfTimeRecovery) {
    current = Math.min(natural, current + clamp(natural * 0.055, 2.8, 5.5));
  }

  const drainPerSecond: Record<MatchMovementIntensity, number> = {
    rest: -0.012,
    walk: 0.006,
    jog: 0.045,
    sprint: 0.105,
  };
  const enduranceFactor = clamp(1.12 - ((natural - 45) / 55) * 0.28, 0.82, 1.16);
  const load = clamp(input.fatigueLoad ?? 1, 0.72, 1.35);
  const drain =
    drainPerSecond[input.intensity] *
    clamp(input.elapsedSeconds, 0, 3) *
    enduranceFactor *
    load *
    MATCH_LENGTH_FATIGUE_SCALE;
  const next = clamp(current - drain, Math.max(28, natural * 0.42), natural);
  return Number(next.toFixed(3));
}

export function getShotMovementAccuracyPenalty(input: {
  velocity: MatchPoint;
  balance: number;
  shotType: string;
}): number {
  const runningSpeed = Math.hypot(input.velocity.x, input.velocity.y);
  const speedRatio = clamp((runningSpeed - 1.8) / 9.2, 0, 1);
  const balanceRatio = clamp((input.balance - 45) / 55, 0, 1);
  const basePenalty = speedRatio * (0.12 - balanceRatio * 0.052);
  const typeMultiplier =
    input.shotType === "FIRST_TIME_SHOT" || input.shotType === "DESPERATE_SHOT"
      ? 0.42
      : input.shotType === "HEADER_SHOT"
        ? 0.3
        : input.shotType === "PLACED_SHOT"
          ? 1.08
          : input.shotType === "POWER_SHOT" || input.shotType === "KAISER_SHOT"
            ? 0.9
            : 1;

  return Number(clamp(basePenalty * typeMultiplier, 0, 0.12).toFixed(4));
}

function smoothStep(edge0: number, edge1: number, value: number) {
  const progress = clamp((value - edge0) / Math.max(0.001, edge1 - edge0), 0, 1);
  return progress * progress * (3 - 2 * progress);
}

function clamp01(value: number) {
  return clamp(value, 0, 1);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}
