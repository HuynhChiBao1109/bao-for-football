/**
 * Tackles, dribbles and take-ons.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import {
  applyAggressionRisk,
  getPlayerAggression,
  getPlayerEngagementShare,
} from "./match-engagement.util";
import { toMatchRole } from "./match-roles.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { resolveDefenseAwareness } from "src/modules/player/player-stats.util";
import { EMatchEvent } from "./enums";
import {
  buildLightningDribbleTrajectory,
  buildMagicDribbleTrajectory,
  buildSkillDribbleTrajectory,
  getBeatenDefenderLungeMeters,
  getBeatenDefenderTurnSlowChance,
  getSkillDribbleCleanness,
  getSkillDribbleEase,
  getSkillLabel,
  resolveSkillActivation,
  resolveSkillDribbleMove,
  TrajectoryPoint,
} from "./match-skills.util";
import {
  advanceTackleState,
  createApproachTackleState,
  createCommittedTackleState,
  evaluateTackleDecision,
  resolveTackleOutcome,
  TACKLE_BALANCE,
  TackleCard,
  TackleEvaluation,
  TackleOutcome,
  TackleResolution,
  TackleStyle,
} from "./match-tackle.util";
import { isInTankChargeReach } from "./match-tank-charge.util";
import { MIDFIELD_ROLE_DEFENDING } from "./match-defensive-ai.util";
import type {
  Side,
  SetPiecePlayerTarget,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS, FRAMES_PER_ACTION } from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  distance,
  distanceToSegment,
  moveToward,
  pitchDistanceMeters,
  isFinalThird,
  normalizeRole,
  attackDirection,
  clamp,
} from "./match-geometry.util";
import {
  getClampedPlayerAiTendency,
  createSkillContext,
  addSkillCharge,
  consumeSkillCharge,
  getChargedSkill,
} from "./match-player.util";
import { pathBetween } from "./match-ball.util";
import { getCoveringPositions, getGoalChanceClarity } from "./match-dogso.util";
import { applyInstructionTackleRisk } from "./match-player-instruction.util";

export function resolveDebugDefensiveAction(input: {
  defender: InternalLineupPlayer;
  actor: InternalLineupPlayer;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  previousPositionState: PositionState;
  nextTick: number;
  /** Duel forced by a take-on or a carry into the defender (plan.md 1.6). */
  forceChallenge?: boolean;
  /**
   * logic.md 25.22 TF2: the challenge comes only from being close (presser on
   * the carrier or the passer); the defender may contain instead of going in.
   */
  optionalChallenge?: boolean;
  /** TF1: the defending team, to count who is still between ball and goal. */
  defending?: InternalLineupPlayer[];
  /** logic.md 30 BL1: he steps into the carry path (see TackleEvaluationInput.stepIn). */
  stepIn?: { reachMeters: number; lateness: number };
  /** logic.md 30 BL2: the challenge is on a passer releasing the ball. */
  onRelease?: boolean;
}): {
  event: EMatchEvent;
  label: string;
  target: TrajectoryPoint;
  outcome: TackleOutcome;
  style: TackleStyle;
  card: TackleCard;
  isFoul: boolean;
  /** logic.md 25.52 LT6: what he had before this challenge. */
  previousCard: TackleCard;
  /** logic.md 25.52 LT1: how he was fouled. */
  tactical: boolean;
  afterBeaten: boolean;
  skill?: EPlayerSkill | null;
  skillLabel?: string | null;
  distanceToCarrierMeters: number;
  ballDistanceAtChallenge: number;
  approachDot: number;
  closingSpeedMetersPerSecond: number;
  successChance: number;
  foulChance: number;
  /** logic.md 16.3 DG1: how clear a goal chance the challenge was on (0–1). */
  chanceClarity: number;
} | null {
  const defenderPosition =
    input.previousPositionState.players.get(input.defender.userPlayerId) ?? input.defender.anchors;
  const actorPosition =
    input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
  const defenderVelocity = input.previousPositionState.players.get(input.defender.userPlayerId) ?? {
    vx: input.defender.vx ?? 0,
    vy: input.defender.vy ?? 0,
  };
  const actorVelocity = input.previousPositionState.players.get(input.actor.userPlayerId) ?? {
    vx: input.actor.vx ?? 0,
    vy: input.actor.vy ?? 0,
  };
  // logic.md 8.5 TT3: from too far away the man on the ball would run into him: no skill.
  const skill = isInTankChargeReach(defenderPosition, actorPosition)
    ? getChargedSkill(input.defender, "tackle")
    : null;
  const random = createDeterministicSkillRandom(
    input.nextTick * 17 + input.actor.userPlayerId,
    input.defender.userPlayerId * 13 + input.actor.userPlayerId,
  );
  // logic.md 7.8 IT: `hard` / `careful` change the risk of the tackle only (unchanged without).
  const riskTaking = applyInstructionTackleRisk(
    input.defender.instructions,
    // logic.md 25.66 DE5.
    applyAggressionRisk(
      getClampedPlayerAiTendency(input.defender, "riskTaking", 0.5, 0, 1),
      getPlayerAggression(input.defender),
    ),
  );
  const evaluation = evaluateTackleDecision({
    tick: input.nextTick,
    defenderId: input.defender.userPlayerId,
    carrierId: input.actor.userPlayerId,
    defenderSide: input.defender.side,
    defenderPosition,
    defenderVelocity: { x: Number(defenderVelocity.vx ?? 0), y: Number(defenderVelocity.vy ?? 0) },
    carrierPosition: actorPosition,
    carrierVelocity: { x: Number(actorVelocity.vx ?? 0), y: Number(actorVelocity.vy ?? 0) },
    ballPosition: input.ball,
    ballTarget: input.ballTarget,
    defenderStats: {
      tackle: input.defender.raw.stats.tackle,
      balance: input.defender.raw.stats.balance,
      speed: input.defender.raw.stats.speed,
      acceleration: input.defender.raw.stats.acceleration,
      stamina: input.defender.raw.stats.stamina,
      defenseAwareness: getTackleDefenseAwareness(input.defender),
      engagement: getPlayerEngagementShare(input.defender),
    },
    carrierStats: {
      dribbling: input.actor.raw.stats.dribbling,
      balance: input.actor.raw.stats.balance,
      speed: input.actor.raw.stats.speed,
      acceleration: input.actor.raw.stats.acceleration,
    },
    riskTaking,
    hasTankTackle: skill === EPlayerSkill.TANK_TACKLE,
    state: input.defender.tackleState,
    decisionRoll: random(),
    styleRoll: random(),
    angleRoll: random(),
    forceChallenge: input.forceChallenge,
    optionalChallenge: input.optionalChallenge,
    counterThreat: getCounterThreat({
      defender: input.defender,
      defending: input.defending,
      ball: input.ball,
      positionState: input.previousPositionState,
    }),
    // logic.md 16.3 DG1: the goal chance a foul here would stop.
    chanceClarity: !input.defending?.length ? 0 : getGoalChanceClarity({
      attackingSide: input.actor.side,
      spot: input.ball,
      heading: input.ballTarget,
      control: input.onRelease ? "release" : "carry",
      coveringDefenders: getCoveringPositions(
        input.defending,
        input.defender.userPlayerId,
        (player) => getPlayerPosition(input.previousPositionState, player),
      ),
    }),
    roleCommitShare: getTackleCommitShare(input.defender.role),
    stepIn: input.stepIn,
    onRelease: input.onRelease,
  });

  if (evaluation.action === "approach") {
    input.defender.tackleState = createApproachTackleState(
      input.defender.tackleState,
      evaluation,
      input.actor.userPlayerId,
      input.nextTick,
    );
    return null;
  }
  if (evaluation.action !== "commit" || !evaluation.style) return null;

  const committedEvaluation = evaluation as TackleEvaluation & {
    action: "commit";
    style: TackleStyle;
  };
  const resolution = resolveTackleOutcome({
    evaluation: committedEvaluation,
    tick: input.nextTick,
    ballPosition: input.ball,
    ballTarget: input.ballTarget,
    defenderPosition,
    carrierPosition: actorPosition,
    defenderTackle: input.defender.raw.stats.tackle,
    riskTaking,
    hasTankTackle: skill === EPlayerSkill.TANK_TACKLE,
    currentCard: input.defender.card ?? null,
    foulRoll: random(),
    successRoll: random(),
    controlRoll: random(),
    cardRoll: random(),
    deflectionSideRoll: random(),
  });

  input.defender.tackleState = createCommittedTackleState(
    input.defender.tackleState,
    resolution,
    input.actor.userPlayerId,
    input.nextTick,
  );
  const previousCard = input.defender.card ?? null;
  if (resolution.card) input.defender.card = resolution.card;
  addSkillCharge(input.defender, EPlayerSkill.TANK_TACKLE, 25);
  consumeSkillCharge(input.defender, skill);

  return { ...toResolvedTackleAction(resolution, evaluation, skill), previousCard };
}

