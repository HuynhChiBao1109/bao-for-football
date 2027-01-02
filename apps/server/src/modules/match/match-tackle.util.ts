import { FOUL_RATE, OWN_BOX_DUEL_EDGE } from "./match-constants";
import { DOGSO_BALANCE, getDogsoCard, getDogsoRestraint } from "./match-dogso.util";
import { isInOwnPenaltyArea } from "./match-pitch.util";

export type TackleStyle = "standing" | "sliding";
export type TacklePhase = "idle" | "approach" | "commit" | "recovery";
export type TackleOutcome = "won" | "loose_ball" | "foul" | "beaten";
export type TackleCard = "yellow" | "red" | null;

export type TacklePoint = { x: number; y: number };

export type PlayerTackleState = {
  phase: TacklePhase;
  style: TackleStyle | null;
  targetPlayerId: number | null;
  phaseStartedTick: number;
  recoveryUntilTick: number;
  cooldownUntilTick: number;
  approachTarget: TacklePoint | null;
  lastOutcome: TackleOutcome | null;
};

export type TackleEvaluation = {
  action: "hold" | "approach" | "commit";
  reason:
    | "cooldown"
    | "recovering"
    | "too_far"
    | "contain"
    | "bad_angle"
    | "wait_for_touch"
    | "commit";
  style: TackleStyle | null;
  approachTarget: TacklePoint;
  distanceToCarrierMeters: number;
  distanceToBallMeters: number;
  approachDot: number;
  closingSpeedMetersPerSecond: number;
  danger: number;
  defenderQuality: number;
  carrierQuality: number;
  timingQuality: number;
  fromBehind: boolean;
  highRiskFromBehind: boolean;
  /** The duel was forced by the carrier (take-on, carry into, tight release). */
  forced?: boolean;
  /** logic.md 25.22 TF1: few defenders left between the ball and goal (0–1). */
  counterThreat?: number;
  /** TF2: chance this defender goes in rather than keeps containing. */
  goInChance?: number;
  /** TF9: (defenseAwareness − 70) / 100. */
  awarenessEdge?: number;
  /** TF10: from behind, carrier heading at goal × danger (0–1). */
  lateChase?: number;
  /** TF12: the challenge is in the defender's own penalty area. */
  inOwnBox?: boolean;
  /** logic.md 30 BL1: 0–1, how late he gets to a carry he stepped into (0 = in time). */
  lateness?: number;
  /** logic.md 30 BL2: the challenge is on a passer who is releasing the ball. */
  onRelease?: boolean;
  /** logic.md 16.3 DG1: how clear a goal chance the challenge would stop (0–1). */
  chanceClarity?: number;
  /** DG5: how much he holds back because a foul here is a red card or a penalty (0–1). */
  restraint?: number;
};

export type TackleEvaluationInput = {
  tick: number;
  defenderId: number;
  carrierId: number;
  defenderSide: "home" | "away";
  defenderPosition: TacklePoint;
  defenderVelocity: TacklePoint;
  carrierPosition: TacklePoint;
  carrierVelocity: TacklePoint;
  ballPosition: TacklePoint;
  ballTarget: TacklePoint;
  defenderStats: {
    tackle: number;
    balance: number;
    speed: number;
    acceleration: number;
    stamina: number;
    /** logic.md 25.22 TF9: reading the play, 0–100 (70 when unknown). */
    defenseAwareness?: number;
    /** logic.md 25.66 DE4: share of the tackles he goes into; missing = all. */
    engagement?: number;
  };
  carrierStats: {
    dribbling: number;
    balance: number;
    speed: number;
    acceleration: number;
  };
  riskTaking: number;
  hasTankTackle: boolean;
  state?: PlayerTackleState | null;
  decisionRoll: number;
  /**
   * The carrier is taking the defender on / running into him: the defender
   * must contest the ball instead of waiting for a better touch (plan.md 1.6).
   * Cooldown, recovery and reach still apply.
   */
  forceChallenge?: boolean;
  /**
   * logic.md 25.22 TF2: the challenge comes only from being close (a presser
   * on the carrier or on the passer), not from the carrier running at him: the
   * defender may still choose to contain instead of going in.
   */
  optionalChallenge?: boolean;
  /** TF1: 0–1, 1 when no defender is left between the ball and goal. */
  counterThreat?: number;
  /** logic.md 16.3 DG1: how clear a goal chance the carrier has (0–1, 0 = none). */
  chanceClarity?: number;
  /** TF4: roll for standing vs sliding (defaults to one derived from decisionRoll). */
  styleRoll?: number;
  /** TF2: roll for going in from a bad angle (defaults to one derived from decisionRoll). */
  angleRoll?: number;
  /**
   * logic.md 27.2 R16: how much more (or less) readily this position goes in,
   * as a share of the commitment (DM +0.25, AM −0.2).
   */
  roleCommitShare?: number;
  /**
   * logic.md 30 BL1: he steps into the carry path: the ground he covers to
   * the meeting point (metres, added to his reach) and how late he gets there.
   */
  stepIn?: { reachMeters: number; lateness: number };
  /** logic.md 30 BL2 / BL4: a challenge on a passer as he releases the ball. */
  onRelease?: boolean;
};

export type TackleResolution = {
  outcome: TackleOutcome;
  style: TackleStyle;
  card: TackleCard;
  target: TacklePoint;
  successChance: number;
  foulChance: number;
  recoveryTicks: number;
  cooldownTicks: number;
  /** logic.md 25.22 TF6: a deliberate foul to stop a counter. */
  tactical?: boolean;
  /** logic.md 30 BL4: beaten, he caught the man as he went past. */
  afterBeaten?: boolean;
};

