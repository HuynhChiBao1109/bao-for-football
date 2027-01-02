import {
  ENGAGEMENT_BALANCE,
  getEngagementPressCost,
  scaleByEngagement,
} from "./match-engagement.util";
import { ownGoalCenter } from "./match-pitch.util";
import {
  applyInstructionBlockSlots,
  assignManMarkJobs,
  canInstructionSecondPress,
  comesBackToDefend,
  getDefensiveSupportShape,
  getInstructionLineDrop,
  getInstructionMarkDistance,
  getInstructionMarkTightness,
  getInstructionMarkerCost,
  getInstructionPresserCost,
  getInstructionSecondPressCost,
  getInstructionSecondPressReach,
  getInstructionSupportCost,
  getStayForwardJob,
  joinsSecondPress,
} from "./match-player-instruction.util";
import { toCoreMatchRole, toMatchRole } from "./match-roles.util";
import {
  getDecoyFollowChance,
  getDecoyLeash,
  getPlayRoll,
  MOVEMENT_PLAY_BALANCE,
  type MovementPlay,
} from "./match-movement-play.util";
import {
  DEFENSIVE_PAIR_BALANCE,
  getCoverRunChance,
  getCoverShadowChance,
  getCoverShadowTarget,
  getDoubleTeamChance,
  getDoubleTeamTarget,
  getHuntChance,
  getLaneCallChance,
  getOffsideTrapChance,
  getTrapLateChance,
  isOffsideTrapCue,
} from "./match-defensive-pairs.util";
import { getMemoryBlockShift } from "./match-team-memory.util";
import type { PlayerInstructions } from "../team/player-instructions";

export type DefensiveSide = "home" | "away";

export type DefensiveState =
  | "HoldShape"
  | "TrackRunner"
  | "MarkOpponent"
  | "PressBall"
  | "Cover"
  | "BlockLane"
  | "Tackle"
  | "Intercept"
  | "Retreat";

export type DefensiveMarkingStyle = "zonal" | "man" | "hybrid";
export type DefensivePhase = "settled" | "counter_press" | "retreat";

export type DefensivePoint = { x: number; y: number };

export type DefensiveTactics = {
  defensiveLine: number;
  pressingIntensity: number;
  compactness: number;
  markingStyle: DefensiveMarkingStyle;
  riskTolerance: number;
  counterPress: number;
};

export type DefensiveAttributes = {
  awareness: number;
  positioning: number;
  marking: number;
  tackling: number;
  aggression: number;
  stamina: number;
  teamwork: number;
  speed: number;
  acceleration: number;
  /** logic.md 25.66 DE3: share of the chances to win the ball he goes for; missing = all. */
  engagement?: number;
};

export type DefensiveAiPlayer = {
  id: number;
  side: DefensiveSide;
  role: string;
  position: DefensivePoint;
  velocity: DefensivePoint;
  homePosition: DefensivePoint;
  stamina: number;
  stats: DefensiveAttributes;
  currentState?: DefensiveState | null;
  /**
   * logic.md 5.10 PB3: player style weight on being the one who presses / steps
   * out (Destroyer > 1, Anchor Man / Build Up < 1). Missing = no style.
   */
  stylePressScale?: number;
  /** logic.md 7.8: the coach's instructions working at his slot. Missing = none. */
  instructions?: PlayerInstructions;
  /** logic.md 7.8 MM1: the opponent his man-marking order points at (null = no target). */
  markTargetId?: number | null;
  /** logic.md 7.8 MM7: that order was his job in the last frame (the leash's hysteresis). */
  markWasActive?: boolean;
};

export type DefensiveAttacker = {
  id: number;
  side: DefensiveSide;
  role: string;
  position: DefensivePoint;
  velocity: DefensivePoint;
  speed: number;
  ballControl: number;
  vision: number;
};

export type DefensiveBall = {
  position: DefensivePoint;
  velocity: DefensivePoint;
  ownerPlayerId: number | null;
  intendedReceiverId?: number | null;
  isLoose: boolean;
};

export type DefensivePressTrigger =
  | "turnover"
  | "poor_touch"
  | "back_to_goal"
  | "touchline_trap"
  | "isolated_carrier"
  | "risky_pass";

export type DefensiveSituationInput = {
  tick: number;
  defendingSide: DefensiveSide;
  previousPossession?: DefensiveSide | null;
  possessionSide: DefensiveSide;
  possessionTicks: number;
  ball: DefensiveBall;
  carrier: DefensiveAttacker | null;
  defenders: DefensiveAiPlayer[];
  attackers: DefensiveAttacker[];
  tactics: DefensiveTactics;
  latestEvent?: string | null;
  /** logic.md 25.44 MP4: the decoy run under way and how well the decoy sells it (0–100). */
  decoyRun?: { play: MovementPlay; decoyAwareness: number } | null;
  /** logic.md 25.50 TA3: −1…1: the flank they have been attacked on. */
  flankLean?: number;
};

export type DefensiveSituation = DefensiveSituationInput & {
  ownGoal: DefensivePoint;
  predictedBall: DefensivePoint;
  predictedCarrier: DefensivePoint;
  /** logic.md 25.32 PA1: how the carrier is running with the ball (units/s). */
  carrierRun: DefensivePoint;
  phase: DefensivePhase;
  pressTriggers: DefensivePressTrigger[];
  centralDanger: number;
  boxDanger: number;
  ballProgressToGoal: number;
};

export type DefensiveThreat = {
  attackerId: number;
  position: DefensivePoint;
  predictedPosition: DefensivePoint;
  score: number;
  goalProximity: number;
  centrality: number;
  openSpace: number;
  receiveThreat: number;
  runThreat: number;
  isCarrier: boolean;
};

export type DefensiveResponsibility = {
  defenderId: number;
  preferredState: DefensiveState;
  target: DefensivePoint;
  opponentId: number | null;
  priority: number;
  reason: string;
  /** logic.md 25.45: his part in a pair; he sets off at once instead of jogging. */
  urgent?: boolean;
  /** logic.md 25.45 DM1–DM2: he closes the carrier on this spot, not on the usual one. */
  ownPressTarget?: boolean;
};

export type DefensiveActionScore = {
  /** logic.md 25.45: see DefensiveResponsibility.urgent. */
  urgent?: boolean;
  state: DefensiveState;
  score: number;
  target: DefensivePoint;
  opponentId: number | null;
  reason: string;
};

export type DefensiveAssignment = {
  defenderId: number;
  state: DefensiveState;
  target: DefensivePoint;
  opponentId: number | null;
  utility: number;
  confidence: number;
  reason: string;
  /** logic.md 25.45: he runs for it (only while he does the job he was given). */
  urgent?: boolean;
  scores: Array<{ state: DefensiveState; score: number }>;
};

export type DefensivePlan = {
  side: DefensiveSide;
  phase: DefensivePhase;
  primaryPresserId: number | null;
  secondaryPresserIds: number[];
  coverPlayerId: number | null;
  pressTriggers: DefensivePressTrigger[];
  threats: DefensiveThreat[];
  assignments: DefensiveAssignment[];
};

/** logic.md 25.45 DM4: about how long one pass frame is, to read its length off its speed. */
const PASS_FRAME_SECONDS = 0.7;

/** logic.md 5.10 PB3: distance units one step of the style's press weight is worth. */
const STYLE_PRESS_UNITS = 6;


export const DEFENSIVE_AI_CONFIG = {
  predictionSeconds: 0.55,
  ballPredictionSeconds: 0.42,
  normalPresserLimit: 1,
  activePressPresserLimit: 2,
  activePressThreshold: 0.82,
  tackleRange: 2.35,
  tackleProbabilityThreshold: 0.61,
  markDistance: 2.6,
  centralCorridorMinX: 31,
  centralCorridorMaxX: 69,
  defensiveBoxDepth: 20,
  maxDecisionNoise: 0.055,
  currentStateBonus: 0.075,
} as const;

const STATES: DefensiveState[] = [
  "HoldShape",
  "TrackRunner",
  "MarkOpponent",
  "PressBall",
  "Cover",
  "BlockLane",
  "Tackle",
  "Intercept",
  "Retreat",
];

const STATE_TRANSITIONS: Record<DefensiveState, DefensiveState[]> = {
  HoldShape: [
    "HoldShape",
    "TrackRunner",
    "MarkOpponent",
    "PressBall",
    "Cover",
    "BlockLane",
    "Intercept",
    "Retreat",
  ],
  TrackRunner: [
    "TrackRunner",
    "MarkOpponent",
    "Cover",
    "BlockLane",
    "PressBall",
    "Tackle",
    "Retreat",
    "HoldShape",
  ],
  MarkOpponent: [
    "MarkOpponent",
    "TrackRunner",
    "Cover",
    "BlockLane",
    "PressBall",
    "Tackle",
    "Retreat",
    "HoldShape",
  ],
  PressBall: ["PressBall", "Tackle", "Cover", "BlockLane", "Retreat", "HoldShape"],
  Cover: [
    "Cover",
    "BlockLane",
    "TrackRunner",
    "MarkOpponent",
    "PressBall",
    "Intercept",
    "Retreat",
    "HoldShape",
  ],
  BlockLane: [
    "BlockLane",
    "Intercept",
    "Cover",
    "MarkOpponent",
    "PressBall",
    "Retreat",
    "HoldShape",
  ],
  Tackle: ["Tackle", "PressBall", "Cover", "Retreat"],
  Intercept: ["Intercept", "BlockLane", "Cover", "PressBall", "HoldShape", "Retreat"],
  Retreat: [
    "Retreat",
    "HoldShape",
    "Cover",
    "BlockLane",
    "TrackRunner",
    "MarkOpponent",
    "PressBall",
  ],
};

export type DefensiveResponsibilityPlan = {
  primaryPresserId: number | null;
  secondaryPresserIds: number[];
  coverPlayerId: number | null;
  responsibilities: Map<number, DefensiveResponsibility>;
};

export function collectDefensiveSituation(input: DefensiveSituationInput): DefensiveSituation {
  // The real goal line (y = 96 / 4), shared with the rest of the engine (plan.md 1.4).
  const ownGoal = ownGoalCenter(input.defendingSide);
  // While a pass is travelling `ball.position` is already its landing point.
  const predictedBall =
    input.ball.intendedReceiverId != null
      ? input.ball.position
      : predictPoint(
          input.ball.position,
          input.ball.velocity,
          DEFENSIVE_AI_CONFIG.ballPredictionSeconds,
        );
  const predictedCarrier = input.carrier
    ? predictPoint(
        input.carrier.position,
        input.carrier.velocity,
        DEFENSIVE_AI_CONFIG.predictionSeconds,
      )
    : predictedBall;
  const goalDistance = distance(predictedBall, ownGoal);
  const ballProgressToGoal = clamp01(1 - goalDistance / 105);
  const centralDanger = centrality(predictedBall.x) * clamp01(0.35 + ballProgressToGoal * 0.9);
  const boxDanger = getBoxDanger(predictedBall, input.defendingSide);
  const pressTriggers = detectPressTriggers({ ...input, ownGoal, predictedCarrier });
  const justLostBall =
    input.previousPossession === input.defendingSide &&
    input.possessionSide !== input.defendingSide;
  const counterPressIsSafe =
    input.tactics.counterPress >= 0.48 &&
    ballProgressToGoal < 0.82 &&
    input.defenders.filter((player) => distance(player.position, predictedCarrier) <= 12).length >=
      2;
  const phase: DefensivePhase = justLostBall
    ? counterPressIsSafe
      ? "counter_press"
      : "retreat"
    : ballProgressToGoal > 0.78 && input.tactics.pressingIntensity < 0.72
      ? "retreat"
      : "settled";

  if (justLostBall && !pressTriggers.includes("turnover")) pressTriggers.unshift("turnover");

  // PA1: the touch he is running onto (the ball's movement this beat) tells the
  // run better than last beat's velocity, which is ~0 right after he receives.
  const carrierRun = !input.carrier
    ? { x: 0, y: 0 }
    : input.ball.ownerPlayerId === input.carrier.id &&
        magnitude(input.ball.velocity) >= PRESS_LEAD_BALANCE.minTouchSpeed
      ? input.ball.velocity
      : input.carrier.velocity;

  return {
    ...input,
    ownGoal,
    predictedBall,
    predictedCarrier,
    carrierRun,
    phase,
    pressTriggers,
    centralDanger,
    boxDanger,
    ballProgressToGoal,
  };
}

export function evaluateDefensiveThreats(situation: DefensiveSituation): DefensiveThreat[] {
  const laneOrigin = situation.carrier?.position ?? situation.ball.position;
  return situation.attackers
    .map((attacker) => {
      const predictedPosition = predictPoint(
        attacker.position,
        attacker.velocity,
        DEFENSIVE_AI_CONFIG.predictionSeconds,
      );
      const goalProximity = clamp01(1 - distance(predictedPosition, situation.ownGoal) / 100);
      const attackerCentrality = centrality(predictedPosition.x);
      const nearestDefenderDistance = Math.min(
        ...situation.defenders
          .filter((defender) => normalizeRole(defender.role) !== "GK")
          .map((defender) => distance(defender.position, predictedPosition)),
        24,
      );
      const openSpace = clamp01(nearestDefenderDistance / 13);
      const passDistance = distance(laneOrigin, predictedPosition);
      const receiveQuality = clamp01((attacker.ballControl + attacker.vision) / 200);
      const receiveThreat =
        attacker.id === situation.ball.intendedReceiverId
          ? 1
          : clamp01((1 - passDistance / 65) * 0.58 + openSpace * 0.28 + receiveQuality * 0.22);
      const directionToGoal = normalize(subtract(situation.ownGoal, attacker.position));
      const movement = normalize(attacker.velocity);
      const runAlignment = Math.max(0, dot(directionToGoal, movement));
      const runThreat = clamp01(
        runAlignment * 0.55 +
          clamp01(magnitude(attacker.velocity) / 10) * 0.25 +
          clamp01(attacker.speed / 100) * 0.2,
      );
      const isCarrier = attacker.id === situation.carrier?.id;
      const score = clamp01(
        goalProximity * 0.28 +
          attackerCentrality * 0.18 +
          openSpace * 0.16 +
          receiveThreat * 0.2 +
          runThreat * 0.12 +
          (isCarrier ? 0.16 : 0) +
          (getBoxDanger(predictedPosition, situation.defendingSide) > 0.5 ? 0.1 : 0),
      );

      return {
        attackerId: attacker.id,
        position: attacker.position,
        predictedPosition,
        score,
        goalProximity,
        centrality: attackerCentrality,
        openSpace,
        receiveThreat,
        runThreat,
        isCarrier,
      };
    })
    .sort((left, right) => right.score - left.score || left.attackerId - right.attackerId);
}