/**
 * logic.md 25.22 TF9: the defender's reading of the play (0–100): the stored
 * defenseAwareness, else the one fallback of logic.md 5.0 / 25.27.
 */
function getTackleDefenseAwareness(player: InternalLineupPlayer): number {
  return resolveDefenseAwareness(player.raw.stats);
}

/**
 * logic.md 25.22 TF1: how open the way to goal is behind this challenge: the
 * outfield defenders (not the keeper, not the tackler) still between the ball
 * and their own goal.
 */
function getCounterThreat(input: {
  defender: InternalLineupPlayer;
  defending?: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  positionState: PositionState;
}): number {
  if (!input.defending?.length) return 0;
  const ownGoalY = input.defender.side === "home" ? 96 : 4;
  const ballDepth = Math.abs(input.ball.y - ownGoalY);
  const goalSide = input.defending.filter((player) => {
    if (player.userPlayerId === input.defender.userPlayerId || toMatchRole(player.role) === "GK") {
      return false;
    }
    const position = getPlayerPosition(input.positionState, player);
    return Math.abs(position.y - ownGoalY) < ballDepth - 0.5;
  }).length;
  const table = TACKLE_BALANCE.counterThreatByGoalSide;
  return table[Math.min(goalSide, table.length - 1)] ?? 0;
}