export type TackleResolutionInput = {
  evaluation: TackleEvaluation & { action: "commit"; style: TackleStyle };
  tick: number;
  ballPosition: TacklePoint;
  ballTarget: TacklePoint;
  defenderPosition: TacklePoint;
  carrierPosition: TacklePoint;
  defenderTackle: number;
  riskTaking: number;
  hasTankTackle: boolean;
  currentCard?: TackleCard;
  foulRoll: number;
  successRoll: number;
  controlRoll: number;
  cardRoll: number;
  deflectionSideRoll: number;
};

/** logic.md 8.5 TT1: added to the TF2 go-in chance while Tank Tackle is charged. */
export const TANK_TACKLE_GO_IN_BONUS = 0.25;
/** TT1: extra reach (pitch units) at which a charged tank presser may challenge. */
export const TANK_TACKLE_REACH_UNITS = 2.5;
/** TT1: extra standing / sliding reach (metres) of a charged tank (was 0.45). */
const TANK_TACKLE_REACH_METERS = 1.6;

export const TACKLE_BALANCE = Object.freeze({
  /** logic.md 25.22 TF5: a clean tackle from the front is a foul this often (all fouls × FOUL_RATE). */
  // logic.md 25.62 KF1: an ordinary duel he does not win is a duel, not a foul (was 0.07).
  standingFoulBase: 0.02,
  slidingFoulBase: 0.13,
  /** TF5: extra foul chance from behind. */
  standingRearFoul: 0.2,
  // KF3: was 0.3.
  slidingRearFoul: 0.45,
  /** TF5: extra foul chance at full excessive closing speed. */
  standingRushFoul: 0.1,
  slidingRushFoul: 0.15,
  /** TF5: per point of carrier-over-defender quality (dribbling, balance, pace). */
  trickyCarrierFoul: 0.25,
  /** TF5: per unit of risk taking above 0.5. */
  standingRiskFoul: 0.08,
  slidingRiskFoul: 0.14,
  /** TF5: × desperation (see getDesperation): a desperate challenge, nothing in harmless play. */
  dangerFoul: 0.55,
  /** TF5: the desperation term ramps in from this danger (smoothly, squared). */
  desperationFromDanger: 0.4,
  /** TF5: per tackle point above 70 (/100). */
  tackleSkillFoul: 0.12,
  minFoulChance: 0.01,
  maxFoulChance: 0.6,
  /** TF2: willingness to go in from the front or side / from behind. */
  goInFront: 0.7,
  goInBehind: 0.1,
  goInDanger: 0.55,
  goInRisk: 0.3,
  goInTackle: 0.25,
  /** TF1: counter threat by goal-side defenders left (0, 1, 2, 3+). */
  counterThreatByGoalSide: [1, 0.7, 0.4, 0] as readonly number[],
  /**
   * logic.md 25.62 KF2: below this danger nobody goes to ground; above it the
   * chances below count (measured before: 1.9 slides a match, 0.3 of them in
   * harmless play).
   */
  slideFromDanger: 0.6,
  /** TF4: slide when the ball is beyond standing reach. */
  /** …chance = base + slideDanger × danger² + slideRisk × (risk − 0.5). */
  slideBase: 0,
  slideDanger: 0.85,
  slideRisk: 0.25,
  /** TF4: emergency slide within standing reach, above this danger. */
  emergencySlideDanger: 0.45,
  emergencySlidePerDanger: 0.6,
  emergencySlideRisk: 0.2,
  emergencySlideMax: 0.35,
  /** TF6: tactical foul on a counter: threat × (base + risk share). */
  tacticalFoulBase: 0.7,
  tacticalFoulRisk: 0.3,
  tacticalFoulMinThreat: 0.3,
  tacticalFoulYellow: 0.85,
  /** TF10: late chase from behind on a runner at goal: more go-in, more fouls, harsher cards. */
  lateChaseGoIn: 0.3,
  lateChaseFoul: 0.12,
  lateChaseSeverity: 0.25,
  /** TF11: body contact in a tight duel (carrier and defender already touching). */
  forcedContactFoul: 0,
  /** TF12: in his own box (a foul is a penalty): fouls, from-behind go-ins, slides, tactical fouls. */
  boxFoulFactor: 0.45,
  boxGoInBehindFactor: 0.6,
  boxSlideFactor: 0.6,
  boxTacticalFactor: 0.15,
  /**
   * TF9: defenseAwareness, per (awareness − 70)/100: going in from behind less,
   * from the front a little more; sliding less when harmless, more when it
   * pays; committing at better moments; fewer fouls; cleaner contact.
   */
  awarenessGoInBehind: 0.3,
  awarenessGoInFront: 0.1,
  awarenessSlide: 0.4,
  awarenessCommit: 0.4,
  awarenessFoul: 0.06,
  awarenessSuccess: 0.06,
  /**
   * logic.md 25.62 KF3: a slide from behind is the worst foul there is: the
   * severity it adds and how often it is booked at least.
   */
  slidingRearSeverity: 0.2,
  slidingRearYellow: 0.8,
  yellowBase: 0.1,
  yellowPerSeverity: 0.5,
  /** Foul chance multiplier for a defender already on a yellow card. */
  bookedFoulFactor: 0.7,
  /** Severity above which a foul can be a straight red. */
  directRedSeverity: 0.55,
  /** Defender success in a forced duel at equal ratings, and weight of the rating gap. */
  forcedDuelBase: 0.5,
  forcedDuelQualityWeight: 1.3,
  /** Extra foul chance for a forced challenge from behind. */
  forcedRearFoulPenalty: 0.22,
  /** Base willingness of a pressing defender in reach to commit. */
  commitmentBase: 0.32,
  /**
   * logic.md 30 BL1 / BL4: stepping into a carry late (× lateness 0–1): he
   * catches the man more often and the ball less often. Measured with the
   * 200-match batch of logic.md 30.6.
   */
  lateStepInFoul: 0.12,
  lateStepInSuccess: 0.2,
  /** BL4: a late step-in is a worse foul (added to the severity × lateness). */
  lateStepInSeverity: 0.1,
  /**
   * BL4: the ball is already leaving the passer's foot: the man is caught
   * more often than in a tackle on a carrier (fouls per release challenge
   * measured 0.20 before; real football about a third).
   */
  lateReleaseFoul: 0.04,
  /**
   * logic.md 30 BL4: beaten in the challenge, he may still catch the man as
   * he goes past (a trailing leg, a hand on the shirt). At average ratings in
   * harmless play; more often near his goal, for a rash or clumsy defender and
   * against a trickier carrier. Measured: 6.5 beaten challenges a match.
   */
  // KF1: beaten in a duel he lets him go, unless it is dangerous (was 0.2).
  beatenFoulBase: 0.05,
  beatenFoulDanger: 0.14,
  beatenFoulRisk: 0.2,
  /** BL4: per (70 − tackle) / 100 and per (defenseAwareness − 70) / 100 (taken off). */
  beatenFoulTackle: 0.2,
  beatenFoulAwareness: 0.15,
  beatenFoulMin: 0.01,
  beatenFoulMax: 0.45,
  /** BL4: stopping the man who has beaten him is booked this often, plus this much × danger. */
  beatenFoulYellow: 0.22,
  beatenFoulYellowDanger: 0.3,
});