export function assignDefensiveResponsibilities(
  situation: DefensiveSituation,
  threats: DefensiveThreat[],
): DefensiveResponsibilityPlan {
  const outfield = situation.defenders.filter((player) => normalizeRole(player.role) !== "GK");
  const responsibilities = new Map<number, DefensiveResponsibility>();
  const block = getDefensiveBlock(situation);
  const primaryPresser = choosePrimaryPresser(situation, outfield);
  const activePress =
    situation.tactics.pressingIntensity >=
      DEFENSIVE_AI_CONFIG.activePressThreshold - situation.tactics.riskTolerance * 0.06 &&
    situation.pressTriggers.length >= 1 &&
    situation.phase !== "retreat";
  // X1: the two nearest players hunt the ball right after losing it high up the
  // pitch, and a pressing team also goes in pairs against a build-up from the back.
  const counterPress = isCounterPressing(situation);
  const highPress =
    block.ballDepth >= DEFENSIVE_ZONE_BALANCE.highPressDepth &&
    situation.tactics.pressingIntensity >= DEFENSIVE_ZONE_BALANCE.highPressTactic &&
    situation.pressTriggers.length >= 1;
  // logic.md 25.45 DM1: a winger is closed down by two; otherwise the usual second presser.
  const doubler = chooseDoubleTeamer(situation, outfield, primaryPresser);
  const secondaryPresser = !doubler && (activePress || counterPress || highPress)
    ? chooseSecondaryPresser(situation, outfield, primaryPresser?.id ?? null)
    : null;
  const secondaryPresserIds = [secondaryPresser, doubler]
    .filter((player): player is DefensiveAiPlayer => player != null)
    .map((player) => player.id);

  let shadow: ReturnType<typeof getShadowPressTarget> = null;
  if (primaryPresser) {
    // logic.md 25.45 DM2: he may close on the line of a pass. DM5: he hunts a ball just lost.
    shadow = getShadowPressTarget(situation, primaryPresser, threats);
    responsibilities.set(primaryPresser.id, {
      defenderId: primaryPresser.id,
      preferredState: "PressBall",
      target: shadow?.target ?? getPressTarget(situation, primaryPresser),
      ...(shadow ? { ownPressTarget: true } : {}),
      ...(shadow || isHunting(situation, primaryPresser) ? { urgent: true } : {}),
      opponentId: situation.carrier?.id ?? null,
      priority: 1,
      reason: situation.pressTriggers.length
        ? `primary presser: ${situation.pressTriggers.join(", ")}`
        : "nearest goal-side pressure",
    });
  }
  if (secondaryPresser) {
    responsibilities.set(secondaryPresser.id, {
      defenderId: secondaryPresser.id,
      preferredState: "PressBall",
      target: getPressTarget(situation, secondaryPresser, true),
      opponentId: situation.carrier?.id ?? null,
      priority: 0.82,
      reason: "active pressing support",
      ...(isHunting(situation, secondaryPresser) ? { urgent: true } : {}),
    });
  }
  if (doubler) {
    responsibilities.set(doubler.id, {
      defenderId: doubler.id,
      preferredState: "PressBall",
      target: getDoubleTeamTarget({
        carrier: getPairAim(situation, doubler),
        ownGoalY: situation.ownGoal.y,
      }),
      opponentId: situation.carrier?.id ?? situation.ball.intendedReceiverId ?? null,
      priority: 0.84,
      reason: "doubles up on the winger with the presser",
      urgent: true,
      ownPressTarget: true,
    });
  }

  const overTheTop = assignBallOverTheTop(situation, outfield, responsibilities);
  if (
    !overTheTop &&
    !situation.carrier &&
    (situation.ball.isLoose || magnitude(situation.ball.velocity) > 2.4)
  ) {
    const interceptor = [...outfield]
      .filter((player) => !responsibilities.has(player.id))
      .sort(
        (left, right) =>
          // logic.md 7.8 DS2: `stay_forward` far from the ball is the last choice (+ 0 without it).
          getInstructionSupportCost(left, situation) - getInstructionSupportCost(right, situation) +
          distance(left.position, situation.predictedBall) -
            distance(right.position, situation.predictedBall) ||
          right.stats.awareness - left.stats.awareness,
      )[0];
    if (interceptor) {
      responsibilities.set(interceptor.id, {
        defenderId: interceptor.id,
        preferredState: "Intercept",
        target: situation.predictedBall,
        opponentId: situation.ball.intendedReceiverId ?? null,
        priority: 0.92,
        reason: "best-positioned defender attacks predicted ball path",
      });
    }
  }

  // logic.md 7.8 MM3 – MM12: the coach's man-marking orders, after the ball's own jobs (MM9)
  // and before the cover and the zones (MM10). Without such an order nothing is written.
  const orderMarked = assignManMarkJobs(situation, responsibilities, {
    roll: seededUnit,
    offsideMargin: DEFENSIVE_ZONE_BALANCE.ignoreOffsideBy,
  });

  // logic.md 25.45 DM3: the man behind the presser sets off while the pass still travels.
  const coversFlight = !overTheTop && isPassToFeet(situation);
  const coverPlayer = primaryPresser || coversFlight
    ? chooseCoverPlayer(situation, outfield, new Set(responsibilities.keys()))
    : null;
  const coverRuns = coverPlayer != null && isPairRolled(situation, coverPlayer, 71, getCoverRunChance);
  if (coverPlayer) {
    responsibilities.set(coverPlayer.id, {
      defenderId: coverPlayer.id,
      preferredState: "Cover",
      target: getCoverTarget(situation, coverPlayer),
      opponentId: null,
      priority: 0.88,
      reason: "cover space vacated by primary presser",
      ...(coverRuns ? { urgent: true } : {}),
    });
  }
  // logic.md 25.45 DM5: the others near a ball just lost step into the lanes.
  const shutReceivers = assignLaneBlockersAfterLoss(
    situation,
    outfield,
    responsibilities,
    shadow?.receiverId ?? null,
  );
  // logic.md 25.45 DM4: a line that steps up together leaves its men offside.
  assignOffsideTrapLine(situation, outfield, responsibilities);

  // logic.md 25.44 MP4: his marker goes with the decoy, or passes him on and holds.
  const draggedBy = assignDecoyFollower(situation, responsibilities);

  // M15 / X5: opponents are marked only where they hurt, by the owner of the zone.
  const unavailableDefenders = new Set(responsibilities.keys());
  const counterMarkers: DefensiveResponsibility[] = [];
  // logic.md 25.27 DA2: the line marks first whom it *sees* as most dangerous.
  const lineAwareness = getLineAwareness(outfield);
  const perceivedDanger = new Map(
    threats.map((threat) => [
      threat.attackerId,
      getPerceivedThreatScore(situation.tick, threat, lineAwareness),
    ]),
  );
  const markable = threats
    .map((threat) => ({ threat, job: getMarkingJob(situation, threat) }))
    .filter((item) => item.job != null)
    // logic.md 7.8 MM10: an opponent marked by order is not marked by the zones as well.
    .filter((item) => !orderMarked.has(item.threat.attackerId))
    .filter((item) => item.threat.attackerId !== draggedBy)
    // logic.md 25.45 DM5: the pass to him is already shut; one man per job.
    .filter((item) => !shutReceivers.has(item.threat.attackerId) || item.job.cause === "runner")
    // The deepest forwards of a counter-attack come first, then by danger.
    .sort(
      (left, right) =>
        Number(right.job.cause === "counter") - Number(left.job.cause === "counter") ||
        (perceivedDanger.get(right.threat.attackerId) ?? right.threat.score) -
          (perceivedDanger.get(left.threat.attackerId) ?? left.threat.score),
    );
  for (const { threat, job } of markable) {
    const { cause } = job;
    const defender = chooseMarker(situation, threat, outfield, unavailableDefenders, cause);
    if (!defender) continue;
    const shouldTrack = cause === "counter" || cause === "runner";
    // DA3: a run is seen with a chance; one behind his back is easier to miss.
    if (cause === "runner" && !noticesRun(situation, defender, threat)) {
      responsibilities.set(defender.id, {
        defenderId: defender.id,
        preferredState: "HoldShape",
        target: getShapeTarget(situation, defender),
        opponentId: threat.attackerId,
        priority: 0.5,
        reason: "did not read the run in time",
      });
      unavailableDefenders.add(defender.id);
      continue;
    }
    const responsibility: DefensiveResponsibility = {
      defenderId: defender.id,
      preferredState: shouldTrack ? "TrackRunner" : "MarkOpponent",
      target: getZonalMarkTarget(situation, defender, threat, job),
      opponentId: threat.attackerId,
      priority:
        cause === "counter" || cause === "runner" ? Math.max(0.8, threat.score) : threat.score,
      reason:
        cause === "counter"
          ? "stay tight and goal-side of the forward waiting for the counter"
          : shouldTrack
            ? "track dangerous forward run"
            : cause === "ball_zone"
              ? "pick up the next pass inside this defender's zone"
              : "opponent is dangerous inside this defender's zone",
    };
    responsibilities.set(defender.id, responsibility);
    unavailableDefenders.add(defender.id);
    if (cause === "counter") counterMarkers.push(responsibility);
  }
  const spareCoverId = assignSpareCover(situation, outfield, responsibilities, counterMarkers);
  // R20 before X7: a hole in the back line matters more than the screen.
  assignCentreBackFill(
    situation,
    outfield,
    responsibilities,
    spareCoverId != null ? counterMarkers : [],
  );
  assignMidfieldScreen(situation, threats, outfield, responsibilities);

  for (const defender of situation.defenders) {
    if (responsibilities.has(defender.id)) continue;
    const role = normalizeRole(defender.role);
    // logic.md 7.8 DS1 / DS3 / DS5: told to stay forward, he waits up the pitch whatever the phase.
    if (defender.instructions?.defensiveSupport === "stay_forward") {
      responsibilities.set(defender.id, getStayForwardJob(defender, getShapeTarget(situation, defender)));
      continue;
    }
    // R19: a free DM / AM recovers his own way when the team is countered.
    const recovery = getMidfieldRecovery(situation, defender);
    if (recovery) {
      responsibilities.set(defender.id, recovery);
      continue;
    }
    const ballIsWide = situation.predictedBall.x <= 24 || situation.predictedBall.x >= 76;
    const sameFlank =
      (defender.homePosition.x < 50 && situation.predictedBall.x < 50) ||
      (defender.homePosition.x >= 50 && situation.predictedBall.x >= 50);
    if (
      role === "FB" &&
      ballIsWide &&
      sameFlank &&
      block.ballDepth <= DEFENSIVE_ZONE_BALANCE.crossingDepth
    ) {
      responsibilities.set(defender.id, {
        defenderId: defender.id,
        preferredState: "BlockLane",
        target: getLaneBlockTarget(situation, {
          x: 50,
          y: situation.defendingSide === "home" ? 86 : 14,
        }),
        opponentId: situation.carrier?.id ?? null,
        priority: 0.72,
        reason: "close crossing lane while showing winger outside",
      });
      continue;
    }
    const preferredState = situation.phase === "retreat" ? "Retreat" : "HoldShape";
    responsibilities.set(defender.id, {
      defenderId: defender.id,
      preferredState,
      target:
        preferredState === "Retreat"
          ? getRetreatTarget(situation, defender)
          : getLineTargetBesidePresser(situation, defender, primaryPresser),
      opponentId: null,
      priority: 0.5,
      reason:
        role === "FB"
          ? "hold fullback line and protect cross/inside channel"
          : role === "CB"
            ? "maintain back line and protect depth"
            : "maintain compact defensive shape",
    });
  }

  return {
    primaryPresserId: primaryPresser?.id ?? null,
    secondaryPresserIds,
    coverPlayerId: coverPlayer?.id ?? null,
    responsibilities,
  };
}