/** logic.md 25.35 DR5: the furthest a beaten take-on carries the dribbler in its frame (units). */
const TAKE_ON_PAST_RUN_UNITS = 6;

export function getTacklePlayerTargets(input: {
  defender: InternalLineupPlayer;
  actor: InternalLineupPlayer;
  ball: TrajectoryPoint;
  positionState: PositionState;
  resolution: {
    outcome: TackleOutcome;
    style: TackleStyle;
    target: TrajectoryPoint;
  };
  /** logic.md 25.35 DR5: where a beaten take-on carries him (behind the defender). */
  takeOnTarget?: TrajectoryPoint;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const defenderPosition = getPlayerPosition(input.positionState, input.defender);
  const actorPosition = getPlayerPosition(input.positionState, input.actor);
  const contactPoint = input.resolution.outcome === "beaten" ? actorPosition : input.ball;
  const defenderTravel = input.resolution.style === "sliding" ? 5.4 : 2.8;
  const separationX = actorPosition.x - defenderPosition.x;
  const separationY = actorPosition.y - defenderPosition.y;
  const separationLength = Math.hypot(separationX, separationY);
  const fallbackDirection = attackDirection(input.actor.side);
  const staggerDistance =
    input.resolution.outcome === "won"
      ? 2.6
      : input.resolution.outcome === "loose_ball"
        ? 2.2
        : input.resolution.outcome === "foul"
          ? 1.4
          : 0;
  const actorRecoveryTarget = {
    x: clamp(
      actorPosition.x +
        (separationLength > 0.01 ? separationX / separationLength : 0) * staggerDistance,
      0,
      100,
    ),
    y: clamp(
      actorPosition.y +
        (separationLength > 0.01 ? separationY / separationLength : fallbackDirection) *
          staggerDistance,
      0,
      100,
    ),
  };

  targets.set(input.defender.userPlayerId, {
    // Do not separate the bodies at contact: a defender may overlap or travel
    // through the carrier during a physical challenge.
    target: moveToward(defenderPosition, contactPoint, defenderTravel),
    intent: "press",
    aiState: "TACKLE_COMMIT",
  });
  targets.set(input.actor.userPlayerId, {
    target:
      input.resolution.outcome === "beaten"
        ? input.takeOnTarget
          ? moveToward(actorPosition, input.takeOnTarget, TAKE_ON_PAST_RUN_UNITS)
          : moveToward(actorPosition, input.resolution.target, 4.2)
        : actorRecoveryTarget,
    intent: input.resolution.outcome === "beaten" ? "run" : "recover",
    aiState: input.resolution.outcome === "beaten" ? "DRIBBLE" : "TACKLE_RECOVERY",
  });

  return targets;
}

function toResolvedTackleAction(
  resolution: TackleResolution,
  evaluation: TackleEvaluation,
  skill: EPlayerSkill | null,
) {
  const styleLabel = resolution.style === "sliding" ? "xoac bong" : "tac bong";
  const outcomeLabel: Record<TackleOutcome, string> = {
    won: `${styleLabel} va doat bong`,
    loose_ball: `${styleLabel} lam bong bat ra`,
    foul: `${resolution.tactical ? "keo nguoi pham loi chien thuat" : `${styleLabel} pham loi`}${
      resolution.card ? `, nhan the ${resolution.card}` : ""
    }`,
    beaten: `${styleLabel} hut va bi vuot qua`,
  };

  return {
    event:
      resolution.outcome === "foul"
        ? EMatchEvent.FOUL
        : resolution.style === "sliding"
          ? EMatchEvent.SLIDE_TACKLE
          : EMatchEvent.TACKLE,
    label:
      skill === EPlayerSkill.TANK_TACKLE && resolution.outcome !== "foul"
        ? `dung ${getSkillLabel(skill)} ${outcomeLabel[resolution.outcome]}`
        : outcomeLabel[resolution.outcome],
    target: resolution.target,
    outcome: resolution.outcome,
    style: resolution.style,
    card: resolution.card,
    isFoul: resolution.outcome === "foul",
    tactical: Boolean(resolution.tactical),
    afterBeaten: Boolean(resolution.afterBeaten),
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
    distanceToCarrierMeters: evaluation.distanceToCarrierMeters,
    ballDistanceAtChallenge: evaluation.distanceToBallMeters,
    approachDot: evaluation.approachDot,
    closingSpeedMetersPerSecond: evaluation.closingSpeedMetersPerSecond,
    successChance: resolution.successChance,
    foulChance: resolution.foulChance,
    chanceClarity: Number((evaluation.chanceClarity ?? 0).toFixed(3)),
  };
}

export const TAKE_ON_BALANCE = Object.freeze({
  /** A facing defender this close to the ball (pitch units, ≈ 4–6 m) must contest it. */
  duelDistanceUnits: 6,
  /** A pressing defender this close to the ball (≈ 2–3 m) must challenge, from any angle. */
  presserDuelDistanceUnits: 3.2,
  /** A presser this close to a passer may challenge before the release… */
  releaseChallengeDistanceUnits: 3,
  /** …with this probability (the release is usually quicker). */
  releaseChallengeChance: 0.65,
});

export function evaluateForwardCarrySpace(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  return evaluateForwardCarryLane(input).score;
}

function evaluateForwardCarryLane(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.actor.role);
  const roleBonus = role === "W" || role === "ST" ? 0.12 : role === "CM" ? 0.08 : 0;
  const finalThird = isFinalThird(input.possession, input.ball.y);
  const probeDepth = finalThird ? 9 : 13;
  const centerPull = clamp((50 - input.ball.x) * (finalThird ? 0.2 : 0.12), -4.5, 4.5);
  const defenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => ({
      player,
      position: getPlayerPosition(input.previousPositionState, player),
    }));
  const lateralOffsets = [-8, -4, 0, 4, 8];
  const candidates = lateralOffsets.map((offset) => {
    const target = {
      x: clamp(input.ball.x + centerPull + offset, 7, 93),
      y: clamp(input.ball.y + direction * probeDepth, 6, 94),
    };
    const laneClearance =
      defenders
        .map(({ position }) => distanceToSegment(position, input.ball, target))
        .sort((left, right) => left - right)[0] ?? 24;
    const targetClearance =
      defenders
        .map(({ position }) => distance(position, target))
        .sort((left, right) => left - right)[0] ?? 28;
    const nearestAhead =
      defenders
        .map(({ position }) => {
          const forwardGap = (position.y - input.ball.y) * direction;
          const lateralGap = Math.abs(position.x - target.x);
          return forwardGap >= -1.5 && lateralGap <= 11 ? Math.max(0, forwardGap) : 28;
        })
        .sort((left, right) => left - right)[0] ?? 28;
    const routeCentrality = clamp(1 - Math.abs(target.x - 50) / 48, 0, 1);
    const score = clamp(
      clamp((laneClearance - 2) / 10, 0, 1) * 0.46 +
        clamp((nearestAhead - 3) / 16, 0, 1) * 0.3 +
        clamp((targetClearance - 3) / 14, 0, 1) * 0.14 +
        routeCentrality * (finalThird ? 0.08 : 0.03) +
        roleBonus,
      0,
      1,
    );

    return { target, score };
  });

  return (
    candidates.sort(
      (left, right) =>
        right.score - left.score ||
        Math.abs(left.target.x - input.ball.x) - Math.abs(right.target.x - input.ball.x),
    )[0] ?? {
      target: {
        x: input.ball.x,
        y: clamp(input.ball.y + direction * probeDepth, 6, 94),
      },
      score: 0,
    }
  );
}