const STANDING_REACH_METERS = 2.35;
const SLIDING_REACH_METERS = 4.65;
const CONTAIN_DISTANCE_METERS = 11;
const FROM_BEHIND_DOT = -0.28;
/** Distance the carrier covers toward the defender during a forced duel (plan.md 1.6). */
const FORCED_CHALLENGE_EXTRA_REACH_METERS = 2.5;

export function createIdleTackleState(): PlayerTackleState {
  return {
    phase: "idle",
    style: null,
    targetPlayerId: null,
    phaseStartedTick: 0,
    recoveryUntilTick: 0,
    cooldownUntilTick: 0,
    approachTarget: null,
    lastOutcome: null,
  };
}

export function advanceTackleState(
  state: PlayerTackleState | null | undefined,
  tick: number,
  currentCarrierId?: number | null,
): PlayerTackleState {
  const next = { ...(state ?? createIdleTackleState()) };

  if (next.phase === "commit" && tick > next.phaseStartedTick) {
    next.phase = "recovery";
    next.phaseStartedTick = tick;
    next.approachTarget = null;
  }

  if (next.phase === "recovery" && tick >= next.recoveryUntilTick) {
    next.phase = "idle";
    next.style = null;
    next.targetPlayerId = null;
    next.phaseStartedTick = tick;
    next.approachTarget = null;
  }

  if (
    next.phase === "approach" &&
    currentCarrierId != null &&
    next.targetPlayerId !== currentCarrierId
  ) {
    next.phase = "idle";
    next.style = null;
    next.targetPlayerId = null;
    next.phaseStartedTick = tick;
    next.approachTarget = null;
  }

  return next;
}

export function createApproachTackleState(
  current: PlayerTackleState | null | undefined,
  evaluation: TackleEvaluation,
  targetPlayerId: number,
  tick: number,
): PlayerTackleState {
  const next = advanceTackleState(current, tick, targetPlayerId);
  return {
    ...next,
    phase: "approach",
    style: null,
    targetPlayerId,
    phaseStartedTick: next.phase === "approach" ? next.phaseStartedTick : tick,
    approachTarget: evaluation.approachTarget,
  };
}

export function createCommittedTackleState(
  current: PlayerTackleState | null | undefined,
  resolution: TackleResolution,
  targetPlayerId: number,
  tick: number,
): PlayerTackleState {
  const next = advanceTackleState(current, tick, targetPlayerId);
  return {
    ...next,
    phase: "commit",
    style: resolution.style,
    targetPlayerId,
    phaseStartedTick: tick,
    recoveryUntilTick: tick + resolution.recoveryTicks,
    cooldownUntilTick: tick + resolution.cooldownTicks,
    approachTarget: null,
    lastOutcome: resolution.outcome,
  };
}