export function scoreDefensiveActions(input: {
  situation: DefensiveSituation;
  threats: DefensiveThreat[];
  assignment: DefensiveResponsibilityPlan;
  defender: DefensiveAiPlayer;
  random?: () => number;
}): DefensiveActionScore[] {
  const { situation, threats, assignment, defender } = input;
  const responsibility = assignment.responsibilities.get(defender.id)!;
  const role = normalizeRole(defender.role);
  const mental = getMentalQuality(defender);
  const stamina = normalizeStat(defender.stamina);
  const carrierDistance = distance(defender.position, situation.predictedCarrier);
  const isPrimary = defender.id === assignment.primaryPresserId;
  const isSecondary = assignment.secondaryPresserIds.includes(defender.id);
  const isCover = defender.id === assignment.coverPlayerId;
  const pressurePermission = isPrimary || isSecondary;
  const midfieldRole = getMidfieldRole(defender);
  // R16: in range a DM commits to the tackle more readily, an AM less. Only
  // the choice to go in; whether it wins is still his stats (match-tackle).
  const tackleProbability = clamp01(
    estimateTackleProbability(situation, defender) *
      scaleByEngagement(0.4, defender.stats.engagement ?? 1) *
      (1 + (midfieldRole ? MIDFIELD_ROLE_DEFENDING.tackleCommit[midfieldRole] : 0)),
  );
  const movingBall = magnitude(situation.ball.velocity) > 2.4 || situation.ball.isLoose;
  const interceptReach = clamp01(
    1 -
      distance(defender.position, situation.predictedBall) /
        (5 + normalizeStat(defender.stats.speed) * 8),
  );
  const assignedThreat = threats.find((threat) => threat.attackerId === responsibility.opponentId);
  const shapeTarget = getShapeTarget(situation, defender);
  const roleLineBonus = role === "CB" || role === "FB" ? 0.18 : 0.08;
  const triggerStrength = clamp01(situation.pressTriggers.length / 3);
  const formationDisplacement = clamp01(distance(defender.position, shapeTarget) / 18);
  const scores = new Map<DefensiveState, number>();

  if (role === "GK") {
    const random = input.random ?? Math.random;
    return STATES.map((state) => ({
      state,
      score: state === "HoldShape" ? 2 : -2 + (random() * 2 - 1) * 0.005,
      target: getShapeTarget(situation, defender),
      opponentId: null,
      reason: state === "HoldShape" ? "goalkeeper protects goal depth" : getStateReason(state),
    }));
  }

  scores.set(
    "HoldShape",
    0.45 +
      situation.tactics.compactness * 0.24 +
      roleLineBonus +
      formationDisplacement * 0.18 +
      (responsibility.preferredState === "HoldShape" ? 0.42 : 0) -
      (isPrimary ? 0.7 : 0) -
      (situation.phase === "retreat" ? 0.22 : 0),
  );
  scores.set(
    "TrackRunner",
    (assignedThreat?.runThreat ?? 0) * 0.78 +
      (assignedThreat?.score ?? 0) * 0.58 +
      normalizeStat(defender.stats.awareness) * 0.17 +
      normalizeStat(defender.stats.speed) * 0.13 +
      (responsibility.preferredState === "TrackRunner" ? 0.62 : 0),
  );
  scores.set(
    "MarkOpponent",
    (assignedThreat?.score ?? 0) * 0.62 +
      normalizeStat(defender.stats.marking) * 0.3 +
      (situation.tactics.markingStyle === "man" ? 0.22 : 0.08) +
      (responsibility.preferredState === "MarkOpponent" ? 0.58 : 0),
  );
  scores.set(
    "PressBall",
    pressurePermission
      ? 0.5 +
          situation.tactics.pressingIntensity * 0.45 +
          triggerStrength * 0.34 +
          clamp01(1 - carrierDistance / 19) * 0.34 +
          // logic.md 25.45 DM1: the second man on the winger means it as much as the first.
          (isPrimary || responsibility.ownPressTarget ? 0.54 : 0.18) +
          normalizeStat(defender.stats.aggression) * 0.1 -
          situation.boxDanger * (role === "CB" ? 0.28 : 0.06)
      : -1.2,
  );
  scores.set(
    "Cover",
    0.2 +
      situation.centralDanger * 0.3 +
      normalizeStat(defender.stats.teamwork) * 0.22 +
      normalizeStat(defender.stats.positioning) * 0.2 +
      (isCover ? 0.75 : 0) +
      (responsibility.preferredState === "Cover" ? 0.48 : 0),
  );
  scores.set(
    "BlockLane",
    0.36 +
      situation.centralDanger * 0.32 +
      (assignedThreat?.receiveThreat ?? 0) * 0.46 +
      (midfieldRole ? MIDFIELD_ROLE_DEFENDING.blockLaneScore[midfieldRole] : 0) +
      (responsibility.preferredState === "BlockLane" ? 0.58 : 0),
  );
  scores.set(
    "Tackle",
    pressurePermission &&
      carrierDistance <= DEFENSIVE_AI_CONFIG.tackleRange &&
      tackleProbability >=
        DEFENSIVE_AI_CONFIG.tackleProbabilityThreshold +
          (0.5 - situation.tactics.riskTolerance) * 0.12
      ? 0.82 +
          tackleProbability * 0.94 +
          situation.ballProgressToGoal * 0.2 +
          situation.tactics.riskTolerance * 0.12
      : -1.5,
  );
  scores.set(
    "Intercept",
    movingBall && responsibility.preferredState === "Intercept"
      ? 1.06 + interceptReach * 0.72 + normalizeStat(defender.stats.awareness) * 0.22
      : -0.55,
  );
  scores.set(
    "Retreat",
    0.28 +
      situation.ballProgressToGoal * 0.32 +
      formationDisplacement * 0.2 +
      (responsibility.preferredState === "Retreat" ? 0.92 : 0) +
      (role === "CB" && situation.boxDanger > 0.55 ? 0.2 : 0),
  );

  const currentState = defender.currentState ?? null;
  const random = input.random ?? Math.random;
  return STATES.map((state) => {
    const preferredBonus =
      state === responsibility.preferredState ? responsibility.priority * 0.26 : 0;
    const currentBonus = state === currentState ? DEFENSIVE_AI_CONFIG.currentStateBonus : 0;
    const transitionPenalty =
      currentState && !STATE_TRANSITIONS[currentState].includes(state) ? 0.28 : 0;
    const fatiguePenalty =
      state === "PressBall" || state === "TrackRunner" || state === "Tackle"
        ? (1 - stamina) * 0.2
        : 0;
    const errorScale = (1 - mental) * DEFENSIVE_AI_CONFIG.maxDecisionNoise;
    const noise = (random() * 2 - 1) * errorScale;
    const target = getActionTarget(state, situation, defender, responsibility, assignedThreat);
    return {
      state,
      score: Number(
        (
          (scores.get(state) ?? 0) +
          preferredBonus +
          currentBonus -
          transitionPenalty -
          fatiguePenalty +
          noise
        ).toFixed(4),
      ),
      target,
      opponentId:
        state === "PressBall" || state === "Tackle"
          ? (situation.carrier?.id ?? null)
          : responsibility.opponentId,
      reason:
        state === responsibility.preferredState ? responsibility.reason : getStateReason(state),
      // The trap is the line's own state: holding the shape somewhere else is not it.
      ...(responsibility.urgent && state === responsibility.preferredState ? { urgent: true } : {}),
    };
  });
}

export function selectDefensiveAction(input: {
  situation: DefensiveSituation;
  defender: DefensiveAiPlayer;
  actions: DefensiveActionScore[];
}): DefensiveAssignment {
  const sorted = [...input.actions].sort(
    (left, right) =>
      right.score - left.score || STATES.indexOf(left.state) - STATES.indexOf(right.state),
  );
  const selected = sorted[0];
  const runnerUp = sorted[1];
  const mental = getMentalQuality(input.defender);
  const targetError = (1 - mental) * 1.25 * (selected.state === "HoldShape" ? 0.45 : 1);
  const angle = seededUnit(input.situation.tick, input.defender.id, 17) * Math.PI * 2;
  const target = {
    x: clamp(selected.target.x + Math.cos(angle) * targetError, 2, 98),
    y: clamp(selected.target.y + Math.sin(angle) * targetError, 2, 98),
  };
  return {
    defenderId: input.defender.id,
    state: selected.state,
    target,
    opponentId: selected.opponentId,
    utility: selected.score,
    confidence: clamp01(
      0.5 + (selected.score - (runnerUp?.score ?? selected.score)) * 0.55 + mental * 0.2,
    ),
    reason: selected.reason,
    ...(selected.urgent ? { urgent: true } : {}),
    scores: input.actions.map((action) => ({ state: action.state, score: action.score })),
  };
}

export function runDefensiveUtilityAi(
  input: DefensiveSituationInput,
  random: () => number = Math.random,
): DefensivePlan {
  const situation = collectDefensiveSituation(input);
  const threats = evaluateDefensiveThreats(situation);
  const responsibility = assignDefensiveResponsibilities(situation, threats);
  const assignments = situation.defenders.map((defender) =>
    selectDefensiveAction({
      situation,
      defender,
      actions: scoreDefensiveActions({
        situation,
        threats,
        assignment: responsibility,
        defender,
        random,
      }),
    }),
  );

  return {
    side: situation.defendingSide,
    phase: situation.phase,
    primaryPresserId: responsibility.primaryPresserId,
    secondaryPresserIds: responsibility.secondaryPresserIds,
    coverPlayerId: responsibility.coverPlayerId,
    pressTriggers: situation.pressTriggers,
    threats,
    assignments,
  };
}

function detectPressTriggers(
  input: DefensiveSituationInput & { ownGoal: DefensivePoint; predictedCarrier: DefensivePoint },
): DefensivePressTrigger[] {
  const triggers: DefensivePressTrigger[] = [];
  const carrier = input.carrier;
  if (!carrier) return input.ball.isLoose ? ["poor_touch"] : triggers;
  const ballSeparation = distance(carrier.position, input.ball.position);
  if (ballSeparation > 2.15) triggers.push("poor_touch");
  const carrierMovement = normalize(carrier.velocity);
  const toGoal = normalize(subtract(input.ownGoal, carrier.position));
  if (magnitude(carrier.velocity) > 0.25 && dot(carrierMovement, toGoal) < -0.28) {
    triggers.push("back_to_goal");
  }
  if (carrier.position.x <= 9 || carrier.position.x >= 91) triggers.push("touchline_trap");
  const nearbySupport = input.attackers.filter(
    (attacker) => attacker.id !== carrier.id && distance(attacker.position, carrier.position) <= 13,
  ).length;
  const nearbyDefenders = input.defenders.filter(
    (defender) =>
      normalizeRole(defender.role) !== "GK" && distance(defender.position, carrier.position) <= 11,
  ).length;
  if (nearbySupport === 0 && nearbyDefenders >= 1) triggers.push("isolated_carrier");
  if (
    input.latestEvent?.toUpperCase().includes("PASS") &&
    (input.ball.intendedReceiverId != null || magnitude(input.ball.velocity) > 8)
  ) {
    triggers.push("risky_pass");
  }
  return triggers;
}

function choosePrimaryPresser(situation: DefensiveSituation, defenders: DefensiveAiPlayer[]) {
  if (!situation.carrier) return null;
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  // M12: the back line does not leave its line for a carrier in front of it.
  const carrierAheadOfLine =
    getDepth(situation, situation.predictedCarrier) - block.lineDepth > balance.stepOutDepth;
  const carrierX = situation.predictedCarrier.x;
  const ownsFlank = (player: DefensiveAiPlayer) =>
    normalizeRole(player.role) === "FB" &&
    Math.abs(carrierX - 50) >= balance.flankStart &&
    (player.homePosition.x - 50) * (carrierX - 50) > 0;
  const candidates = defenders.filter(
    (player) =>
      !carrierAheadOfLine ||
      block.slots.get(player.id)?.unit !== "back" ||
      distance(player.position, situation.predictedCarrier) <=
        (ownsFlank(player) ? balance.fullBackStepOutDistance : balance.stepOutDistance),
  );
  if (!candidates.length) return null;
  const counterPressing = isCounterPressing(situation);
  const ranked = [...candidates].sort((left, right) => {
    const score = (player: DefensiveAiPlayer) => {
      const role = normalizeRole(player.role);
      const roleCost =
        role === "CB"
          ? carrierAheadOfLine
            ? balance.stepOutCost
            : situation.boxDanger < 0.7
              ? 0.8
              : 0
          : role === "FB"
            ? carrierAheadOfLine && !ownsFlank(player)
              ? balance.stepOutCost * 0.6
              : 0.25
            : 0;
      const displaced = distance(player.position, player.homePosition) * 0.025;
      const goalSide =
        distance(player.position, situation.ownGoal) <
        distance(situation.predictedCarrier, situation.ownGoal);
      const workRate =
        (normalizeStat(player.stats.aggression) + normalizeStat(player.stats.stamina)) * 0.8;
      // logic.md 25.45 DM5: a back leaves his line sooner for a ball just lost near him.
      const placeShare =
        situation.possessionTicks <= DEFENSIVE_PAIR_BALANCE.huntTicks
          ? DEFENSIVE_PAIR_BALANCE.huntRoleShare
          : 1;
      const base =
        distance(player.position, situation.predictedCarrier) +
        roleCost * placeShare +
        getMidfieldPressCost(situation, player, counterPressing) +
        displaced +
        // logic.md 25.66 DE3: somebody who defends goes, if he is near enough.
        getEngagementPressCost(player.stats.engagement ?? 1) -
        (goalSide ? 0.4 : 0) -
        workRate * 0.25;
      // logic.md 5.10 PB3: a Destroyer is sent sooner (≈ 2.4 units closer at full
      // strength), an Anchor Man / Build Up later. Absent without a style.
      const styled =
        player.stylePressScale == null
          ? base
          : base - (player.stylePressScale - 1) * STYLE_PRESS_UNITS;
      // logic.md 7.8 IT: the coach's instructions move the cost too (+ 0 without any).
      return styled + getInstructionPresserCost(player, situation);
    };
    return score(left) - score(right) || left.id - right.id;
  });
  const nearest = ranked[0];
  const maximumPressDistance =
    14 + situation.tactics.pressingIntensity * 7 + situation.ballProgressToGoal * 3;
  return distance(nearest.position, situation.predictedCarrier) <= maximumPressDistance
    ? nearest
    : null;
}

function chooseSecondaryPresser(
  situation: DefensiveSituation,
  defenders: DefensiveAiPlayer[],
  primaryId: number | null,
) {
  const counterPressing = isCounterPressing(situation);
  return (
    [...defenders]
      .filter(
        (player) =>
          player.id !== primaryId &&
          normalizeRole(player.role) !== "CB" &&
          // logic.md 7.8 IT: `hold_shape` is never the second presser.
          canInstructionSecondPress(player.instructions),
      )
      .map((player) => {
        const role = getMidfieldRole(player);
        const gap = distance(player.position, situation.predictedCarrier);
        // R18: the AM hunts from further away after losing the ball, the DM only when close.
        // logic.md 7.8 IT: `press_more` reaches further (unchanged without the instruction).
        const reach = getInstructionSecondPressReach(
          player.instructions,
          DEFENSIVE_ZONE_BALANCE.secondPresserDistance +
            (counterPressing && role ? MIDFIELD_ROLE_DEFENDING.counterPressReach[role] : 0),
          player.stamina,
        ) *
          scaleByEngagement(
            ENGAGEMENT_BALANCE.secondReachShare,
            player.stats.engagement ?? 1,
          );
        // logic.md 7.8 MM9: leaving the man he marks by order costs 2 units (+ 0 without one).
        const cost =
          gap +
          getMidfieldPressCost(situation, player, counterPressing) +
          getEngagementPressCost(player.stats.engagement ?? 1) +
          getInstructionSecondPressCost(player, situation);
        return { player, gap, reach, cost };
      })
      .filter((item) => item.gap <= item.reach)
      // logic.md 7.8 DS3: `stay_forward` joins the hunt only with the ball within 9 units.
      .filter((item) => joinsSecondPress(item.player, item.gap, situation))
      .sort(
        (left, right) =>
          left.cost - right.cost ||
          right.player.stats.aggression - left.player.stats.aggression ||
          left.player.id - right.player.id,
      )[0]?.player ?? null
  );
}

/** X1: the ball was lost high up the pitch a moment ago and the team hunts it. */
function isCounterPressing(situation: DefensiveSituation) {
  const block = getDefensiveBlock(situation);
  return (
    block.isCounterAttack &&
    block.ballDepth >= DEFENSIVE_ZONE_BALANCE.counterPressDepth &&
    situation.tactics.counterPress >= DEFENSIVE_ZONE_BALANCE.counterPressTactic
  );
}

/**
 * R15 / R18: extra cost (units of distance) for a midfielder to go to the
 * ball carrier; negative pulls him there. Only shifts the choice: the nearest
 * player still wins by a few units.
 */
function getMidfieldPressCost(
  situation: DefensiveSituation,
  player: DefensiveAiPlayer,
  counterPressing: boolean,
) {
  const role = getMidfieldRole(player);
  if (!role) return 0;
  const balance = MIDFIELD_ROLE_DEFENDING;
  // R18: straight after losing the ball the DM keeps the screen, the AM hunts.
  if (counterPressing) return balance.counterPressCost[role];
  // R15: the AM is a reluctant presser, except in the opponent's half.
  if (role === "AM" && getDefensiveBlock(situation).ballDepth >= balance.halfwayDepth) return 0;
  // M10 in the central corridor; wide carriers belong to the full back and winger.
  const corridor =
    (DEFENSIVE_AI_CONFIG.centralCorridorMaxX - DEFENSIVE_AI_CONFIG.centralCorridorMinX) / 2;
  const offCentre = Math.abs(situation.predictedCarrier.x - 50);
  const central = clamp01((corridor - offCentre) / (corridor - balance.presserCentralFull));
  return balance.presserCost[role] * central;
}