export function evaluateDribbleDuelContext(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  pressDefender?: InternalLineupPlayer | null;
}) {
  const direction = attackDirection(input.possession);
  const pressDefenderId = input.pressDefender?.userPlayerId ?? null;
  const candidates = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      const distanceToBall = Math.min(
        distance(position, input.ball),
        distance(position, input.actor.anchors),
      );
      const distanceToLane = distanceToSegment(position, input.ball, input.target);
      const forwardGap = (position.y - input.ball.y) * direction;
      const lateralGap = Math.abs(position.x - input.ball.x);
      const isFacing = forwardGap >= -1.8 && forwardGap <= 16 && lateralGap <= 13;
      const isOnLane = distanceToLane <= 6.2 && distanceToBall <= 18;
      const isPressing = defender.userPlayerId === pressDefenderId && distanceToBall <= 11.5;

      return {
        player: defender,
        position,
        distanceToBall,
        distanceToLane,
        isFacing,
        isOnLane,
        isPressing,
        score: distanceToBall - (isPressing ? 5 : 0) - (isOnLane ? 3.5 : 0) - (isFacing ? 2.5 : 0),
      };
    })
    .sort((left, right) => left.score - right.score);
  const nearest = candidates[0] ?? null;
  const nearbyCount = candidates.filter((item) => item.distanceToBall <= 8.5).length;
  const laneCount = candidates.filter((item) => item.isOnLane).length;
  const facingCount = candidates.filter(
    (item) => item.isFacing && item.distanceToBall <= 14,
  ).length;
  const pressCandidate = candidates.find((item) => item.isPressing) ?? null;
  const duel = pressCandidate ?? nearest;
  const canUseSkill = Boolean(
    duel &&
    (duel.distanceToBall <= 8.5 ||
      duel.isOnLane ||
      duel.isFacing ||
      duel.isPressing ||
      laneCount > 0 ||
      facingCount > 0),
  );

  return {
    defender: duel?.player ?? null,
    nearestDistance: nearest?.distanceToBall ?? 30,
    nearbyCount,
    laneCount,
    facingCount,
    isPressed: Boolean(pressCandidate),
    isOneOnOne: canUseSkill && nearbyCount <= 1 && laneCount <= 1,
    isOneOnMany: canUseSkill && (nearbyCount >= 2 || laneCount >= 2 || facingCount >= 2),
    canUseSkill,
  };
}