export function evaluateTackleDecision(input: TackleEvaluationInput): TackleEvaluation {
  const state = advanceTackleState(input.state, input.tick, input.carrierId);
  const distanceToCarrierMeters = pitchDistanceMeters(
    input.defenderPosition,
    input.carrierPosition,
  );
  const distanceToBallMeters = pitchDistanceMeters(input.defenderPosition, input.ballPosition);
  const carrierDirection = normalizedDirection(
    input.carrierPosition,
    input.ballTarget,
    normalizedVector(input.carrierVelocity, { x: 0, y: input.defenderSide === "home" ? -1 : 1 }),
  );
  const carrierToDefender = normalizedDirection(input.carrierPosition, input.defenderPosition, {
    x: 0,
    y: 0,
  });
  const defenderToCarrier = normalizedDirection(input.defenderPosition, input.carrierPosition, {
    x: 0,
    y: 0,
  });
  const relativeVelocity = {
    x: input.defenderVelocity.x - input.carrierVelocity.x,
    y: input.defenderVelocity.y - input.carrierVelocity.y,
  };
  const closingVectorMeters = velocityToMetersPerSecond(relativeVelocity);
  const closingSpeedMetersPerSecond =
    closingVectorMeters.x * defenderToCarrier.x + closingVectorMeters.y * defenderToCarrier.y;
  const approachDot = dot(carrierDirection, carrierToDefender);
  const fromBehind = approachDot <= FROM_BEHIND_DOT;
  const riskTaking = clamp(input.riskTaking, 0, 1);
  // logic.md 25.22 TF1: near goal, or few defenders left behind the ball.
  const counterThreat = clamp(input.counterThreat ?? 0, 0, 1);
  const danger = Math.max(
    getDefensiveDanger(input.defenderSide, input.ballPosition, input.ballTarget),
    counterThreat,
  );
  const highRiskFromBehind = fromBehind && riskTaking >= 0.8 && danger >= 0.68;
  // TF10: chasing a carrier who runs at goal from behind: the late challenge.
  const towardOwnGoal = normalizedDirection(
    input.carrierPosition,
    { x: 50, y: input.defenderSide === "home" ? 96 : 4 },
    { x: 0, y: 0 },
  );
  const lateChase = fromBehind ? clamp(dot(carrierDirection, towardOwnGoal), 0, 1) * danger : 0;
  // TF12: in his own box a foul is a penalty: he stays on his feet.
  const inOwnBox = isInOwnPenaltyArea(input.defenderSide, input.ballPosition);
  // TF9: an aware defender holds or covers when the tackle is risky and picks
  // his moment when it is on.
  const awarenessEdge = clamp(((input.defenderStats.defenseAwareness ?? 70) - 70) / 100, -0.7, 0.3);
  // logic.md 16.3 DG5: a foul on a clear chance is a red card: he weighs it.
  const chanceClarity = clamp(input.chanceClarity ?? 0, 0, 1);
  const restraint = getDogsoRestraint({
    clarity: chanceClarity,
    defenseAwareness: input.defenderStats.defenseAwareness ?? 70,
    tackle: input.defenderStats.tackle,
    riskTaking,
  });
  // TF2: how readily he goes in rather than keeps containing.
  const goInChance = clamp(
    ((fromBehind ? TACKLE_BALANCE.goInBehind : TACKLE_BALANCE.goInFront) +
      TACKLE_BALANCE.goInDanger * danger +
      TACKLE_BALANCE.goInRisk * (riskTaking - 0.5) +
      (TACKLE_BALANCE.goInTackle * (input.defenderStats.tackle - 70)) / 100 +
      (fromBehind ? -TACKLE_BALANCE.awarenessGoInBehind : TACKLE_BALANCE.awarenessGoInFront) *
        awarenessEdge +
      TACKLE_BALANCE.lateChaseGoIn * lateChase +
      // logic.md 8.5 TT1: with Tank Tackle charged he steps in more readily.
      (input.hasTankTackle ? TANK_TACKLE_GO_IN_BONUS : 0)) *
      (1 + (input.roleCommitShare ?? 0)) *
      (input.defenderStats.engagement ?? 1) *
      (inOwnBox && fromBehind ? TACKLE_BALANCE.boxGoInBehindFactor : 1) *
      (1 - restraint * (fromBehind ? DOGSO_BALANCE.lessGoInBehind : DOGSO_BALANCE.lessGoInFront)),
    0.05,
    0.95,
  );
  const defenderQuality = clamp(
    (input.defenderStats.tackle * 0.54 +
      input.defenderStats.balance * 0.14 +
      input.defenderStats.speed * 0.12 +
      input.defenderStats.acceleration * 0.12 +
      input.defenderStats.stamina * 0.08) /
      100,
    0,
    1.25,
  );
  const carrierQuality = clamp(
    (input.carrierStats.dribbling * 0.5 +
      input.carrierStats.balance * 0.22 +
      input.carrierStats.speed * 0.16 +
      input.carrierStats.acceleration * 0.12) /
      100,
    0,
    1.25,
  );
  const distanceQuality = clamp(1 - distanceToBallMeters / SLIDING_REACH_METERS, 0, 1);
  const angleQuality = clamp((approachDot + 1) / 2, 0, 1);
  const speedQuality = clamp(1 - Math.max(0, closingSpeedMetersPerSecond - 7) / 8, 0.25, 1);
  const timingQuality = distanceQuality * 0.5 + angleQuality * 0.3 + speedQuality * 0.2;
  const approachTarget = getContainmentTarget(
    input.carrierPosition,
    input.ballTarget,
    input.defenderPosition,
    {
      carrierVelocity: input.carrierVelocity,
      defenderSpeed: input.defenderStats.speed,
      defenseAwareness: input.defenderStats.defenseAwareness ?? 70,
      // The engine's goal lines: home defends y = 96, away y = 4.
      ownGoal: { x: 50, y: input.defenderSide === "home" ? 96 : 4 },
    },
  );
  const base: Omit<TackleEvaluation, "action" | "reason" | "style"> = {
    approachTarget,
    distanceToCarrierMeters,
    distanceToBallMeters,
    approachDot,
    closingSpeedMetersPerSecond,
    danger,
    defenderQuality,
    carrierQuality,
    timingQuality,
    fromBehind,
    highRiskFromBehind,
    forced: Boolean(input.forceChallenge),
    counterThreat,
    goInChance,
    awarenessEdge,
    lateChase,
    inOwnBox,
    lateness: clamp(input.stepIn?.lateness ?? 0, 0, 1),
    onRelease: Boolean(input.onRelease),
    chanceClarity,
    restraint,
  };

  if (state.phase === "commit" || state.phase === "recovery") {
    return { ...base, action: "hold", reason: "recovering", style: state.style };
  }
  if (input.tick < state.cooldownUntilTick) {
    return { ...base, action: "hold", reason: "cooldown", style: null };
  }

  // logic.md 8.5 TT1: a charged tank closes the last metres in one stride.
  const tankReachBonus = input.hasTankTackle ? TANK_TACKLE_REACH_METERS : 0;
  // A carrier running at the defender closes the gap during the frame.
  const duelReachBonus =
    (input.forceChallenge ? FORCED_CHALLENGE_EXTRA_REACH_METERS : 0) +
    // logic.md 30 BL1: he runs to the carry path before the challenge.
    Math.max(0, input.stepIn?.reachMeters ?? 0);
  const standingReach = STANDING_REACH_METERS + tankReachBonus + duelReachBonus;
  const slidingReach = SLIDING_REACH_METERS + tankReachBonus + duelReachBonus;
  const closestContact = Math.min(distanceToCarrierMeters, distanceToBallMeters);
  if (closestContact > CONTAIN_DISTANCE_METERS) {
    return { ...base, action: "hold", reason: "too_far", style: null };
  }
  if (closestContact > slidingReach) {
    return { ...base, action: "approach", reason: "contain", style: null };
  }
  // TF2 / TF3: a carrier running at him must be contested; a challenge that
  // only comes from being close, or one from behind, is a choice.
  const isOptional = Boolean(input.forceChallenge && input.optionalChallenge);
  const isForcedDuel = Boolean(input.forceChallenge && !input.optionalChallenge);
  const angleRoll = input.angleRoll ?? derivedRoll(input.decisionRoll, 0.37);
  const styleRoll = input.styleRoll ?? derivedRoll(input.decisionRoll, 0.71);
  if (isOptional && angleRoll >= goInChance) {
    return {
      ...base,
      action: "approach",
      reason: fromBehind ? "bad_angle" : "contain",
      style: null,
    };
  }
  if (!input.forceChallenge && fromBehind && angleRoll >= goInChance) {
    return { ...base, action: "approach", reason: "bad_angle", style: null };
  }

  // TF4: standing or sliding. Out of standing reach he slides only as often
  // as the danger justifies, otherwise he keeps closing in.
  const beyondStandingReach = closestContact > standingReach;
  let style: TackleStyle = "standing";
  if (beyondStandingReach) {
    const slideChance =
      danger < TACKLE_BALANCE.slideFromDanger
        ? 0
        : clamp(
            TACKLE_BALANCE.slideBase +
              TACKLE_BALANCE.slideDanger * danger * danger +
              TACKLE_BALANCE.slideRisk * (riskTaking - 0.5) +
              TACKLE_BALANCE.awarenessSlide * awarenessEdge * (danger - 0.5),
            0.01,
            0.85,
          ) *
          (inOwnBox ? TACKLE_BALANCE.boxSlideFactor : 1) *
          (1 - restraint * DOGSO_BALANCE.lessSlide);
    if (styleRoll < slideChance) {
      style = "sliding";
    } else if (!isForcedDuel) {
      return { ...base, action: "approach", reason: "wait_for_touch", style: null };
    }
    // TF3: a carrier running at him closes the gap: he meets him standing.
  } else {
    const reachShare = clamp((distanceToCarrierMeters / standingReach - 0.4) / 0.4, 0, 1);
    const emergencySlideChance =
      danger < TACKLE_BALANCE.slideFromDanger
        ? 0
        : clamp(
            TACKLE_BALANCE.emergencySlidePerDanger *
              (danger - TACKLE_BALANCE.emergencySlideDanger) +
              TACKLE_BALANCE.emergencySlideRisk * (riskTaking - 0.5),
            0,
            TACKLE_BALANCE.emergencySlideMax,
          ) * reachShare;
    if (
      styleRoll <
      emergencySlideChance *
        (inOwnBox ? TACKLE_BALANCE.boxSlideFactor : 1) *
        (1 - restraint * DOGSO_BALANCE.lessSlide)
    ) {
      style = "sliding";
    }
  }
  const commitmentScore =
    clamp(
      TACKLE_BALANCE.commitmentBase +
        defenderQuality * 0.2 -
        carrierQuality * 0.1 +
        timingQuality * 0.26 +
        danger * 0.2 +
        riskTaking * 0.16 +
        (input.hasTankTackle ? 0.08 : 0) -
        (fromBehind ? 0.22 : 0) -
        (style === "sliding" ? 0.12 * (1 - danger) : 0) +
        TACKLE_BALANCE.awarenessCommit * awarenessEdge * (timingQuality - 0.5),
      0.12,
      0.92,
    ) *
    (1 + (input.roleCommitShare ?? 0));

  if (!input.forceChallenge && input.decisionRoll > commitmentScore) {
    return { ...base, action: "approach", reason: "wait_for_touch", style: null };
  }

  return { ...base, action: "commit", reason: "commit", style };
}