/** M11: one player covers 6–9 units goal-side of the presser, a midfielder if possible. */
function chooseCoverPlayer(
  situation: DefensiveSituation,
  defenders: DefensiveAiPlayer[],
  excluded: Set<number>,
) {
  const block = getDefensiveBlock(situation);
  const carrierAheadOfLine =
    getDepth(situation, situation.predictedCarrier) - block.lineDepth >
    DEFENSIVE_ZONE_BALANCE.stepOutDepth;
  const backSteppedOut =
    !block.isCounterAttack &&
    defenders.some(
      (player) => excluded.has(player.id) && block.slots.get(player.id)?.unit === "back",
    );
  const hasOwnMan = (player: DefensiveAiPlayer) =>
    situation.attackers.some(
      (attacker) =>
        attacker.id !== situation.carrier?.id &&
        distance(attacker.position, player.position) <= DEFENSIVE_PAIR_BALANCE.coverOwnManDistance,
    );
  return (
    [...defenders]
      .filter((player) => !excluded.has(player.id) && normalizeRole(player.role) !== "ST")
      .sort((left, right) => {
        const cost = (player: DefensiveAiPlayer) => {
          const role = normalizeRole(player.role);
          // logic.md 25.45 DM3: behind a back who stepped out his neighbour slides across,
          // unless he has a man of his own.
          const leavesLine =
            role === "CB" || role === "FB"
              ? carrierAheadOfLine
                ? backSteppedOut && !hasOwnMan(player)
                  ? DEFENSIVE_PAIR_BALANCE.coverNeighbourCost
                  : 9
                : 1
              : 0;
          // R21: an AM in front of the line is the last choice for this line job.
          const inFront = block.slots.get(player.id)?.unit === "attacking";
          const target = getCoverTarget(situation, player);
          return (
            // logic.md 7.8 DS2: `stay_forward` far from the ball (+ 0 without it).
            getInstructionSupportCost(player, situation) +
            distance(player.position, target) +
            // logic.md 25.45 DM3: a man held on his line far behind the presser covers little.
            distance(target, getCoverSpot(situation)) * DEFENSIVE_PAIR_BALANCE.coverShortfall +
            // DM3: whoever is already on his way keeps the job.
            (player.currentState === "Cover" ? DEFENSIVE_PAIR_BALANCE.coverKeepCost : 0) +
            // DM3: a man the ball has already passed has to run round first.
            (getDepth(situation, player.position) > block.ballDepth
              ? DEFENSIVE_PAIR_BALANCE.coverBeatenCost
              : 0) +
            // 27.2 R19: when countered the holding midfielder has his own way back.
            (block.isCounterAttack && getMidfieldRole(player) === "DM"
              ? DEFENSIVE_PAIR_BALANCE.coverHolderCost
              : 0) +
            leavesLine +
            (role === "W" ? 2.5 : 0) +
            (inFront ? MIDFIELD_ROLE_DEFENDING.amCoverCost : 0)
          );
        };
        return cost(left) - cost(right) || left.id - right.id;
      })[0] ?? null
  );
}

/** logic.md 25.45: the seed of a decision that holds for a few frames. */
function getPairWindow(situation: DefensiveSituation) {
  return Math.floor(situation.tick / DEFENSIVE_PAIR_BALANCE.windowTicks);
}

function getPairQuality(player: DefensiveAiPlayer) {
  return {
    awareness: normalizeStat(player.stats.awareness),
    work: normalizeStat(player.stats.aggression) * scaleByEngagement(0.4, player.stats.engagement ?? 1),
    stamina: normalizeStat(player.stamina),
  };
}

/** logic.md 25.45: one roll per window for the whole defending team. */
function isTeamCalled(situation: DefensiveSituation, salt: number, chance: number) {
  return (
    seededUnit(getPairWindow(situation), situation.defendingSide === "home" ? 1 : 2, salt) < chance
  );
}

/** logic.md 25.45: one roll per player, job and window: how well he does what he was given. */
function isPairRolled(
  situation: DefensiveSituation,
  player: DefensiveAiPlayer,
  salt: number,
  getChance: (quality: ReturnType<typeof getPairQuality>) => number,
) {
  return seededUnit(getPairWindow(situation), player.id, salt) < getChance(getPairQuality(player));
}

/**
 * Where the carrier takes the ball this beat, as far as he reads it. An aware
 * defender sees all of it, a poor one is still aiming at where the man stood.
 */
function getPairAim(situation: DefensiveSituation, defender: DefensiveAiPlayer) {
  const carrier = situation.carrier;
  if (!carrier) return situation.predictedCarrier;
  const end =
    situation.ball.ownerPlayerId === carrier.id ? situation.ball.position : situation.predictedCarrier;
  const read = Math.min(
    1,
    DEFENSIVE_PAIR_BALANCE.aimReadBase +
      DEFENSIVE_PAIR_BALANCE.aimReadAwareness * normalizeStat(defender.stats.awareness),
  );
  return {
    x: carrier.position.x + (end.x - carrier.position.x) * read,
    y: carrier.position.y + (end.y - carrier.position.y) * read,
  };
}

/** The pass is on its way to a team-mate of the passer (its landing point is known). */
function isPassToFeet(situation: DefensiveSituation) {
  return !situation.carrier && situation.ball.intendedReceiverId != null;
}

/** DM5: the ball was lost a moment ago and he goes after it. */
function isHunting(situation: DefensiveSituation, player: DefensiveAiPlayer) {
  return (
    situation.possessionTicks <= DEFENSIVE_PAIR_BALANCE.huntTicks &&
    isPairRolled(situation, player, 73, (quality) =>
      getHuntChance({ ...quality, counterPress: situation.tactics.counterPress }),
    )
  );
}

/** DM1: who helps the presser against a winger, or null when nobody does this time. */
function chooseDoubleTeamer(
  situation: DefensiveSituation,
  defenders: DefensiveAiPlayer[],
  primary: DefensiveAiPlayer | null,
) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  if (!primary && !isPassToFeet(situation)) return null;
  const spot = situation.predictedCarrier;
  const block = getDefensiveBlock(situation);
  if (
    Math.abs(spot.x - 50) < balance.doubleWideOffset ||
    block.ballDepth > balance.doubleMaxDepth ||
    // A pass over the line is a race, not a duel on the flank.
    (!primary &&
      block.ballDepth <= block.actualLineDepth + DEFENSIVE_ZONE_BALANCE.overTheTopMargin)
  ) {
    return null;
  }
  const near = [...defenders]
    .filter(
      (player) =>
        player.id !== primary?.id &&
        // Countered, the back line gets back instead of stepping out in pairs.
        !(block.isCounterAttack && block.slots.get(player.id)?.unit === "back") &&
        // A centre back only comes across to a winger already level with the line.
        (normalizeRole(player.role) !== "CB" ||
          (distance(player.position, spot) <= balance.doubleCentreBackReach &&
            block.ballDepth <= block.actualLineDepth + balance.doubleCentreBackDepth)) &&
        normalizeRole(player.role) !== "ST" &&
        canInstructionSecondPress(player.instructions),
    )
    .map((player) => {
      const role = toMatchRole(player.role);
      const gap = distance(player.position, spot);
      const sameFlank = (player.homePosition.x - 50) * (spot.x - 50) > 0;
      return {
        player,
        gap,
        sameFlank,
        role,
        reach: getInstructionSecondPressReach(player.instructions, balance.doubleReach, player.stamina),
        cost:
          gap +
          (role === "W" ? balance.doubleWingerCost : role === "DM" ? balance.doubleHolderCost : 0) +
          (player.currentState === "PressBall" ? balance.doubleKeepCost : 0) +
          getInstructionSecondPressCost(player, situation),
      };
    })
    .filter((item) => item.gap <= item.reach && joinsSecondPress(item.player, item.gap, situation))
    .filter((item) => (item.role !== "FB" && item.role !== "W" && item.role !== "CB") || item.sameFlank)
    .sort((left, right) => left.cost - right.cost || left.player.id - right.player.id);
  // While the pass travels the nearest man goes to the ball himself.
  const helper = primary ? near[0] : near[1];
  if (!helper) return null;
  // One call per window for the team, so a change of the nearest man does not end it.
  const call = getDoubleTeamChance({
    ...getPairQuality(helper.player),
    pressing: situation.tactics.pressingIntensity,
  });
  return isTeamCalled(situation, 67, call) ? helper.player : null;
}

/** DM2: the presser's spot on the line of a pass, or null (the usual, goal-side one). */
function getShadowPressTarget(
  situation: DefensiveSituation,
  presser: DefensiveAiPlayer,
  threats: DefensiveThreat[],
) {
  if (!situation.carrier) return null;
  if (!isPairRolled(situation, presser, 79, getCoverShadowChance)) return null;
  return getCoverShadowTarget({
    carrier: getPairAim(situation, presser),
    presser: presser.position,
    ownGoal: situation.ownGoal,
    options: threats
      .filter((threat) => !threat.isCarrier)
      .map((threat) => ({
        ...threat.predictedPosition,
        id: threat.attackerId,
        danger: clamp01(threat.score),
      })),
  });
}

/**
 * DM5: right after the loss the team sends the free men near the ball into the
 * lanes of the next passes, one man per lane. Returns the receivers shut off.
 */
function assignLaneBlockersAfterLoss(
  situation: DefensiveSituation,
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
  /** DM2: the presser already stands in the way of the pass to this one. */
  shadowedId: number | null,
) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  const shut = new Set<number>();
  const carrier = situation.carrier;
  if (!carrier || situation.possessionTicks > balance.huntTicks) return shut;
  const block = getDefensiveBlock(situation);
  const free = outfield.filter(
    (player) =>
      !responsibilities.has(player.id) &&
      block.slots.get(player.id)?.unit !== "back" &&
      // 27.2 R18: the holding midfielder keeps the screen.
      getMidfieldRole(player) !== "DM" &&
      player.instructions?.defensiveSupport !== "stay_forward",
  );
  const call = getLaneCallChance({
    counterPress: situation.tactics.counterPress,
    teamAwareness: getLineAwareness(free),
  });
  if (!isTeamCalled(situation, 73, call)) return shut;
  const receivers = situation.attackers
    .filter(
      (attacker) =>
        attacker.id !== carrier.id &&
        attacker.id !== shadowedId &&
        normalizeRole(attacker.role) !== "GK",
    )
    .map((attacker) => ({
      attacker,
      length: distance(attacker.position, carrier.position),
      forward: block.ballDepth - getDepth(situation, attacker.position),
    }))
    .filter((item) => item.length >= 6 && item.length <= balance.huntLaneMaxPass && item.forward > -3)
    .sort((left, right) => left.length - right.length || left.attacker.id - right.attacker.id);
  for (const { attacker } of receivers) {
    if (shut.size >= balance.huntLaneBlockers) break;
    const lane = getLaneBlockTarget(situation, attacker.position);
    const player = free
      .filter(
        (item) =>
          !responsibilities.has(item.id) && distance(item.position, lane) <= balance.huntLaneReach,
      )
      .sort(
        (left, right) =>
          distance(left.position, lane) - distance(right.position, lane) || left.id - right.id,
      )[0];
    if (!player) continue;
    responsibilities.set(player.id, {
      defenderId: player.id,
      preferredState: "BlockLane",
      target: lane,
      opponentId: attacker.id,
      priority: 0.78,
      reason: "shuts the next pass after losing the ball",
      ...(isHunting(situation, player) ? { urgent: true } : {}),
    });
    shut.add(attacker.id);
  }
  return shut;
}

/**
 * DM4: on the call every free defender of the back line steps up to one line;
 * one who misses it stays where he is and plays the forwards onside.
 */
function assignOffsideTrapLine(
  situation: DefensiveSituation,
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
) {
  const block = getDefensiveBlock(situation);
  const { trapDepth } = block;
  if (trapDepth == null) return;
  for (const player of outfield) {
    const slot = block.slots.get(player.id);
    if (slot?.unit !== "back" || responsibilities.has(player.id)) continue;
    // A man-marking order (7.8 MM) stays above the line's call: it is already set.
    const isLate = isPairRolled(situation, player, 83, getTrapLateChance);
    responsibilities.set(player.id, {
      defenderId: player.id,
      preferredState: "HoldShape",
      target: isLate
        ? { x: slot.x, y: player.position.y }
        : {
            x: slot.x,
            // A man already further up holds: the deepest one makes the line.
            y: clamp(
              depthToY(situation, Math.max(trapDepth, getDepth(situation, player.position))),
              6,
              94,
            ),
          },
      opponentId: null,
      priority: 0.9,
      reason: isLate ? "late for the offside trap" : "steps up with the line: offside trap",
      ...(isLate ? {} : { urgent: true }),
    });
  }
}

type MarkingCause = "man" | "counter" | "runner" | "danger" | "ball_zone";

type MarkingJob = { cause: MarkingCause; /** 0 = stay in the zone, 1 = touch-tight. */ tightness: number };

/** M15, X5: why (if at all) this opponent is marked instead of left to the zone. */
function getMarkingJob(situation: DefensiveSituation, threat: DefensiveThreat): MarkingJob | null {
  if (threat.isCarrier) return null;
  const attacker = situation.attackers.find((player) => player.id === threat.attackerId);
  if (!attacker || normalizeRole(attacker.role) === "GK") return null;
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  const depth = getDepth(situation, attacker.position);
  const predictedDepth = getDepth(situation, threat.predictedPosition);
  const isReceiver = attacker.id === situation.ball.intendedReceiverId;
  // X9: beyond the line he is offside; following him would play him onside.
  if (!isReceiver && depth < block.actualLineDepth - balance.ignoreOffsideBy) return null;
  if (block.trackedForwardIds.includes(attacker.id)) return { cause: "counter", tightness: 1 };
  const goalwardSpeed = attacker.velocity.y * (situation.ownGoal.y > 50 ? 1 : -1);
  if (
    goalwardSpeed >= balance.runnerSpeed &&
    predictedDepth <= block.lineDepth + balance.runnerDepthAhead
  ) {
    return { cause: "runner", tightness: 1 };
  }
  const style = situation.tactics.markingStyle;
  const dangerDepth = style === "zonal" ? balance.zonalDangerDepth : balance.dangerDepth;
  const goalTightness = clamp01(
    (dangerDepth - predictedDepth) / (dangerDepth - balance.touchTightDepth),
  );
  const ballTightness =
    clamp01(
      1 - distance(threat.predictedPosition, situation.predictedBall) / balance.ballZoneRadius,
    ) *
    (0.7 + situation.tactics.pressingIntensity * 0.8);
  if (goalTightness >= balance.minimumTightness && goalTightness >= ballTightness) {
    return { cause: "danger", tightness: goalTightness };
  }
  if (ballTightness >= balance.minimumTightness) {
    return { cause: "ball_zone", tightness: Math.min(0.9, ballTightness) };
  }
  if (style === "man" && threat.score >= 0.2 && normalizeRole(attacker.role) !== "CB") {
    return { cause: "man", tightness: 1 };
  }
  return null;
}