export function resolveDribbleSkill(player: InternalLineupPlayer, context: { canUseSkill: boolean }) {
  return context.canUseSkill ? getChargedSkill(player, "dribble") : null;
}

/** logic.md 8.3 DS8: the duel geometry that makes a skill move easy or hard. */
export function getSkillDribbleDuelContext(input: {
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer;
  ball: TrajectoryPoint;
  positionState: PositionState;
}) {
  const defenderState = input.positionState.players.get(input.defender.userPlayerId);
  const defenderPosition = getPlayerPosition(input.positionState, input.defender);
  const carrierPosition = getPlayerPosition(input.positionState, input.actor);
  const toCarrier = {
    x: ((carrierPosition.x - defenderPosition.x) * PITCH_WIDTH_METERS) / 100,
    y: ((carrierPosition.y - defenderPosition.y) * PITCH_LENGTH_METERS) / 100,
  };
  const toCarrierLength = Math.hypot(toCarrier.x, toCarrier.y);
  const velocity = {
    x: (Number(defenderState?.vx ?? 0) * PITCH_WIDTH_METERS) / 100,
    y: (Number(defenderState?.vy ?? 0) * PITCH_LENGTH_METERS) / 100,
  };
  const speed = Math.hypot(velocity.x, velocity.y);
  // −1 running away from the carrier at full pace, 1 running at him.
  const momentumToward =
    toCarrierLength > 0.1 && speed > 0.1
      ? ((velocity.x * toCarrier.x + velocity.y * toCarrier.y) / (speed * toCarrierLength)) *
        clamp(speed / 6, 0, 1)
      : 0;
  return {
    ease: getSkillDribbleEase({
      defenderDistanceMeters: pitchDistanceMeters(defenderPosition, input.ball),
      defenderMomentumToward: momentumToward,
      defenderRecovering: input.defender.tackleState?.phase === "recovery",
    }),
  };
}