export function resolveTackleOutcome(input: TackleResolutionInput): TackleResolution {
  const evaluation = input.evaluation;
  const style = evaluation.style;
  const tackleStat = clamp(input.defenderTackle / 100, 0, 1.2);
  const qualityDelta = evaluation.defenderQuality - evaluation.carrierQuality;
  const excessiveClosingSpeed = clamp((evaluation.closingSpeedMetersPerSecond - 5.5) / 8, 0, 1);
  const sliding = style === "sliding";
  // logic.md 25.22 TF5: from behind is the big risk, more so in a slide.
  const rearPenalty = evaluation.fromBehind
    ? sliding
      ? TACKLE_BALANCE.slidingRearFoul
      : TACKLE_BALANCE.standingRearFoul
    : 0;
  const skillBonus = input.hasTankTackle ? 0.12 : 0;
  const riskTaking = clamp(input.riskTaking, 0, 1);
  // TF5: a clean tackle from the front is rarely a foul; late, from behind,
  // sliding, against a trickier carrier, or reckless raise it; skill lowers it.
  const rawFoulChance = clamp(
    (sliding ? TACKLE_BALANCE.slidingFoulBase : TACKLE_BALANCE.standingFoulBase) +
      rearPenalty +
      excessiveClosingSpeed *
        (sliding ? TACKLE_BALANCE.slidingRushFoul : TACKLE_BALANCE.standingRushFoul) +
      (evaluation.forced ? TACKLE_BALANCE.forcedContactFoul : 0) +
      TACKLE_BALANCE.lateStepInFoul * (evaluation.lateness ?? 0) +
      (evaluation.onRelease ? TACKLE_BALANCE.lateReleaseFoul : 0) +
      Math.max(0, -qualityDelta) * TACKLE_BALANCE.trickyCarrierFoul +
      (riskTaking - 0.5) *
        (sliding ? TACKLE_BALANCE.slidingRiskFoul : TACKLE_BALANCE.standingRiskFoul) +
      (evaluation.inOwnBox
        ? 0
        : getDesperation(evaluation.danger) * TACKLE_BALANCE.dangerFoul +
          TACKLE_BALANCE.lateChaseFoul * (evaluation.lateChase ?? 0)) -
      ((input.defenderTackle - 70) / 100) * TACKLE_BALANCE.tackleSkillFoul -
      TACKLE_BALANCE.awarenessFoul * (evaluation.awarenessEdge ?? 0) -
      (input.hasTankTackle ? 0.045 : 0),
    TACKLE_BALANCE.minFoulChance,
    TACKLE_BALANCE.maxFoulChance,
  );
  // logic.md 16.3 DG5: the red card he would get makes him tackle with care.
  const restraint = clamp(evaluation.restraint ?? 0, 0, 1);
  // A booked player tackles with more care (fewer second yellows); TF12: so
  // does anyone in his own box.
  const foulChance =
    FOUL_RATE *
    rawFoulChance *
    (1 - restraint * DOGSO_BALANCE.lessFoul) *
    (input.currentCard === "yellow" ? TACKLE_BALANCE.bookedFoulFactor : 1) *
    (evaluation.inOwnBox ? TACKLE_BALANCE.boxFoulFactor : 1);
  // Forced duels are even contests decided mostly by the rating gap
  // (plan.md 1.6); a defender choosing his moment keeps the timing edge.
  // TF9: an aware defender meets the ball more cleanly.
  const awarenessSuccess =
    TACKLE_BALANCE.awarenessSuccess * (evaluation.awarenessEdge ?? 0) -
    DOGSO_BALANCE.lessSuccess * restraint;
  // logic.md 25.54 VC4.
  const boxEdge = evaluation.inOwnBox ? OWN_BOX_DUEL_EDGE.tackle : 0;
  const successChance = evaluation.forced
    ? clamp(
        TACKLE_BALANCE.forcedDuelBase +
          boxEdge +
          qualityDelta * TACKLE_BALANCE.forcedDuelQualityWeight +
          skillBonus +
          awarenessSuccess -
          TACKLE_BALANCE.lateStepInSuccess * (evaluation.lateness ?? 0) -
          rearPenalty * 0.32,
        0.15,
        input.hasTankTackle ? 0.88 : 0.8,
      )
    : clamp(
        (style === "sliding" ? 0.46 : 0.55) +
          boxEdge +
          qualityDelta * 0.38 +
          evaluation.timingQuality * 0.25 +
          skillBonus +
          awarenessSuccess -
          rearPenalty * 0.32 -
          excessiveClosingSpeed * 0.1,
        0.12,
        input.hasTankTackle ? 0.91 : 0.84,
      );
  const recoveryTicks =
    style === "sliding"
      ? 5 + (evaluation.fromBehind || excessiveClosingSpeed > 0.5 ? 1 : 0)
      : 2 + (excessiveClosingSpeed > 0.7 ? 1 : 0);
  const cooldownTicks = style === "sliding" ? 8 : 5;
  // logic.md 16.3 DG3–DG4: the card for the chance the foul stops, never
  // lighter than the one the foul itself deserves.
  const withDogsoCard = (card: TackleCard, attemptsBall: boolean): TackleCard => {
    const dogso = getDogsoCard({
      clarity: evaluation.chanceClarity ?? 0,
      inBox: Boolean(evaluation.inOwnBox),
      attemptsBall,
      currentCard: input.currentCard ?? null,
      cardRoll: input.cardRoll,
    });
    return card === "red" || dogso === "red" ? "red" : (card ?? dogso ?? null);
  };

  if (input.foulRoll < foulChance) {
    const severity = clamp(
      (style === "sliding" ? 0.24 : 0.06) +
        rearPenalty * 0.78 +
        (sliding && evaluation.fromBehind ? TACKLE_BALANCE.slidingRearSeverity : 0) +
        excessiveClosingSpeed * 0.28 +
        evaluation.danger * 0.08 +
        TACKLE_BALANCE.lateChaseSeverity * (evaluation.lateChase ?? 0) +
        TACKLE_BALANCE.lateStepInSeverity * (evaluation.lateness ?? 0) -
        tackleStat * 0.08,
      0,
      0.9,
    );
    const directRedChance = clamp(severity - TACKLE_BALANCE.directRedSeverity, 0, 0.3);
    // Most fouls are not booked: ~10–15 % of routine fouls, far more for
    // reckless (fast, sliding, from behind) ones.
    const yellowChance = clamp(
      TACKLE_BALANCE.yellowBase + severity * TACKLE_BALANCE.yellowPerSeverity,
      sliding && evaluation.fromBehind
        ? TACKLE_BALANCE.slidingRearYellow
        : TACKLE_BALANCE.yellowBase,
      0.85,
    );
    const card: TackleCard =
      input.currentCard === "red" ||
      input.cardRoll < directRedChance ||
      (input.currentCard === "yellow" && input.cardRoll < yellowChance)
        ? "red"
        : input.cardRoll < yellowChance
          ? "yellow"
          : null;

    return {
      outcome: "foul",
      style,
      // From behind with the ball out of reach there is no attempt to play it.
      card: withDogsoCard(
        card,
        !(evaluation.fromBehind && evaluation.distanceToBallMeters > STANDING_REACH_METERS),
      ),
      // logic.md 16.4: the spot is where he was caught, not where the ball ran on to.
      target: { x: input.ballPosition.x, y: input.ballPosition.y },
      successChance,
      foulChance,
      recoveryTicks: recoveryTicks + 1,
      cooldownTicks: cooldownTicks + 1,
    };
  }

  if (input.successRoll < successChance) {
    const controlChance = clamp(
      (style === "standing" ? 0.7 : 0.34) +
        qualityDelta * 0.24 +
        tackleStat * 0.08 +
        (input.hasTankTackle ? 0.2 : 0),
      0.18,
      0.94,
    );
    if (input.controlRoll < controlChance) {
      return {
        outcome: "won",
        style,
        card: null,
        target: moveToward(input.ballPosition, input.defenderPosition, 2.2),
        successChance,
        foulChance,
        recoveryTicks,
        cooldownTicks,
      };
    }

    return {
      outcome: "loose_ball",
      style,
      card: null,
      target: getDeflectionTarget(input),
      successChance,
      foulChance,
      recoveryTicks,
      cooldownTicks,
    };
  }

  const ballContactWindow = clamp(
    successChance + (style === "sliding" ? 0.2 : 0.1) + evaluation.timingQuality * 0.08,
    0.2,
    0.9,
  );
  if (input.successRoll < ballContactWindow) {
    return {
      outcome: "loose_ball",
      style,
      card: null,
      target: getDeflectionTarget(input),
      successChance,
      foulChance,
      recoveryTicks,
      cooldownTicks,
    };
  }

  // TF6: beaten on a counter, he may pull the carrier down on purpose.
  const counterThreat = clamp(evaluation.counterThreat ?? 0, 0, 1);
  const tacticalFoulChance =
    counterThreat >= TACKLE_BALANCE.tacticalFoulMinThreat
      ? FOUL_RATE *
        counterThreat *
        (TACKLE_BALANCE.tacticalFoulBase + TACKLE_BALANCE.tacticalFoulRisk * riskTaking) *
        (input.currentCard === "yellow" ? TACKLE_BALANCE.bookedFoulFactor : 1) *
        (evaluation.inOwnBox ? TACKLE_BALANCE.boxTacticalFactor : 1) *
        // DG5: with nobody behind him the pull is a red card, not a yellow.
        (1 - restraint * DOGSO_BALANCE.lessTacticalFoul)
      : 0;
  if (input.controlRoll < tacticalFoulChance) {
    const card: TackleCard =
      input.cardRoll < TACKLE_BALANCE.tacticalFoulYellow
        ? input.currentCard === "yellow" || input.currentCard === "red"
          ? "red"
          : "yellow"
        : input.currentCard === "red"
          ? "red"
          : null;
    return {
      outcome: "foul",
      style,
      card: withDogsoCard(card, false),
      // logic.md 16.4: the spot is where he was caught, not where the ball ran on to.
      target: { x: input.ballPosition.x, y: input.ballPosition.y },
      successChance,
      foulChance: foulChance + tacticalFoulChance,
      recoveryTicks: recoveryTicks + 1,
      cooldownTicks: cooldownTicks + 1,
      tactical: true,
    };
  }

  // logic.md 30 BL4: beaten, he catches the man as he goes past. A chance of
  // its own (the roll left over from the tactical foul), never a certainty.
  const beatenFoulChance =
    FOUL_RATE *
    clamp(
      TACKLE_BALANCE.beatenFoulBase +
        TACKLE_BALANCE.beatenFoulDanger * evaluation.danger +
        TACKLE_BALANCE.beatenFoulRisk * (riskTaking - 0.5) +
        (TACKLE_BALANCE.beatenFoulTackle * (70 - input.defenderTackle)) / 100 -
        TACKLE_BALANCE.beatenFoulAwareness * (evaluation.awarenessEdge ?? 0) +
        Math.max(0, -qualityDelta) * TACKLE_BALANCE.trickyCarrierFoul,
      TACKLE_BALANCE.beatenFoulMin,
      TACKLE_BALANCE.beatenFoulMax,
    ) *
    (input.currentCard === "yellow" ? TACKLE_BALANCE.bookedFoulFactor : 1) *
    (evaluation.inOwnBox ? TACKLE_BALANCE.boxFoulFactor : 1) *
    (1 - restraint * DOGSO_BALANCE.lessFoul);
  const beatenRoll =
    tacticalFoulChance < 1
      ? (input.controlRoll - tacticalFoulChance) / (1 - tacticalFoulChance)
      : 1;
  if (beatenRoll < beatenFoulChance) {
    const yellowChance = clamp(
      TACKLE_BALANCE.beatenFoulYellow + TACKLE_BALANCE.beatenFoulYellowDanger * evaluation.danger,
      0,
      0.85,
    );
    const card: TackleCard =
      input.currentCard === "red"
        ? "red"
        : input.cardRoll < yellowChance
          ? input.currentCard === "yellow"
            ? "red"
            : "yellow"
          : null;
    return {
      outcome: "foul",
      style,
      card: withDogsoCard(card, false),
      // logic.md 16.4: the spot is where he was caught, not where the ball ran on to.
      target: { x: input.ballPosition.x, y: input.ballPosition.y },
      successChance,
      foulChance: foulChance + tacticalFoulChance + beatenFoulChance,
      recoveryTicks: recoveryTicks + 1,
      cooldownTicks: cooldownTicks + 1,
      afterBeaten: true,
    };
  }

  return {
    outcome: "beaten",
    style,
    card: null,
    target: moveToward(input.ballPosition, input.ballTarget, style === "sliding" ? 4.8 : 3.4),
    successChance,
    foulChance,
    recoveryTicks: recoveryTicks + (style === "sliding" ? 2 : 1),
    cooldownTicks: cooldownTicks + 1,
  };
}