/** logic.md 25.27 DA2–DA3: how defenders read threats and runs. */
export const DEFENSE_AWARENESS_BALANCE = Object.freeze({
  /** Largest misjudgement of a threat's danger at awareness 0 (score units). */
  threatReadError: 0.3,
  /** Chance to see a run: base + awareness share, more when it happens in front of him. */
  noticeBase: 0.55,
  noticeAwareness: 0.4,
  noticeInFront: 0.2,
  noticeMin: 0.4,
  noticeMax: 0.98,
});

/** DA2: the outfield defenders' average awareness, 0–1. */
export function getLineAwareness(defenders: DefensiveAiPlayer[]) {
  if (!defenders.length) return 0.5;
  return (
    defenders.reduce((sum, player) => sum + normalizeStat(player.stats.awareness), 0) /
    defenders.length
  );
}

/** DA2: the danger the line sees in this threat this tick; zero-mean error, smaller when aware. */
export function getPerceivedThreatScore(
  tick: number,
  threat: DefensiveThreat,
  lineAwareness: number,
) {
  const spread = DEFENSE_AWARENESS_BALANCE.threatReadError * (1 - clamp01(lineAwareness));
  return threat.score + (seededUnit(tick, threat.attackerId, 53) * 2 - 1) * spread;
}

/** DA3: chance that the assigned defender sees this run in time. */
export function getRunNoticeChance(input: { awareness: number; inFront: boolean }) {
  const balance = DEFENSE_AWARENESS_BALANCE;
  return clamp(
    balance.noticeBase +
      balance.noticeAwareness * clamp01(input.awareness) +
      (input.inFront ? balance.noticeInFront : 0),
    balance.noticeMin,
    balance.noticeMax,
  );
}

function noticesRun(
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
  threat: DefensiveThreat,
) {
  // In front = further from his own goal than he is: in his field of view.
  const inFront = getDepth(situation, threat.position) > getDepth(situation, defender.position) + 1;
  const chance = getRunNoticeChance({
    awareness: normalizeStat(defender.stats.awareness),
    inFront,
  });
  return seededUnit(situation.tick, defender.id * 31 + threat.attackerId, 59) < chance;
}

function chooseMarker(
  situation: DefensiveSituation,
  threat: DefensiveThreat,
  defenders: DefensiveAiPlayer[],
  unavailable: Set<number>,
  cause: MarkingCause,
) {
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  const depth = getDepth(situation, threat.predictedPosition);
  const wideThreat = threat.predictedPosition.x < 28 || threat.predictedPosition.x > 72;
  const amInFront = [...block.slots.values()].some((slot) => slot.unit === "attacking");
  // M14: forwards never mark. Everybody else only inside his own zone.
  const inZone = (player: DefensiveAiPlayer) => {
    const slot = block.slots.get(player.id);
    // logic.md 7.8 DS7: a forward told to come back marks in his zone like a midfielder.
    if (!slot || (slot.unit === "forward" && !comesBackToDefend(player))) return false;
    if (cause === "man") return true;
    const aside = Math.abs(slot.x - threat.predictedPosition.x);
    if (slot.unit === "back") {
      const isRun = cause === "counter" || cause === "runner";
      const reach = block.lineGap * 0.7 + (isRun ? balance.counterZoneReach : 2);
      return (
        aside <= reach && (cause === "counter" || depth <= block.lineDepth + balance.backZoneDepth)
      );
    }
    if (cause === "counter") return false;
    // R21: the AM's zone starts in front of the midfield line; with an AM
    // there, the DM / CM zone ends at his height and they keep their line.
    const zoneStart =
      slot.unit === "attacking"
        ? block.midfieldDepth + MIDFIELD_ROLE_DEFENDING.amMarkFrom
        : block.lineDepth + balance.midfieldZoneStart;
    const zoneEnd =
      slot.unit === "midfield" && amInFront
        ? block.midfieldDepth + MIDFIELD_ROLE_DEFENDING.amAheadOfLine
        : block.midfieldDepth + balance.midfieldZoneDepth;
    return aside <= balance.midfieldZoneReach && depth >= zoneStart && depth <= zoneEnd;
  };
  return (
    [...defenders]
      .filter((player) => !unavailable.has(player.id) && inZone(player))
      .sort((left, right) => {
        const cost = (player: DefensiveAiPlayer) => {
          const role = normalizeRole(player.role);
          const slot = block.slots.get(player.id)!;
          const roleCost =
            wideThreat && role === "FB"
              ? -3
              : !wideThreat && (role === "CB" || role === "DM")
                ? -2.4
                : 0;
          const markingQuality =
            normalizeStat(player.stats.marking) + normalizeStat(player.stats.awareness);
          return (
            // logic.md 7.8 IT: `tight` is picked as the marker sooner (+ 0 without it).
            getInstructionMarkerCost(player) +
            distance(player.position, threat.predictedPosition) * 0.6 +
            Math.abs(slot.x - threat.predictedPosition.x) * 0.5 +
            (cause === "counter" && role === "CB" ? -5 : 0) +
            roleCost -
            markingQuality * 2.2
          );
        };
        return cost(left) - cost(right) || left.id - right.id;
      })[0] ?? null
  );
}

/**
 * logic.md 25.44 MP4: the decoy's marker decides once per play whether he goes
 * along (a chance: reading of the game, marking style, how well the decoy sells
 * the run). He follows as far as his leash allows, then lets him go. Returns
 * the decoy he marks, or null.
 */
function assignDecoyFollower(
  situation: DefensiveSituation,
  responsibilities: Map<number, DefensiveResponsibility>,
): number | null {
  const run = situation.decoyRun;
  if (!run || run.play.decoyId === situation.carrier?.id) return null;
  const marker = situation.defenders.find((player) => player.id === run.play.markerId);
  const decoy = situation.attackers.find((player) => player.id === run.play.decoyId);
  if (!marker || !decoy || responsibilities.has(marker.id)) return null;
  const awareness = normalizeStat(marker.stats.awareness);
  const follows =
    getPlayRoll(run.play, marker.id, 3) <
    getDecoyFollowChance({
      markerAwareness: awareness,
      decoyAwareness: run.decoyAwareness,
      markingStyle: situation.tactics.markingStyle,
    });
  if (!follows) return null;
  const target = getGoalSideMarkTarget(
    situation,
    decoy.position,
    MOVEMENT_PLAY_BALANCE.markDistance,
  );
  if (distance(target, run.play.markerFrom) > getDecoyLeash(awareness)) return null;
  responsibilities.set(marker.id, {
    defenderId: marker.id,
    preferredState: "TrackRunner",
    target,
    opponentId: decoy.id,
    priority: 0.9,
    reason: "goes along with the decoy run",
  });
  return decoy.id;
}

/** Goal-side of the opponent, without pulling the marker out of his line or his zone. */
function getZonalMarkTarget(
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
  threat: DefensiveThreat,
  job: MarkingJob,
) {
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  const slot = block.slots.get(defender.id);
  const { cause } = job;
  const target = getGoalSideMarkTarget(
    situation,
    threat.predictedPosition,
    // logic.md 7.8 IT: `tight` stands closer (the same distance without it).
    getInstructionMarkDistance(
      defender,
      cause === "counter" ? balance.counterMarkDistance : DEFENSIVE_AI_CONFIG.markDistance,
    ),
  );
  if (!slot || cause === "man") return target;
  const depth = getDepth(situation, target);
  const stepOut =
    cause === "counter"
      ? balance.counterStepOut
      : block.lineDepth <= balance.boxDepth
        ? balance.boxStepOut
        : balance.markStepOut;
  // X9: the marker goes with a forward who is level with the line, but the
  // line is not dragged towards goal while the carrier is under pressure.
  const drop = block.isBallClosed ? balance.closedBallDrop : balance.openBallDrop;
  const zoneStart =
    slot.unit === "attacking"
      ? block.midfieldDepth + MIDFIELD_ROLE_DEFENDING.amMarkFrom
      : block.lineDepth + 2;
  const limited =
    slot.unit === "back"
      ? clamp(
          depth,
          Math.max(DEFENSIVE_LINE_BALANCE.deepestLine - 2, block.lineDepth - drop),
          block.lineDepth + stepOut,
        )
      : clamp(depth, zoneStart, block.midfieldDepth + balance.midfieldZoneDepth);
  const shape = getShapeTarget(situation, defender);
  // logic.md 7.8 IT: `tight` leaves his zone further for the opponent (unchanged without it).
  const commitment = lerp(
    balance.looseMarking,
    1,
    getInstructionMarkTightness(defender, job.tightness),
  );
  return {
    x: lerp(shape.x, target.x, commitment),
    y: lerp(shape.y, depthToY(situation, limited), commitment),
  };
}

/**
 * X6: a pass landing level with or behind the back line. The nearest defender
 * turns and sprints with the runner, the next one covers the goal.
 */
function assignBallOverTheTop(
  situation: DefensiveSituation,
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
) {
  if (situation.carrier || situation.ball.intendedReceiverId == null) return false;
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  if (block.ballDepth > block.actualLineDepth + balance.overTheTopMargin) return false;
  const landing = situation.ball.position;
  const [chaser, cover] = outfield
    .filter((player) => block.slots.get(player.id)?.unit === "back")
    .sort((left, right) => {
      const cost = (player: DefensiveAiPlayer) =>
        distance(player.position, landing) +
        (getDepth(situation, player.position) > block.ballDepth + 1 ? 1.5 : 0);
      return cost(left) - cost(right) || left.id - right.id;
    });
  if (!chaser) return false;
  responsibilities.set(chaser.id, {
    defenderId: chaser.id,
    preferredState: "TrackRunner",
    target: getGoalSideMarkTarget(situation, landing, 1.2),
    opponentId: situation.ball.intendedReceiverId,
    priority: 1,
    reason: "turn and sprint with the runner behind the line",
  });
  if (cover) {
    responsibilities.set(cover.id, {
      defenderId: cover.id,
      preferredState: "Cover",
      target: {
        x: lerp(landing.x, situation.ownGoal.x, 0.5),
        y: depthToY(situation, Math.max(5, block.ballDepth * 0.55)),
      },
      opponentId: null,
      priority: 0.9,
      reason: "cover the goal behind the sprinting marker",
    });
  }
  return true;
}

/** X5: while a forward is marked tightly high up the pitch, one defender stays spare behind. */
function assignSpareCover(
  situation: DefensiveSituation,
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
  markers: DefensiveResponsibility[],
) {
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  // A settled line stays flat; a spare man behind it would play everybody onside.
  if (!markers.length || !block.isCounterAttack || block.isBallClosed) return null;
  const deepest = [...markers].sort(
    (left, right) => getDepth(situation, left.target) - getDepth(situation, right.target),
  )[0];
  const spare = outfield
    .filter(
      (player) => !responsibilities.has(player.id) && block.slots.get(player.id)?.unit === "back",
    )
    .sort((left, right) => {
      const cost = (player: DefensiveAiPlayer) =>
        distance(player.position, deepest.target) + (normalizeRole(player.role) === "CB" ? -10 : 0);
      return cost(left) - cost(right) || left.id - right.id;
    })[0];
  if (!spare) return null;
  const side = block.slots.get(spare.id)!.x >= deepest.target.x ? 1 : -1;
  const depth = Math.max(
    DEFENSIVE_LINE_BALANCE.deepestLine,
    getDepth(situation, deepest.target) - balance.spareCoverDepth,
  );
  responsibilities.set(spare.id, {
    defenderId: spare.id,
    preferredState: "Cover",
    target: {
      x: clamp(deepest.target.x + side * balance.spareCoverAside, 14, 86),
      y: depthToY(situation, depth),
    },
    opponentId: null,
    priority: 0.84,
    reason: "spare defender behind the marker of the counter-attacking forward",
  });
  return spare.id;
}

/**
 * R20: a centre back pulled out of the line (to the ball, wide, or up to a
 * forward without a spare man behind him) leaves a hole; the holding
 * midfielder drops into it. CM and AM keep their own jobs.
 */
function assignCentreBackFill(
  situation: DefensiveSituation,
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
  coveredMarkers: DefensiveResponsibility[],
) {
  const balance = MIDFIELD_ROLE_DEFENDING;
  const block = getDefensiveBlock(situation);
  const backLine = outfield
    .map((player) => ({
      player,
      slot: block.slots.get(player.id),
      job: responsibilities.get(player.id),
    }))
    .filter((item) => item.slot?.unit === "back");
  const isPulledOut = (item: (typeof backLine)[number]) =>
    item.job != null &&
    item.slot != null &&
    (getDepth(situation, item.job.target) - block.lineDepth >= balance.centreBackPulledAhead ||
      Math.abs(item.job.target.x - item.slot.x) >= balance.centreBackPulledAside);
  const centreBacks = backLine.filter((item) => normalizeRole(item.player.role) === "CB");
  if (!centreBacks.some((item) => isPulledOut(item) && !coveredMarkers.includes(item.job!))) {
    return;
  }
  // The other centre back often slides across to cover: the hole is the
  // centre-back slot furthest from everybody still holding the line (those
  // without a job yet will hold their slot).
  const holding = backLine
    .filter((item) => !isPulledOut(item))
    .map((item) => item.job?.target ?? getShapeTarget(situation, item.player))
    .filter(
      (point) =>
        Math.abs(getDepth(situation, point) - block.lineDepth) <= balance.holdingLineBand,
    );
  const lineY = depthToY(situation, block.lineDepth + balance.fillAheadOfLine);
  const hole = centreBacks
    .map((item) => ({ x: item.slot!.x, y: lineY }))
    .map((point) => ({
      point,
      open: Math.min(...holding.map((target) => Math.abs(target.x - point.x)), 99),
    }))
    .sort((left, right) => right.open - left.open || left.point.x - right.point.x)[0];
  if (!hole || hole.open < balance.minimumHole) return;
  const filler = outfield
    .filter(
      (player) =>
        !responsibilities.has(player.id) &&
        getMidfieldRole(player) === "DM" &&
        distance(player.position, hole.point) <= balance.fillReach,
    )
    .sort(
      (left, right) =>
        distance(left.position, hole.point) - distance(right.position, hole.point) ||
        left.id - right.id,
    )[0];
  if (!filler) return;
  responsibilities.set(filler.id, {
    defenderId: filler.id,
    preferredState: "Cover",
    target: hole.point,
    opponentId: null,
    priority: 0.8,
    reason: "holding midfielder fills the gap left by the centre back",
  });
}