/**
 * logic.md 8.3 DS2–DS5, DS7: a successful dribble skill takes the carrier past
 * the defender; how far and how cleanly comes from their stats and a roll. The
 * carrier ends the frame exactly there with the ball; the defender lunges and
 * may need the next frame to turn.
 */
export function buildSkillDribbleFrame(input: {
  skill: EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE;
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer | null;
  possession: Side;
  ball: TrajectoryPoint;
  aim: TrajectoryPoint;
  positionState: PositionState;
  ease: number;
  actionTick: number;
}) {
  const random = createDeterministicSkillRandom(input.actionTick + 41, input.actor.userPlayerId * 7 + 3);
  const defenderPosition = input.defender
    ? getPlayerPosition(input.positionState, input.defender)
    : null;
  const cleanness = getSkillDribbleCleanness({
    skill: input.skill,
    carrier: input.actor.raw.stats,
    defender: input.defender?.raw.stats ?? null,
    ease: input.ease,
    roll: random(),
  });
  const from = { x: input.ball.x, y: input.ball.y };
  const move = resolveSkillDribbleMove({
    skill: input.skill,
    side: input.possession,
    carrier: from,
    defender: defenderPosition,
    aim: input.aim,
    cleanness,
  });
  const targets = new Map<number, SetPiecePlayerTarget>([
    [
      input.actor.userPlayerId,
      { target: move.end, intent: "run", aiState: "DRIBBLE", exact: true },
    ],
  ]);
  if (input.defender && defenderPosition && move.around) {
    // DS5: a lunge at where the ball was, then (maybe) a frame to turn round.
    const lungeUnits =
      (getBeatenDefenderLungeMeters(input.defender.raw.stats) * 100) / PITCH_LENGTH_METERS;
    targets.set(input.defender.userPlayerId, {
      target: moveToward(defenderPosition, from, lungeUnits),
      intent: "recover",
      aiState: "TACKLE_RECOVERY",
    });
    const turnsSlowly =
      random() <
      getBeatenDefenderTurnSlowChance({
        carrier: input.actor.raw.stats,
        defender: input.defender.raw.stats,
        ease: input.ease,
      });
    const recoveryFrames = turnsSlowly ? 2 : 1;
    input.defender.tackleState = {
      ...(input.defender.tackleState ?? advanceTackleState(null, input.actionTick)),
      phase: "recovery",
      style: "standing",
      targetPlayerId: input.actor.userPlayerId,
      phaseStartedTick: input.actionTick,
      recoveryUntilTick: input.actionTick + recoveryFrames,
      cooldownUntilTick: input.actionTick + recoveryFrames + 1,
      approachTarget: null,
      lastOutcome: "beaten",
    };
  }

  return {
    move,
    cleanness,
    targets,
    ballPath: buildSkillDribbleTrajectory({
      skill: input.skill,
      from,
      move,
      segments: FRAMES_PER_ACTION,
    }),
  };
}