/** logic.md 25.32 PA5: how far ahead of the carrier the containment point is led. */
export const CONTAINMENT_LEAD_BALANCE = Object.freeze({
  minLeadUnits: 2,
  maxLeadUnits: 6,
  /** A carrier pushing the ball on runs at least this fast (units/s), even if last beat he stood. */
  minRunSpeed: 4,
  /** A defender's closing speed (units/s) at speed 100, scaled by his speed. */
  closingUnitsPerSecond: 8.5,
  /** Share of the predicted run kept by the least and the most aware defender (PA3). */
  minLeadShare: 0.35,
  maxLeadShare: 0.75,
  /** Step toward his own goal from the led point (units). */
  goalSideUnits: 1,
});

function getContainmentTarget(
  carrierPosition: TacklePoint,
  ballTarget: TacklePoint,
  defenderPosition: TacklePoint,
  lead: {
    carrierVelocity: TacklePoint;
    defenderSpeed: number;
    defenseAwareness: number;
    ownGoal: TacklePoint;
  },
): TacklePoint {
  const balance = CONTAINMENT_LEAD_BALANCE;
  const runDirection = normalizedDirection(carrierPosition, ballTarget, { x: 0, y: 0 });
  const lateralDirection = { x: -runDirection.y, y: runDirection.x };
  const defenderSide = Math.sign(
    (defenderPosition.x - carrierPosition.x) * lateralDirection.x +
      (defenderPosition.y - carrierPosition.y) * lateralDirection.y,
  );
  // PA5: lead the run by the time he needs to get there, read by his awareness.
  const running =
    Math.hypot(ballTarget.x - carrierPosition.x, ballTarget.y - carrierPosition.y) >= 1;
  const runSpeed = Math.max(
    Math.hypot(lead.carrierVelocity.x, lead.carrierVelocity.y),
    running ? balance.minRunSpeed : 0,
  );
  const closing = balance.closingUnitsPerSecond * clamp(lead.defenderSpeed / 100, 0.78, 1.12);
  const gap = Math.hypot(
    carrierPosition.x - defenderPosition.x,
    carrierPosition.y - defenderPosition.y,
  );
  const read = clamp(lead.defenseAwareness / 100, 0, 1);
  const leadUnits = clamp(
    runSpeed *
      (gap / closing) *
      (balance.minLeadShare + (balance.maxLeadShare - balance.minLeadShare) * read),
    balance.minLeadUnits,
    balance.maxLeadUnits,
  );
  const led = {
    x: carrierPosition.x + runDirection.x * leadUnits + lateralDirection.x * defenderSide * 0.75,
    y: carrierPosition.y + runDirection.y * leadUnits + lateralDirection.y * defenderSide * 0.75,
  };
  // PA5: and a step goal-side, so cutting off a run across him keeps him between ball and goal.
  const toGoal = normalizedDirection(led, lead.ownGoal, { x: 0, y: 0 });
  return clampPoint({
    x: led.x + toGoal.x * balance.goalSideUnits,
    y: led.y + toGoal.y * balance.goalSideUnits,
  });
}