/**
 * X7 / R17: a midfielder closes the pass into the forward's feet. The DM
 * takes it whenever he can, a CM when he is close, an AM rarely.
 */
function assignMidfieldScreen(
  situation: DefensiveSituation,
  threats: DefensiveThreat[],
  outfield: DefensiveAiPlayer[],
  responsibilities: Map<number, DefensiveResponsibility>,
) {
  if (!situation.carrier) return;
  const balance = DEFENSIVE_ZONE_BALANCE;
  const block = getDefensiveBlock(situation);
  const forward = threats
    .filter((threat) => {
      const attacker = situation.attackers.find((player) => player.id === threat.attackerId);
      return (
        !threat.isCarrier &&
        attacker != null &&
        normalizeRole(attacker.role) === "ST" &&
        getDepth(situation, attacker.position) >= block.actualLineDepth - balance.ignoreOffsideBy
      );
    })
    .sort(
      (left, right) =>
        getDepth(situation, left.position) - getDepth(situation, right.position) ||
        left.attackerId - right.attackerId,
    )[0];
  if (!forward) return;
  const forwardPoint = forward.predictedPosition;
  if (block.ballDepth - getDepth(situation, forwardPoint) < balance.screenMinimumLane) return;
  const lane = normalize(subtract(situation.carrier.position, forwardPoint));
  const depth = getDepth(situation, {
    x: 50,
    y: forwardPoint.y + lane.y * balance.screenDistance,
  });
  const screenY = depthToY(situation, clamp(depth, block.lineDepth + 4, block.midfieldDepth + 2));
  const choice = outfield
    .filter((player) => {
      const unit = block.slots.get(player.id)?.unit;
      return !responsibilities.has(player.id) && (unit === "midfield" || unit === "attacking");
    })
    .map((player) => {
      const slot = block.slots.get(player.id)!;
      const role = getMidfieldRole(player) ?? "CM";
      const target = {
        x: clamp(
          forwardPoint.x + lane.x * balance.screenDistance,
          slot.x - balance.screenReach,
          slot.x + balance.screenReach,
        ),
        y: screenY,
      };
      const gap = distance(player.position, target);
      return {
        player,
        target,
        gap,
        reach: MIDFIELD_ROLE_DEFENDING.screenReach[role],
        cost: gap + MIDFIELD_ROLE_DEFENDING.screenCost[role],
      };
    })
    .filter((item) => item.gap <= item.reach)
    .sort((left, right) => left.cost - right.cost || left.player.id - right.player.id)[0];
  if (!choice) return;
  const screen = choice.player;
  responsibilities.set(screen.id, {
    defenderId: screen.id,
    preferredState: "BlockLane",
    target: choice.target,
    opponentId: forward.attackerId,
    priority: 0.62 + situation.centralDanger * 0.2,
    reason: "screen the pass into the forward's feet",
  });
}

/** The line closes ranks when its neighbour has stepped out to the ball. */
function getLineTargetBesidePresser(
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
  presser: DefensiveAiPlayer | null,
) {
  const target = getShapeTarget(situation, defender);
  const block = getDefensiveBlock(situation);
  const slot = block.slots.get(defender.id);
  const vacated = presser ? block.slots.get(presser.id) : null;
  if (!slot || !vacated || slot.unit !== vacated.unit) return target;
  if (slot.unit !== "back" && slot.unit !== "midfield") return target;
  return Math.abs(slot.index - vacated.index) === 1
    ? { x: lerp(target.x, vacated.x, 0.28), y: target.y }
    : target;
}

function estimateTackleProbability(situation: DefensiveSituation, defender: DefensiveAiPlayer) {
  if (!situation.carrier) return 0;
  const distanceScore = clamp01(1 - distance(defender.position, situation.predictedCarrier) / 3.2);
  const goalSide =
    distance(defender.position, situation.ownGoal) <=
    distance(situation.carrier.position, situation.ownGoal);
  const relativeSpeed = clamp01(
    0.5 + (magnitude(defender.velocity) - magnitude(situation.carrier.velocity)) / 18,
  );
  const technique =
    normalizeStat(defender.stats.tackling) * 0.48 +
    normalizeStat(defender.stats.positioning) * 0.2 +
    normalizeStat(defender.stats.awareness) * 0.14;
  const carrierControl = normalizeStat(situation.carrier.ballControl);
  return clamp01(
    technique +
      distanceScore * 0.26 +
      relativeSpeed * 0.08 +
      (goalSide ? 0.1 : -0.22) -
      carrierControl * 0.2 -
      (1 - normalizeStat(defender.stamina)) * 0.08,
  );
}

function getActionTarget(
  state: DefensiveState,
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
  responsibility: DefensiveResponsibility,
  threat?: DefensiveThreat,
) {
  if (state === responsibility.preferredState && state !== "PressBall") {
    return responsibility.target;
  }
  // logic.md 25.45 DM1–DM2: closing down on the line of a pass or from inside.
  if (state === "PressBall" && responsibility.ownPressTarget) return responsibility.target;
  switch (state) {
    case "PressBall":
    case "Tackle":
      return getPressTarget(situation, defender);
    case "Cover":
      return getCoverTarget(situation, defender);
    case "BlockLane":
      return threat
        ? getLaneBlockTarget(situation, threat.predictedPosition)
        : getLaneBlockTarget(situation, { x: 50, y: situation.ownGoal.y });
    case "TrackRunner":
    case "MarkOpponent":
      return responsibility.target;
    case "Intercept":
      return situation.predictedBall;
    case "Retreat":
      return getRetreatTarget(situation, defender);
    case "HoldShape":
    default:
      return getShapeTarget(situation, defender);
  }
}

/** logic.md 25.32: closing down a carrier on the cut-off point of his run. */
export const PRESS_LEAD_BALANCE = Object.freeze({
  /** PA1: below this ball speed (units/s) the touch tells nothing; use his velocity. */
  minTouchSpeed: 0.5,
  /** PA2: the longest run he plans to cut off (s), and the search step. */
  maxLeadSeconds: 1.2,
  leadStepSeconds: 0.05,
  /** PA2: a defender's closing speed (units/s) at speed 100, scaled by his speed. */
  sprintUnitsPerSecond: 8.5,
  /**
   * PA3: share of the lead kept by the least and the most aware defender; nobody
   * commits fully to the prediction (PA6: 0.55–1 overran turning carriers).
   */
  minLeadShare: 0.35,
  maxLeadShare: 0.75,
  /** PA3: read error at awareness 0: run direction (degrees) and run speed (share). */
  maxAngleErrorDegrees: 25,
  maxSpeedError: 0.3,
  /** PA4: within this distance (units) he engages the carrier directly. */
  engageUnits: 2.5,
});

/**
 * PA2–PA3: where the presser goes to meet the carrier: the earliest point of
 * the carrier's run he can reach, read more precisely the more aware he is.
 * Everybody leads the run; a poor reader leads it shorter and less accurately.
 */
export function getPressInterceptPoint(input: {
  carrier: DefensivePoint;
  run: DefensivePoint;
  defender: DefensivePoint;
  /** 0–100 reading of the game (DA1). */
  awareness: number;
  /** 0–100. */
  speed: number;
  /** Two numbers in [0, 1) for the read error. */
  angleRoll: number;
  speedRoll: number;
}): DefensivePoint {
  const balance = PRESS_LEAD_BALANCE;
  if (distance(input.carrier, input.defender) <= balance.engageUnits) return input.carrier;
  const read = clamp01(input.awareness / 100);
  const angleError =
    (((input.angleRoll - 0.5) * 2 * (1 - read) * balance.maxAngleErrorDegrees) * Math.PI) / 180;
  const speedError = 1 + (input.speedRoll - 0.5) * 2 * (1 - read) * balance.maxSpeedError;
  const run = {
    x: (input.run.x * Math.cos(angleError) - input.run.y * Math.sin(angleError)) * speedError,
    y: (input.run.x * Math.sin(angleError) + input.run.y * Math.cos(angleError)) * speedError,
  };
  const closingSpeed =
    balance.sprintUnitsPerSecond * clamp(normalizeStat(input.speed), 0.78, 1.12);
  let lead: number = balance.maxLeadSeconds;
  for (let seconds = 0; seconds <= balance.maxLeadSeconds; seconds += balance.leadStepSeconds) {
    const meet = {
      x: input.carrier.x + run.x * seconds,
      y: input.carrier.y + run.y * seconds,
    };
    if (distance(meet, input.defender) <= closingSpeed * seconds) {
      lead = seconds;
      break;
    }
  }
  const used = lead * (balance.minLeadShare + (balance.maxLeadShare - balance.minLeadShare) * read);
  return {
    x: clamp(input.carrier.x + run.x * used, 0, 100),
    y: clamp(input.carrier.y + run.y * used, 0, 100),
  };
}

function getPressTarget(
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
  secondary = false,
) {
  // logic.md 25.32: cut off where he is going, not where he stands.
  const carrier = situation.carrier
    ? getPressInterceptPoint({
        carrier: situation.carrier.position,
        run: situation.carrierRun,
        defender: defender.position,
        awareness: defender.stats.awareness,
        speed: defender.stats.speed,
        angleRoll: seededUnit(situation.tick, defender.id, 31),
        speedRoll: seededUnit(situation.tick, defender.id, 47),
      })
    : situation.predictedCarrier;
  const outsideDirection = carrier.x < 50 ? -1 : 1;
  const toGoal = normalize(subtract(situation.ownGoal, carrier));
  const standoff = secondary ? 3.2 : 1.4;
  return {
    x: clamp(carrier.x + toGoal.x * standoff - outsideDirection * (secondary ? 1.7 : 0.7), 2, 98),
    y: clamp(carrier.y + toGoal.y * standoff, 2, 98),
  };
}

/** M11; logic.md 25.59 RP6: on the flank the covering man is close enough to be the second one. */
function getCoverDistance(situation: DefensiveSituation) {
  const pair = DEFENSIVE_PAIR_BALANCE;
  const isOnFlank =
    Math.abs(situation.predictedCarrier.x - 50) >= pair.doubleWideOffset &&
    getDefensiveBlock(situation).ballDepth <= pair.doubleMaxDepth;
  return isOnFlank ? pair.flankCoverDistance : DEFENSIVE_ZONE_BALANCE.coverDistance;
}

/** logic.md 25.45 DM3: the covering spot itself, before anybody's place in the line. */
function getCoverSpot(situation: DefensiveSituation) {
  const carrier = situation.predictedCarrier;
  const towardGoal = normalize(subtract(situation.ownGoal, carrier));
  const length = getCoverDistance(situation);
  return { x: carrier.x + towardGoal.x * length, y: carrier.y + towardGoal.y * length };
}

/** Goal-side of the presser (RP6: nearer on the flank), slightly infield; a defender stays on his line. */
function getCoverTarget(situation: DefensiveSituation, defender: DefensiveAiPlayer) {
  const coverDistance = getCoverDistance(situation);
  const block = getDefensiveBlock(situation);
  const carrier = situation.predictedCarrier;
  const towardGoal = normalize(subtract(situation.ownGoal, carrier));
  const depth = getDepth(situation, {
    x: carrier.x,
    y: carrier.y + towardGoal.y * coverDistance,
  });
  const onLine = block.slots.get(defender.id)?.unit === "back";
  return {
    x: clamp(carrier.x + towardGoal.x * coverDistance + (50 - carrier.x) * 0.06, 8, 92),
    y: depthToY(
      situation,
      Math.max(5, onLine ? clamp(depth, block.lineDepth - 3, block.lineDepth + 4) : depth),
    ),
  };
}

function getGoalSideMarkTarget(
  situation: DefensiveSituation,
  attacker: DefensivePoint,
  markDistance: number = DEFENSIVE_AI_CONFIG.markDistance,
) {
  const towardGoal = normalize(subtract(situation.ownGoal, attacker));
  return {
    x: clamp(attacker.x + towardGoal.x * markDistance, 3, 97),
    y: clamp(attacker.y + towardGoal.y * markDistance, 3, 97),
  };
}

function getLaneBlockTarget(situation: DefensiveSituation, receiver: DefensivePoint) {
  const origin = situation.carrier?.position ?? situation.ball.position;
  const centralWeight = centrality(receiver.x) * 0.12;
  return {
    x: clamp(origin.x * 0.58 + receiver.x * 0.42 + (50 - receiver.x) * centralWeight, 5, 95),
    y: clamp(origin.y * 0.58 + receiver.y * 0.42, 5, 95),
  };
}

/** Back-line depth, in pitch units from the goal line (plan.md 1.8). */
export const DEFENSIVE_LINE_BALANCE = Object.freeze({
  /** Settled depth = baseDistance + defensiveLine (0–1) × defensiveLineRange. */
  baseDistance: 16,
  defensiveLineRange: 17,
  /** Extra step up per unit the ball is beyond halfway, and its maximum. */
  stepUpRate: 0.3,
  maxStepUp: 12,
  /** The line keeps this gap goal-side of the ball… */
  gapToBall: 9,
  /** …shrinking to this when the ball reaches the box. */
  gapToBallInBox: 4,
  /** Ball distance at which the line starts / finishes dropping into the box. */
  dangerStartUnits: 34,
  dangerFullUnits: 16,
  /** Deepest line, ≈ 7 m from goal. */
  deepestLine: 7,
  /** Forwards waiting for the counter stay this far onside of the opposition line. */
  counterOnsideMargin: 1.5,
});

/**
 * Zonal defending (logic.md 25.10, M10–M15, and the counter-attack rules
 * X5–X8). Depths are units from the own goal line.
 */