export function buildDribbleBallPath(input: {
  skill: EPlayerSkill | null;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  random: () => number;
}) {
  if (input.skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return buildLightningDribbleTrajectory(
      input.from.x,
      input.from.y,
      input.to.x,
      input.to.y,
      FRAMES_PER_ACTION,
      input.random,
    );
  }

  if (input.skill === EPlayerSkill.DRIBBLE_MAGIC) {
    return buildMagicDribbleTrajectory(
      input.from.x,
      input.from.y,
      input.to.x,
      input.to.y,
      FRAMES_PER_ACTION,
      input.random,
    );
  }

  return pathBetween(input.from, input.to);
}

export function resolveTakeOnOutcome(input: {
  actor: InternalLineupPlayer;
  defender: InternalLineupPlayer | null;
  skill: EPlayerSkill | null;
  duel: ReturnType<typeof evaluateDribbleDuelContext>;
  random: () => number;
}) {
  if (!input.defender || !input.duel.canUseSkill) {
    return { success: true, chance: 1, defender: input.defender };
  }

  const activation = input.skill
    ? resolveSkillActivation(
        input.skill,
        createSkillContext(input.actor, input.defender, input.defender, input.random),
      )
    : null;
  const dribbleBias = getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75);
  const flairBias = getClampedPlayerAiTendency(input.actor, "flairBias", 0, 0, 1);
  const attackerScore =
    input.actor.raw.stats.dribbling * 0.44 +
    input.actor.raw.stats.speed * 0.24 +
    input.actor.raw.stats.acceleration * 0.2 +
    input.actor.raw.stats.balance * 0.12 +
    (activation?.attackBonus ?? 0) +
    (dribbleBias - 1) * 18 +
    flairBias * 8;
  const defenderScore =
    input.defender.raw.stats.tackle * 0.5 +
    input.defender.raw.stats.speed * 0.22 +
    input.defender.raw.stats.acceleration * 0.16 +
    input.defender.raw.stats.balance * 0.12 -
    (activation?.defensePenalty ?? 0);
  const crowdPenalty = input.duel.isOneOnMany ? 0.1 : 0;
  const skillFloor =
    input.skill === EPlayerSkill.LIGHTNING_DRIBBLE
      ? 0.58
      : input.skill === EPlayerSkill.DRIBBLE_MAGIC
        ? 0.48
        : 0.28;
  const chance = clamp(
    0.48 + (attackerScore - defenderScore) / 150 - crowdPenalty,
    skillFloor,
    input.skill === EPlayerSkill.LIGHTNING_DRIBBLE
      ? 0.92
      : input.skill
        ? 0.84 + flairBias * 0.04
        : 0.76 + flairBias * 0.03,
  );
  const roll = input.random();

  return {
    success: Boolean(activation?.dribbleSuccess ?? roll < chance),
    // logic.md 8.3 DS1: a dribble skill rolls its own stat-based chance.
    chance: activation?.dribbleChance ?? chance,
    defender: input.defender,
  };
}

/** R16: a holding midfielder goes into the tackle more readily, an attacking one less. */
function getTackleCommitShare(role: string): number {
  const value = toMatchRole(role);
  return value === "DM" || value === "CM" || value === "AM"
    ? MIDFIELD_ROLE_DEFENDING.tackleCommit[value]
    : 0;
}