function getDeflectionTarget(input: TackleResolutionInput): TacklePoint {
  const travel = normalizedDirection(input.ballPosition, input.ballTarget, { x: 0, y: 1 });
  const lateral = { x: -travel.y, y: travel.x };
  const side = input.deflectionSideRoll < 0.5 ? -1 : 1;
  const power = input.evaluation.style === "sliding" ? 8.5 : 6;
  return {
    x: clamp(input.ballPosition.x + travel.x * 3 + lateral.x * power * side, -4, 104),
    y: clamp(input.ballPosition.y + travel.y * 3 + lateral.y * power * side, -4, 104),
  };
}

function getDefensiveDanger(
  defenderSide: "home" | "away",
  ball: TacklePoint,
  ballTarget: TacklePoint,
): number {
  const ownGoalY = defenderSide === "home" ? 96 : 4;
  const current = Math.abs(ownGoalY - ball.y);
  const projected = Math.abs(ownGoalY - ballTarget.y);
  return clamp(1 - Math.min(current, projected) / 54, 0, 1);
}

function pitchDistanceMeters(left: TacklePoint, right: TacklePoint): number {
  return Math.hypot(((left.x - right.x) / 100) * 68, ((left.y - right.y) / 100) * 105);
}

function velocityToMetersPerSecond(velocity: TacklePoint): TacklePoint {
  return { x: (velocity.x / 100) * 68, y: (velocity.y / 100) * 105 };
}