export const DEFENSIVE_ZONE_BALANCE = Object.freeze({
  /** M12: distance between neighbours of the back line, ball in the box → far away. */
  lineGapNarrow: 11,
  lineGapWide: 15,
  /** Share of the ball's sideways offset followed by the whole line. */
  lineShiftBase: 0.2,
  lineShiftCompactness: 0.2,
  /** X8: the far full back tucks in this much more (units) against a counter. */
  farFullBackTuck: 4,
  /** M13: the midfield line stands this far in front of the back line. */
  midfieldAhead: 13,
  midfieldGap: 13,
  /** The ball-side winger joins the midfield line this close to goal; the far one stays up. */
  wingerDropDepth: 38,
  /**
   * The block reacts to where the ball was this long ago (seconds), and every
   * player misjudges his slot by up to (1 − mental quality) × this many units:
   * quick switches and one-twos open gaps.
   */
  reactionSeconds: 0.3,
  slotError: 10,
  slotErrorTicks: 9,
  /** M11. */
  coverDistance: 7.5,
  /** Back-line players leave the line only for a carrier this close to it… */
  stepOutDepth: 9,
  /** …or this close to themselves, and reluctantly. */
  stepOutDistance: 9,
  stepOutCost: 6,
  /** A full back meets the winger on his own flank earlier. */
  fullBackStepOutDistance: 16,
  flankStart: 18,
  /** M15: opponents are marked this close to goal (hybrid / man, zonal). */
  dangerDepth: 30,
  zonalDangerDepth: 24,
  /** …and touch-tight from here; in between the marker stays partly in his zone. */
  touchTightDepth: 13,
  minimumTightness: 0.2,
  looseMarking: 0.8,
  /** Opponents this close to the ball are the next pass: the zone owner picks them up. */
  ballZoneRadius: 36,
  runnerSpeed: 3,
  runnerDepthAhead: 6,
  backZoneDepth: 12,
  midfieldZoneStart: 5,
  midfieldZoneDepth: 20,
  midfieldZoneReach: 18,
  counterZoneReach: 12,
  /** How far a marker may leave the line towards goal (carrier pressed / free) and outwards. */
  closedBallDrop: 1,
  openBallDrop: 4,
  markStepOut: 5,
  counterStepOut: 12,
  boxDepth: 18,
  boxStepOut: 6,
  /** X9: the carrier is "closed" with an opponent this near, or when he turns back. */
  closedCarrierDistance: 3.6,
  closedCarrierRetreatSpeed: 1.5,
  /** The line steps up this much against a closed carrier. */
  closedBallStepUp: 2,
  /** X5: line height, or ticks since the turnover, at which forwards are tracked tightly. */
  highLineDepth: 30,
  turnoverTicks: 6,
  /** X1: second presser after losing the ball, or against a build-up, this far from goal. */
  counterPressDepth: 45,
  counterPressTactic: 0.35,
  highPressDepth: 60,
  highPressTactic: 0.4,
  secondPresserDistance: 15,
  trackedForwards: 2,
  trackedForwardAhead: 16,
  counterMarkDistance: 2.8,
  /** The line holds goal-side of the deepest forward instead of running away from him. */
  lineBehindForward: 4,
  maxLineHoldUp: 12,
  maxLineHoldUpSettled: 5,
  spareCoverDepth: 6,
  spareCoverAside: 9,
  /** A forward this far beyond the line is offside: hold the line and ignore him. */
  ignoreOffsideBy: 2,
  /** X6: a pass landing no further than this in front of the line is played over it. */
  overTheTopMargin: 2,
  /** X7. */
  screenDistance: 6.5,
  screenReach: 11,
  screenMinimumLane: 12,
  /** A full back closes the crossing lane when the wide ball is this close to goal. */
  crossingDepth: 36,
});

type MidfieldRole = "DM" | "CM" | "AM";

/**
 * Midfield role tendencies without the ball (logic.md 27.2, R15–R20). They
 * only shift costs, reaches and scores: no state or job is closed to any
 * role, and a player's stats still weigh more than his role (27.1).
 * Costs are units of distance; depths are units from the own goal line.
 */
export const MIDFIELD_ROLE_DEFENDING = Object.freeze({
  /**
   * R15: presser cost (M10) for a carrier in the central corridor: the DM is
   * the likely presser, the AM an unlikely one…
   */
  presserCost: Object.freeze({ DM: -6.5, CM: 0, AM: 5 }),
  /** …unless the ball is in the opponent's half (beyond the halfway line). */
  halfwayDepth: 46,
  /**
   * Full role cost this close to the middle (x), fading to none at the edge
   * of the central corridor (DEFENSIVE_AI_CONFIG): wide, the full back presses.
   */
  presserCentralFull: 14,
  /** R16: share added to the tackle chance the defender believes he has (+25 % / −20 %). */
  tackleCommit: Object.freeze({ DM: 0.25, CM: 0, AM: -0.2 }),
  /**
   * R17 (X7): screen choice cost, and how far each role goes to take the
   * screen: always the DM, a CM when close, an AM rarely.
   */
  screenCost: Object.freeze({ DM: -30, CM: 0, AM: 10 }),
  screenReach: Object.freeze({ DM: 30, CM: 14, AM: 7 }),
  /** R17: BlockLane score. */
  blockLaneScore: Object.freeze({ DM: 0.28, CM: 0.15, AM: 0 }),
  /**
   * R18 (X1): counter-press cost and extra reach (on secondPresserDistance)
   * right after losing the ball: the DM holds the screen, the AM hunts.
   */
  counterPressCost: Object.freeze({ DM: 3, CM: 0, AM: -4 }),
  counterPressReach: Object.freeze({ DM: -3, CM: 0, AM: 5 }),
  /** R19: "countered" = the opponents won the ball this many ticks ago, ball not deeper than… */
  counteredTicks: 12,
  counteredBallDepth: 70,
  /** R19: the DM recovers to this far in front of the back line, shifted towards the ball. */
  dmRecoveryAhead: 12,
  dmRecoveryBallSide: 0.3,
  /**
   * R19: the AM's recovery target is never more than this goal-side of him
   * (a jog; a target 4.5 units back makes a beaten player sprint).
   */
  amJogStep: 4,
  /**
   * R19: with this many team-mates goal-side of the ball the AM stays up,
   * at most this far ahead of the ball and pulled this much to the middle.
   */
  outletTeamMatesBehind: 5,
  outletAheadOfBall: 8,
  outletCentralPull: 0.3,
  /** R20: a centre back is out of the line this far in front of it, or aside from his slot. */
  centreBackPulledAhead: 5,
  centreBackPulledAside: 10,
  /**
   * R20: team-mates within this depth of the line hold it; a centre-back slot
   * with none of them this close sideways is a hole.
   */
  holdingLineBand: 4,
  minimumHole: 6,
  /** R20: the DM fills the hole from this far away, standing this much in front of the line. */
  fillReach: 24,
  fillAheadOfLine: 1,
  /**
   * R21: the AM stands this far in front of the midfield line (6–10 m), at
   * least amMinimumAhead and amBehindStriker goal-side of the striker's
   * spot; his side of the pitch counts this much less (amCentralPull).
   */
  amAheadOfLine: 9.5,
  amMinimumAhead: 4,
  amBehindStriker: 3,
  amCentralPull: 0.5,
  /** R21: he joins the line with the ball in Z1 (26.2) and fewer DM / CM than this in it. */
  amDropBallDepth: 32,
  amDropLineMinimum: 3,
  amDropHysteresis: 4,
  /** R21: he marks in his own zone only: from this far in front of the midfield line. */
  amMarkFrom: 5,
  /** R21: extra cost for him as the cover behind the presser (M11), a midfield-line job. */
  amCoverCost: 8,
});

/** "attacking": the AM in front of the midfield line (R21). */
export type DefensiveBlockUnit = "back" | "midfield" | "attacking" | "wing" | "forward";

export type DefensiveBlock = {
  ballDepth: number;
  /** Where the deepest outfield player stands now. */
  actualLineDepth: number;
  /** Where the back line should stand. */
  lineDepth: number;
  lineGap: number;
  midfieldDepth: number;
  /** X5 is active: high line or a ball just lost. */
  isCounterDanger: boolean;
  /** The ball was lost a moment ago. */
  isCounterAttack: boolean;
  /** X9: the carrier cannot play forward freely, so the line holds. */
  isBallClosed: boolean;
  /** logic.md 25.45 DM4: the line steps up together to this depth (null = no call). */
  trapDepth: number | null;
  trackedForwardIds: number[];
  slots: Map<number, DefensiveSlot>;
};

export type DefensiveSlot = {
  unit: DefensiveBlockUnit;
  index: number;
  x: number;
  /** How far this player misjudges the height of his line right now. */
  depthError: number;
};

const defensiveBlocks = new WeakMap<DefensiveSituation, DefensiveBlock>();

/** The two defensive lines for this situation; the same for every player. */
export function getDefensiveBlock(situation: DefensiveSituation): DefensiveBlock {
  const cached = defensiveBlocks.get(situation);
  if (cached) return cached;
  const line = DEFENSIVE_LINE_BALANCE;
  const zone = DEFENSIVE_ZONE_BALANCE;
  const outfield = situation.defenders.filter((player) => normalizeRole(player.role) !== "GK");
  const ballDepth = getDepth(situation, situation.predictedBall);
  const actualLineDepth = Math.min(
    ...outfield.map((player) => getDepth(situation, player.position)),
    60,
  );

  // Distances are measured from the real goal line (y = 96 / 4). The line
  // steps up while the ball is far away and always stays goal-side of the
  // ball, so it drops into the box when the ball gets there (plan.md 1.8).
  const ballDanger = clamp01(
    (line.dangerStartUnits - ballDepth) / (line.dangerStartUnits - line.dangerFullUnits),
  );
  const settledDepth =
    line.baseDistance +
    situation.tactics.defensiveLine * line.defensiveLineRange +
    clamp((ballDepth - 50) * line.stepUpRate, 0, line.maxStepUp);
  const goalSideOfBall = ballDepth - lerp(line.gapToBall, line.gapToBallInBox, ballDanger);

  const isCounterAttack = situation.possessionTicks <= zone.turnoverTicks;
  const isCounterDanger = actualLineDepth > zone.highLineDepth || isCounterAttack;
  const carrier = situation.carrier;
  const isBallClosed =
    carrier != null &&
    (outfield.some(
      (player) => distance(player.position, carrier.position) <= zone.closedCarrierDistance,
    ) ||
      carrier.velocity.y * (situation.ownGoal.y > 50 ? 1 : -1) <= -zone.closedCarrierRetreatSpeed);
  const forwards = situation.attackers
    .filter(
      (attacker) =>
        attacker.id !== situation.carrier?.id &&
        ["ST", "W"].includes(normalizeRole(attacker.role)) &&
        getDepth(situation, attacker.position) >= actualLineDepth - zone.ignoreOffsideBy,
    )
    .map((attacker) => ({ id: attacker.id, depth: getDepth(situation, attacker.position) }))
    .sort((left, right) => left.depth - right.depth || left.id - right.id);
  // X5: hold just goal-side of the deepest forward rather than run away from him.
  const holdUp = forwards.length
    ? clamp(
        forwards[0].depth - zone.lineBehindForward - settledDepth,
        0,
        isCounterDanger ? zone.maxLineHoldUp : zone.maxLineHoldUpSettled,
      )
    : 0;
  const stepUp = isBallClosed && ballDepth > line.dangerStartUnits ? zone.closedBallStepUp : 0;
  // logic.md 25.45 DM4: the line answers a cue together (one roll per window).
  const goalward = situation.ownGoal.y > 50 ? 1 : -1;
  const isTrap =
    !isCounterAttack &&
    isOffsideTrapCue({
      ballDepth,
      isPassInFlight: isPassToFeet(situation),
      passAway: -situation.ball.velocity.y * goalward * PASS_FRAME_SECONDS,
      passAcross: situation.ball.velocity.x * PASS_FRAME_SECONDS,
      isBallClosed,
    }) &&
    // A forward already running through at the line would be onside: they drop with him.
    !situation.attackers.some(
      (attacker) =>
        attacker.id !== situation.carrier?.id &&
        attacker.velocity.y * goalward >= zone.runnerSpeed &&
        getDepth(situation, attacker.position) <=
          actualLineDepth + DEFENSIVE_PAIR_BALANCE.trapRunnerMargin,
    ) &&
    isTeamCalled(
      situation,
      89,
      getOffsideTrapChance({
        defensiveLine: situation.tactics.defensiveLine,
        lineAwareness: getLineAwareness(
          outfield.filter((player) => ["CB", "FB"].includes(normalizeRole(player.role))),
        ),
      }),
    );
  const lineDepth = Math.max(
    line.deepestLine,
    Math.min(settledDepth + Math.max(holdUp, stepUp), goalSideOfBall),
  );
  // The step is taken from where the line really stands, never backwards.
  const trapDepth = isTrap
    ? Math.max(
        line.deepestLine,
        Math.min(
          Math.max(lineDepth, actualLineDepth) + DEFENSIVE_PAIR_BALANCE.trapStep,
          goalSideOfBall,
        ),
      )
    : null;
  const trackedForwardIds =
    isCounterDanger && ballDepth > lineDepth + 4
      ? forwards
          .filter((forward) => forward.depth <= lineDepth + zone.trackedForwardAhead)
          .slice(0, zone.trackedForwards)
          .map((forward) => forward.id)
      : [];

  const slots: DefensiveBlock["slots"] = new Map();
  const seenBallX = clamp(
    situation.predictedBall.x - situation.ball.velocity.x * zone.reactionSeconds,
    0,
    100,
  );
  const ballOffset = seenBallX - 50;
  const misjudge = (player: DefensiveAiPlayer, salt: number) =>
    (seededUnit(
      Math.floor((situation.tick + player.id * 4) / zone.slotErrorTicks),
      player.id,
      salt,
    ) *
      2 -
      1) *
    (1 - getMentalQuality(player)) *
    zone.slotError;
  const centre =
    50 +
    getMemoryBlockShift(situation.flankLean) +
    ballOffset * (zone.lineShiftBase + situation.tactics.compactness * zone.lineShiftCompactness);
  const placeLine = (unit: DefensiveBlockUnit, players: DefensiveAiPlayer[], gap: number) => {
    const ordered = [...players].sort(
      (left, right) => left.homePosition.x - right.homePosition.x || left.id - right.id,
    );
    const middle = (ordered.length - 1) / 2;
    ordered.forEach((player, index) => {
      const isFarFullBack =
        unit === "back" &&
        isCounterDanger &&
        ordered.length >= 4 &&
        index === (ballOffset >= 0 ? 0 : ordered.length - 1);
      const tuck = isFarFullBack ? Math.sign(middle - index) * zone.farFullBackTuck : 0;
      slots.set(player.id, {
        unit,
        index,
        x: clamp(centre + (index - middle) * gap + tuck + misjudge(player, 41), 8, 92),
        depthError: misjudge(player, 43),
      });
    });
  };
  const byRole = (...roles: string[]) =>
    outfield.filter((player) => roles.includes(normalizeRole(player.role)));
  const compactnessScale = 1.08 - situation.tactics.compactness * 0.16;
  const backLine = byRole("CB", "FB");
  const lineGap =
    clamp(
      lerp(zone.lineGapNarrow, zone.lineGapWide, clamp01((ballDepth - 22) / 30)) *
        compactnessScale,
      10,
      16,
    ) * (backLine.length >= 5 ? 0.86 : 1);
  placeLine("back", backLine, lineGap);
  // M13: the midfield line guards the space in front of the back line (the edge
  // of the box when the ball is in it); it does not drop in among the defenders.
  const midfieldDepth = lineDepth + zone.midfieldAhead;
  // R21: the AM is not part of the midfield line; he stands in front of it,
  // behind the striker. Only with the ball in the own third (Z1) and the line
  // short of players does he drop into it (a little earlier once he is there).
  const midfieldRules = MIDFIELD_ROLE_DEFENDING;
  const centralMidfield = byRole("DM", "CM").filter((player) => getMidfieldRole(player) !== "AM");
  const attackingMidfield = byRole("CM").filter((player) => getMidfieldRole(player) === "AM");
  const amDrops = (player: DefensiveAiPlayer) => {
    // logic.md 7.8 DS1 / DS6: `come_back` puts him in the line, `stay_forward` never (null without either).
    const ordered = getInstructionLineDrop(player);
    if (ordered != null) return ordered;
    if (centralMidfield.length >= midfieldRules.amDropLineMinimum) return false;
    const inLine =
      Math.abs(getDepth(situation, player.position) - midfieldDepth) <
      midfieldRules.amAheadOfLine / 2;
    const hysteresis = inLine ? midfieldRules.amDropHysteresis : 0;
    return ballDepth <= midfieldRules.amDropBallDepth + hysteresis;
  };
  placeLine(
    "midfield",
    [...centralMidfield, ...attackingMidfield.filter(amDrops)],
    zone.midfieldGap * compactnessScale,
  );
  attackingMidfield
    .filter((player) => !amDrops(player))
    .forEach((player, index) => {
      const ownSide = (player.homePosition.x - 50) * (1 - midfieldRules.amCentralPull);
      slots.set(player.id, {
        unit: "attacking",
        index,
        x: clamp(centre + ownSide + misjudge(player, 41), 15, 85),
        depthError: misjudge(player, 43),
      });
    });
  byRole("W").forEach((player, index) => {
    const pulledIn = player.homePosition.x + (50 - player.homePosition.x) * 0.12;
    slots.set(player.id, {
      unit: "wing",
      index,
      x: clamp(pulledIn + ballOffset * 0.26 + getMemoryBlockShift(situation.flankLean), 7, 93),
      depthError: 0,
    });
  });
  byRole("ST").forEach((player, index) => {
    slots.set(player.id, { unit: "forward", index, x: player.homePosition.x, depthError: 0 });
  });
  // logic.md 7.8 DS1: a winger or CAM told to stay forward is out of the block like a striker.
  applyInstructionBlockSlots(outfield, slots);

  const block: DefensiveBlock = {
    ballDepth,
    actualLineDepth,
    lineDepth,
    lineGap,
    midfieldDepth,
    isCounterDanger,
    isCounterAttack,
    isBallClosed,
    trapDepth,
    trackedForwardIds,
    slots,
  };
  defensiveBlocks.set(situation, block);
  return block;
}