function normalizedDirection(
  from: TacklePoint,
  to: TacklePoint,
  fallback: TacklePoint,
): TacklePoint {
  return normalizedVector({ x: to.x - from.x, y: to.y - from.y }, fallback);
}

function normalizedVector(vector: TacklePoint, fallback: TacklePoint): TacklePoint {
  const length = Math.hypot(vector.x, vector.y);
  return length > 0.0001 ? { x: vector.x / length, y: vector.y / length } : fallback;
}

/** TF5: 0 up to desperationFromDanger, rising smoothly (squared) to 1 at danger 1. */
function getDesperation(danger: number): number {
  const from = TACKLE_BALANCE.desperationFromDanger;
  const share = clamp((danger - from) / (1 - from), 0, 1);
  return share * share;
}

/** A second roll from one decision roll, for callers that pass only one. */
function derivedRoll(roll: number, salt: number): number {
  const value = Math.sin((roll + salt) * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function moveToward(from: TacklePoint, to: TacklePoint, maxDistance: number): TacklePoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= maxDistance || length <= 0.0001) return { ...to };
  return {
    x: from.x + (dx / length) * maxDistance,
    y: from.y + (dy / length) * maxDistance,
  };
}

function clampPoint(point: TacklePoint): TacklePoint {
  return { x: clamp(point.x, 0, 100), y: clamp(point.y, 0, 100) };
}

function dot(left: TacklePoint, right: TacklePoint): number {
  return left.x * right.x + left.y * right.y;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