/** Units from the own goal line. */
function getDepth(situation: DefensiveSituation, point: DefensivePoint) {
  return situation.ownGoal.y > 50 ? situation.ownGoal.y - point.y : point.y - situation.ownGoal.y;
}

function depthToY(situation: DefensiveSituation, depth: number) {
  return situation.ownGoal.y > 50 ? situation.ownGoal.y - depth : situation.ownGoal.y + depth;
}

function getShapeTarget(situation: DefensiveSituation, defender: DefensiveAiPlayer) {
  // logic.md 7.8 DS1 / DS6 / DS8: `stay_forward` / `come_back` decide his spot (only with one of them).
  if (defender.instructions?.defensiveSupport) {
    const block = getDefensiveBlock(situation);
    return getDefensiveSupportShape(defender, {
      normal: getShapeTarget(situation, { ...defender, instructions: undefined }),
      ball: situation.predictedBall,
      onsideY: keepOnsideForCounter(situation, 100 - situation.ownGoal.y),
      midfieldDepth: block.midfieldDepth,
      slotX: block.slots.get(defender.id)?.x,
      attackingAhead: MIDFIELD_ROLE_DEFENDING.amAheadOfLine,
    });
  }
  const role = normalizeRole(defender.role);
  const ballSideShift =
    (situation.predictedBall.x - 50) * (0.18 + situation.tactics.compactness * 0.24);
  const goalY = situation.ownGoal.y;
  if (role === "GK") {
    return {
      x: clamp(50 + (situation.predictedBall.x - 50) * 0.13, 42, 58),
      y: goalY > 50 ? 94 : 6,
    };
  }
  const block = getDefensiveBlock(situation);
  const slot = block.slots.get(defender.id);
  if (slot?.unit === "back") {
    return {
      x: slot.x,
      y: clamp(depthToY(situation, Math.max(5, block.lineDepth + slot.depthError)), 6, 94),
    };
  }
  if (slot?.unit === "midfield") {
    return {
      x: slot.x,
      y: clamp(depthToY(situation, block.midfieldDepth + slot.depthError), 8, 92),
    };
  }
  if (slot?.unit === "attacking") {
    // R21: in front of the midfield line, still goal-side of the striker.
    const rules = MIDFIELD_ROLE_DEFENDING;
    const lowest = block.midfieldDepth + rules.amMinimumAhead;
    const strikerDepths = situation.defenders
      .filter((player) => block.slots.get(player.id)?.unit === "forward")
      .map((player) => getDepth(situation, getShapeTarget(situation, player)));
    const highest = strikerDepths.length
      ? Math.max(lowest, Math.min(...strikerDepths) - rules.amBehindStriker)
      : Infinity;
    const ahead = block.midfieldDepth + rules.amAheadOfLine + slot.depthError;
    const depth = clamp(ahead, lowest, highest);
    return {
      x: slot.x,
      y: clamp(keepOnsideForCounter(situation, depthToY(situation, depth)), 8, 92),
    };
  }
  const onBallSide = defender.homePosition.x < 50 === situation.predictedBall.x < 50;
  if (
    slot?.unit === "wing" &&
    onBallSide &&
    block.ballDepth < DEFENSIVE_ZONE_BALANCE.wingerDropDepth
  ) {
    return {
      x: slot.x,
      y: clamp(
        keepOnsideForCounter(situation, depthToY(situation, block.midfieldDepth + 2)),
        8,
        92,
      ),
    };
  }
  const verticalShift =
    (situation.predictedBall.y - 50) * (0.14 + situation.tactics.compactness * 0.1);
  const centralPull = (50 - defender.homePosition.x) * situation.tactics.compactness * 0.2;
  const shapeY = defender.homePosition.y + verticalShift;
  return {
    x: clamp(defender.homePosition.x + ballSideShift + centralPull, 7, 93),
    y: clamp(role === "ST" || role === "W" ? keepOnsideForCounter(situation, shapeY) : shapeY, 8, 92),
  };
}

/**
 * Forwards waiting for the counter stay level with the opposition's
 * second-last player (or the halfway line), not goal-side of it: lurking
 * offside next to the goal made every long clearance a free run (Phase 7).
 */
function keepOnsideForCounter(situation: DefensiveSituation, targetY: number) {
  const attackDirection = situation.ownGoal.y > 50 ? -1 : 1;
  const progress = (y: number) => (y - situation.ownGoal.y) * attackDirection;
  const lineProgress = situation.attackers
    .map((attacker) => progress(attacker.position.y))
    .sort((left, right) => right - left)[1];
  if (lineProgress == null) return targetY;
  const halfwayProgress = progress(50);
  const limit = Math.max(lineProgress - DEFENSIVE_LINE_BALANCE.counterOnsideMargin, halfwayProgress);
  return progress(targetY) <= limit ? targetY : situation.ownGoal.y + attackDirection * limit;
}

/** Recover towards the line: goal-side first, the exact slot second. */
function getRetreatTarget(situation: DefensiveSituation, defender: DefensiveAiPlayer) {
  const shape = getShapeTarget(situation, defender);
  const beaten = getDepth(situation, defender.position) - getDepth(situation, shape);
  const overrun = clamp(beaten * 0.25, 0, normalizeRole(defender.role) === "CB" ? 2 : 4);
  let depth = Math.max(5, getDepth(situation, shape) - overrun);
  // R19: the AM recovers at a jog. His target stays within a jog step of
  // him, short of the distance that makes a beaten player sprint.
  if (getMidfieldRole(defender) === "AM" && isCountered(situation)) {
    const jogStep = MIDFIELD_ROLE_DEFENDING.amJogStep;
    depth = Math.max(depth, getDepth(situation, defender.position) - jogStep);
  }
  return {
    x: clamp(shape.x * 0.72 + defender.position.x * 0.28, 5, 95),
    y: clamp(depthToY(situation, depth), 4, 96),
  };
}

/** R19: the opponents won the ball a moment ago and are not stuck deep in their own half. */
function isCountered(situation: DefensiveSituation) {
  const balance = MIDFIELD_ROLE_DEFENDING;
  return (
    situation.possessionTicks <= balance.counteredTicks &&
    getDefensiveBlock(situation).ballDepth <= balance.counteredBallDepth
  );
}

/**
 * R19: a free midfielder's job when the team is countered. The DM sprints
 * back in front of the back line at once; the CM keeps the usual recovery
 * (he sprints once bypassed); the AM stays up as the outlet for the next
 * counter while enough team-mates are goal-side of the ball, and otherwise
 * jogs back (getRetreatTarget).
 */
function getMidfieldRecovery(
  situation: DefensiveSituation,
  defender: DefensiveAiPlayer,
): DefensiveResponsibility | null {
  const role = getMidfieldRole(defender);
  // logic.md 7.8 DS6: a CAM told to come back does not wait up the pitch as the outlet.
  if (comesBackToDefend(defender)) return null;
  if ((role !== "DM" && role !== "AM") || !isCountered(situation)) return null;
  const balance = MIDFIELD_ROLE_DEFENDING;
  const block = getDefensiveBlock(situation);
  const shape = getShapeTarget(situation, defender);
  const shapeDepth = getDepth(situation, shape);
  if (role === "DM") {
    const depth = Math.min(shapeDepth, block.lineDepth + balance.dmRecoveryAhead);
    return {
      defenderId: defender.id,
      preferredState: "Retreat",
      target: {
        x: clamp(lerp(shape.x, situation.predictedBall.x, balance.dmRecoveryBallSide), 25, 75),
        y: depthToY(situation, depth),
      },
      opponentId: null,
      priority: 0.62,
      reason: "holding midfielder sprints back in front of the back line",
    };
  }
  const behindBall = situation.defenders.filter(
    (player) =>
      player.id !== defender.id &&
      normalizeRole(player.role) !== "GK" &&
      getDepth(situation, player.position) < block.ballDepth,
  ).length;
  if (behindBall < balance.outletTeamMatesBehind) return null;
  const current = getDepth(situation, defender.position);
  const highest = Math.max(shapeDepth, block.ballDepth + balance.outletAheadOfBall);
  // Caught higher than that, he comes back at a jog as well.
  const depth = Math.max(clamp(current, shapeDepth, highest), current - balance.amJogStep);
  return {
    defenderId: defender.id,
    preferredState: "HoldShape",
    target: {
      x: clamp(lerp(defender.position.x, 50, balance.outletCentralPull), 20, 80),
      y: clamp(keepOnsideForCounter(situation, depthToY(situation, depth)), 8, 92),
    },
    opponentId: null,
    priority: 0.5,
    reason: "attacking midfielder stays up as the outlet for the counter",
  };
}

function getMentalQuality(player: DefensiveAiPlayer) {
  return clamp01(
    normalizeStat(player.stats.awareness) * 0.28 +
      normalizeStat(player.stats.positioning) * 0.24 +
      normalizeStat(player.stats.marking) * 0.16 +
      normalizeStat(player.stats.teamwork) * 0.22 +
      normalizeStat(player.stamina) * 0.1,
  );
}

function getStateReason(state: DefensiveState) {
  const reasons: Record<DefensiveState, string> = {
    HoldShape: "protect team structure",
    TrackRunner: "follow dangerous run",
    MarkOpponent: "deny receiving space",
    PressBall: "pressure ball carrier",
    Cover: "protect vacated space",
    BlockLane: "close dangerous passing lane",
    Tackle: "ball-winning probability above threshold",
    Intercept: "attack predicted ball path",
    Retreat: "delay counterattack and recover goal-side",
  };
  return reasons[state];
}

function getBoxDanger(point: DefensivePoint, side: DefensiveSide) {
  const depth = side === "home" ? point.y : 100 - point.y;
  return (
    clamp01(
      (depth - (100 - DEFENSIVE_AI_CONFIG.defensiveBoxDepth)) /
        DEFENSIVE_AI_CONFIG.defensiveBoxDepth,
    ) * clamp01(1 - Math.abs(point.x - 50) / 32)
  );
}

function normalizeRole(role: string): "GK" | "CB" | "FB" | "DM" | "CM" | "W" | "ST" {
  return toCoreMatchRole(role);
}

/** logic.md 27: the coach's midfield position, AM kept apart from CM. */
function getMidfieldRole(player: { role: string }): MidfieldRole | null {
  const role = toMatchRole(player.role);
  return role === "DM" || role === "CM" || role === "AM" ? role : null;
}

function normalizeStat(value: number) {
  return clamp01(Number(value ?? 50) / 100);
}

function predictPoint(position: DefensivePoint, velocity: DefensivePoint, seconds: number) {
  return {
    x: clamp(position.x + velocity.x * seconds, 0, 100),
    y: clamp(position.y + velocity.y * seconds, 0, 100),
  };
}

function centrality(x: number) {
  return clamp01(1 - Math.abs(x - 50) / 38);
}

function subtract(left: DefensivePoint, right: DefensivePoint) {
  return { x: left.x - right.x, y: left.y - right.y };
}

function normalize(point: DefensivePoint) {
  const length = magnitude(point);
  return length > 0.0001 ? { x: point.x / length, y: point.y / length } : { x: 0, y: 0 };
}

function magnitude(point: DefensivePoint) {
  return Math.hypot(point.x, point.y);
}

function distance(left: DefensivePoint, right: DefensivePoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function dot(left: DefensivePoint, right: DefensivePoint) {
  return left.x * right.x + left.y * right.y;
}

function clamp01(value: number) {
  return clamp(value, 0, 1);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

function seededUnit(tick: number, id: number, salt: number) {
  const value = Math.sin(tick * 12.9898 + id * 78.233 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
}


function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}
