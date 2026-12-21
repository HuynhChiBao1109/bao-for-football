import { toMatchRole } from "./match-roles.util";
import { planRecoverySupport, RECOVERY_SUPPORT_BALANCE } from "./match-midfield.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveKickingPower,
} from "src/modules/player/player-stats.util";
import { KEEPER_CLAIM_BALANCE, KEEPER_SWEEP_BALANCE } from "./match-keeper-claim.util";
import {
  getClearanceBounceKeep,
  getKickedClearanceDurationMs,
  getKickedClearanceSpeed,
  getLoftedReceiveMeeting,
  getRollingReceiveMeeting,
  getSprintMetersPerSecond,
  metersBetween as ballFlightMeters,
  stepAlong,
} from "./match-ball-flight.util";
import { applyPlayStyleShape } from "./match-play-style.util";
import {
  applyKeeperStyleCloseSave,
  applyPlayerStyleShape,
  getKeeperStyleChipExposure,
  getKeeperStyleHoldShift,
  getKeeperStyleRushOut,
  getPlayerStylePressScale,
  getPlayerStyleStaminaScale,
} from "./match-player-style.util";
import { EMatchEvent } from "./enums";
import { getNextFrameId, type MatchHistoryFrame } from "./match-history.util";
import {
  getMisplacedPassChance,
  getMisplacedPassTarget,
  isLoftedPassStyle,
} from "./match-pass-interception.util";
import { getShotRangeMeters } from "./match-shot-range.util";
import { getDefenderCoverage, getOpenGoalFactor } from "./match-keeper-angle.util";
import { getTowardWeakSide, resolveShotFoot } from "./match-foot.util";
import {
  buildEagleEyePassTrajectory,
  ARC_CROSS_BALANCE,
  CRESCENT_SHOT_BALANCE,
  getIronGripCatchChance,
  getIronGripRescueChance,
  DRIBBLE_SKILLS,
  IRON_GRIP_BALANCE,
  SKILL_CHARGE_RULES,
  isCrescentShotSpot,
  isSkillShotWorthIt,
  getSkillDribbleEvadeChance,
  getSkillLabel,
  resolveSkillActivation,
  TrajectoryPoint,
} from "./match-skills.util";
import {
  getTacticalTarget,
  MOVEMENT,
  Player as MovementPlayer,
  PlayerAIState,
  TacticalPhase,
  predictBallIntercept,
  SIM_TICK_SECONDS,
  updatePlayerMovement,
} from "./match-movement.util";
import {
  getRestDefenseLineY,
  getRestPaceGap,
  keepRestDefenderOutOfBox,
} from "./match-attacking-structure.util";
import { evaluateClearance, type ClearanceDecision } from "./match-build-up.util";
import { findEarlierTeammate, rankArrivals } from "./match-ball-race.util";
import {
  buildReboundPath,
  type MatchOutcomeCode,
  resolveBlockedShot,
  resolveClearanceTarget,
  resolveKeeperParry,
  resolveWoodwork,
} from "./match-rebound.util";
import {
  chooseGoalKick,
  chooseThrowIn,
  getRestartRunStep,
  getRunUpMs,
  getRunUpSpot,
  RESTART_BALANCE,
  shouldPlayShortCorner,
} from "./match-restart.util";
import { advanceTackleState, TANK_TACKLE_REACH_UNITS } from "./match-tackle.util";
import {
  type AttackingActionMemory,
  type AttackingAiPlayer,
  type AttackingDecision,
  type AttackingIntent,
  type AttackingPassStyle,
  type AttackingShotStyle,
  type AttackingTactics,
  ATTACKING_AI_BALANCE,
  runAttackingUtilityAi,
} from "./match-attacking-ai.util";
import type {
  AttackingRunDecision,
  RunTimingState as AttackingRunTimingState,
} from "./match-attacking-runs.util";
import {
  applyAttackingWidth,
  assignDeliveryBoxRuns,
  isInPenaltyArea,
} from "./match-tactics-shape.util";
import {
  type DefensiveAiPlayer,
  type DefensiveAssignment,
  type DefensiveAttacker,
  type DefensivePlan,
  type DefensiveState,
  type DefensiveTactics,
  runDefensiveUtilityAi,
} from "./match-defensive-ai.util";
import {
  applyMatchAttackingFlow,
  applyMatchDefensiveFlow,
  getMatchActionDurationMs,
  getMatchMovementDeltaSeconds,
  getMatchMovementIntensity,
  getMatchPassPresentation,
  retargetMatchTrajectory,
  resolveMatchFlow,
  updateMatchStamina,
} from "./match-flow.util";
import type {
  Side,
  MatchStep,
  PossessionTempoKind,
  PassStyle,
  MatchCombination,
  PassTargetIntent,
  ShotType,
  ShotMetadata,
  PlayerMoveIntent,
  PlayerMotion,
  KeeperReactionAction,
  LooseBallState,
  AerialOut,
  PassCredit,
  SetPiecePlayerTarget,
  MatchRestart,
  CornerDeliveryResult,
  MatchRenderPlayer,
  MatchSummary,
  MatchSnapshot,
  MatchNextTickResult,
  InternalLineupPlayer,
  PositionState,
  SprintBurst,
} from "./match-types";
import {
  MATCH_CLOCK_SECONDS,
  TICKS_PER_SECOND,
  DEBUG_TICK_STEP,
  FRAME_DURATION_MS,
  SKILL_FRAME_DURATION_MS,
  SKILL_SHOT_FRAME_DURATION_MS,
  SKILL_PASS_FRAME_DURATION_MS,
  SKILL_DRIBBLE_FRAME_DURATION_MS,
  LIGHTNING_DRIBBLE_FRAME_DURATION_MS,
  SKILL_TACKLE_FRAME_DURATION_MS,
  PASS_FRAME_DURATION_MS,
  SHOT_FRAME_DURATION_MS,
  TACKLE_FRAME_DURATION_MS,
  DEAD_BALL_FRAME_DURATION_MS,
  KEEPER_HOLD_FRAME_DURATION_MS,
  CORNER_DELIVERY_FRAME_DURATION_MS,
  CORNER_FINISH_FRAME_DURATION_MS,
  PENALTY_KICK_FRAME_DURATION_MS,
  QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS,
  QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS,
  HALF_TIME_WHISTLE_DURATION_MS,
  HALF_TIME_TUNNEL_DURATION_MS,
  SECOND_HALF_KICKOFF_DURATION_MS,
  GOAL_CELEBRATION_DURATION_MS,
  KICKOFF_WHISTLE_DURATION_MS,
  SHOT_CADENCE_TICKS,
  TRANSITION_PHASE_TICKS,
  PLAYER_MOVEMENT_TEMPO_MULTIPLIER,
  LOOSE_BALL_CHASE_MULTIPLIER,
  URGENT_SUPPORT_MULTIPLIER,
  FRAMES_PER_ACTION,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  oppositeSide,
  isPenaltyFoul,
  getPlayerPosition,
  findNearestPlayer,
  distance,
  distanceToSegment,
  closestPointOnSegment,
  moveToward,
  pitchDistanceMeters,
  distanceToAttackingGoal,
  normalizeRole,
  attackDirection,
  ownGoalY,
  lerp,
  clamp,
} from "./match-geometry.util";
import {
  getActiveStyleOf,
  getClampedPlayerAiTendency,
  inferPreferredFoot,
  createSkillContext,
  normalizeSkillCharges,
  addSkillCharge,
  addTickSkillCharge,
  consumeSkillCharge,
  resetUsedSkillChargeForSnapshot,
  getChargedSkill,
} from "./match-player.util";
import {
  applySendOffs,
  toInternalLineupPlayer,
  resetLineupsToOwnHalf,
  applyHomeKickoffPair,
  applyAwayKickoffPair,
  selectKickoffPair,
  getSimulationTeamDefensiveTacticsFromPlayers,
  getMovementTeamTactics,
} from "./match-lineup.util";
import {
  getNextMatchClockSecond,
  hasPostChallengeControlProtection,
  getDisplayMatchMinute,
  getDisplayMatchClockSecond,
  getDisplayMatchClock,
  resolveMatchLifecycleAction,
} from "./match-clock.util";
import { cloneMatchSummary, updateMatchSummary, createHighlight } from "./match-stats.util";
import {
  settleBallNearOwner,
  LOOSE_BALL_BALANCE,
  isOutOfPlayBall,
  advanceLooseBall,
  getRollingBallSpeed,
  getLooseBallHeading,
  shouldAttachBallToOwner,
  getBallCarryPosition,
  pathBetween,
  fixedBallPath,
  type BallChaseOrder,
  getLoftedDefenceChase,
  RACE_CHASE_BALANCE,
  toRacePlayers,
  planSnapshotBallRace,
  alignBallPathEndpoint,
  getBallVisualSpeed,
} from "./match-ball.util";
import {
  getKeeperHoldTargets,
  resolveKeeperAerialClaim,
  getKeeperHandling,
  getParryLabel,
  calculateKeeperCatchChance,
  buildKeeperReactionAction,
} from "./match-keeper.util";
import {
  isBehindLastDefender,
  evaluateOffside,
  getOffsideLine,
  checkOffsideOnReceive,
  getOffsideAwareTarget,
  getAttackAwarenessShare,
  applyOnsideDiscipline,
  buildOffsideDebug,
} from "./match-offside.util";
import {
  FREE_KICK_BALANCE,
  selectFreeKickWall,
  getFreeKickWallTargets,
  getFreeKickSetupTargetsForRestart,
  getFreeKickSetupKind,
  getCornerAerialRating,
  getCornerDefensiveAerialRating,
  getCornerKickAttackTargets,
  getPenaltyKickSetupTargets,
  toRestartPlayers,
  getRestartDurationMs,
  getOutOfPlaySetupTargets,
  getRestartPlayTargets,
  assignCornerRoles,
  getSetPieceRunnerCount,
} from "./match-setpiece-setup.util";
import {
  SHOT_CONVERSION_BALANCE,
  getRoleMaxShotDistance,
  chooseShotTarget,
  chooseShotType,
  chooseShotTargetPlan,
  buildShotBallPath,
  carryMissBehindGoalLine,
  isOverTheBar,
  getShotLabel,
  evaluateShotLane,
  evaluateShotAngle,
} from "./match-shot.util";
import {
  getPassBreakFrame,
  getPassFlightScale,
  getLoftedLandingRollSpeed,
  getPassBreakTiming,
  getPasserAccuracy,
  resolveDebugPassInterception,
  LOFTED_OFF_AIM_METERS,
} from "./match-pass-flight.util";
import {
  applyControlledPassError,
  resolveDebugPassingAction,
  getEagleEyeTarget,
  getPassStyleLabel,
  evaluatePassLane,
  evaluateTeammateAvailability,
  evaluateTacticalAdvantage,
  getDebugPassTarget,
  EAGLE_EYE_BALANCE,
  evaluateBallPressure,
} from "./match-pass.util";
import { resolveLooseBallContest, RECEIVE_TOUCH_BALANCE } from "./match-loose-ball.util";
import {
  resolveDebugDefensiveAction,
  getTacklePlayerTargets,
  TAKE_ON_BALANCE,
  evaluateForwardCarrySpace,
  evaluateDribbleDuelContext,
  resolveDribbleSkill,
  getSkillDribbleDuelContext,
  buildSkillDribbleFrame,
  buildDribbleBallPath,
  resolveTakeOnOutcome,
} from "./match-duel.util";

export type {
  PlayerMoveIntent,
  PlayerMotion,
  PlayerFeet,
  SimulationRosterPlayer,
  SimulationTeamInput,
  MatchRenderPlayer,
  MatchTeamSummary,
  MatchGoalScorer,
  MatchSummary,
  MatchSnapshot,
  SimulationEventDraft,
  MatchNextTickResult,
  MatchKickoffLineups,
  SprintBurst,
} from "./match-types";
export {
  MATCH_REAL_DURATION_MS,
  MATCH_CLOCK_SECONDS,
  MATCH_TICK_MS,
  TICKS_PER_SECOND,
  DEBUG_TICK_STEP,
  FRAME_DURATION_MS,
  AUTO_TICK_INTERVAL_MS,
  POST_CHALLENGE_CONTROL_MS,
  FRAMES_PER_ACTION,
} from "./match-constants";
export {
  FORMATION_LAYOUTS,
  prepareMatchKickoffLineups,
  KICKOFF_SHAPE_BALANCE,
  getKickoffShapePosition,
  getSimulationTeamAttackingTactics,
  getSimulationTeamDefensiveTactics,
  applyTeamTacticsToLineup,
} from "./match-lineup.util";
export {
  hasPostChallengeControlProtection,
  shouldFreezeMatchClock,
  END_OF_HALF_BALANCE,
} from "./match-clock.util";
export { resolveMatchPossessionCreditSide } from "./match-stats.util";
export { LOOSE_BALL_BALANCE, shouldAttachBallToOwner } from "./match-ball.util";
export { KEEPER_CATCH_BALANCE } from "./match-keeper.util";
export {
  OFFSIDE_BALANCE,
  ONSIDE_DISCIPLINE_BALANCE,
  getOnsideReadChance,
} from "./match-offside.util";
export { FREE_KICK_BALANCE } from "./match-setpiece-setup.util";
export { SHOT_CONVERSION_BALANCE } from "./match-shot.util";
export { AERIAL_LANDING_BALANCE } from "./match-pass-flight.util";
export { EAGLE_EYE_BALANCE } from "./match-pass.util";
export {
  getHeavyTouchChance,
  RECEIVE_TOUCH_BALANCE,
  resolveReceiveTouch,
  FIRST_TOUCH_BALANCE,
  getFirstTouchPlayChance,
} from "./match-loose-ball.util";
export { TAKE_ON_BALANCE } from "./match-duel.util";

export function generateNextMatchTick(input: {
  /**
   * Frames generated so far, in any order. The latest one must be a full
   * snapshot; older ones may be light history frames (see match-history.util).
   */
  previousTicks: ReadonlyArray<MatchSnapshot | MatchHistoryFrame>;
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  homeTeamId: number | null;
  simulationSeed?: number;
}): MatchNextTickResult | null {
  const previousTicks = [...input.previousTicks].sort(
    (left, right) => left.frameId - right.frameId,
  );
  const latestTick = previousTicks.at(-1) as MatchSnapshot | undefined;
  if (latestTick && !Array.isArray(latestTick.homePlayers)) {
    throw new Error("generateNextMatchTick: the latest previous tick must be a full snapshot");
  }
  // Frame ids are consecutive from 0, so this equals the number of frames so
  // far without requiring the whole history.
  const frameId = getNextFrameId(latestTick ?? null);
  // plan.md 1.1: a player shown a red card in the previous frame leaves the
  // pitch here, so no AI, pressing or contest sees him again.
  const homeLineup = applySendOffs(input.homeLineup.map(toInternalLineupPlayer));
  const awayLineup = applySendOffs(input.awayLineup.map(toInternalLineupPlayer));
  addTickSkillCharge([...homeLineup, ...awayLineup], latestTick ?? null);

  if (!homeLineup.length || !awayLineup.length) {
    return null;
  }

  const { kickoff: fallbackHomeKickoff } = selectKickoffPair(homeLineup, "home");
  const previousPositionState = latestTick
    ? extractPositionState(latestTick)
    : createInitialPositionState(homeLineup, awayLineup);

  if (!latestTick) {
    const { homeKickoff, homeKickoffPartner } = applyHomeKickoffPair(homeLineup);
    const snapshot = buildSnapshot({
      frameId,
      minute: 0,
      second: 0,
      tick: 0,
      matchStep: "first_half_start",
      phase: "first_half",
      homeScore: 0,
      awayScore: 0,
      possession: "home",
      homeLineup,
      awayLineup,
      ballOwner: homeKickoff,
      ball: { x: homeKickoff.x, y: homeKickoff.y },
      ballPath: fixedBallPath(homeKickoff.x, homeKickoff.y),
      highlight: createHighlight(
        EMatchEvent.FIRST_HALF_START,
        "Tick 0: start hiep 1",
        "home",
        homeKickoff.userPlayerId,
        homeKickoffPartner.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: homeKickoff.userPlayerId,
      pressId: null,
      durationMsOverride: KICKOFF_WHISTLE_DURATION_MS,
      positionState: previousPositionState,
    });
    snapshot.highlight.kickoffWhistle = true;

    return {
      snapshot,
      event: {
        event: EMatchEvent.FIRST_HALF_START,
        minute: 0,
        teamId: input.homeTeamId,
        actorPlayerId: homeKickoff.userPlayerId,
        secondaryPlayerId: homeKickoffPartner.userPlayerId,
        payload: { label: snapshot.highlight.label },
      },
    };
  }

  const nextTickValue = latestTick.tick + DEBUG_TICK_STEP;
  const actionTick = nextTickValue + Math.abs(Math.floor(input.simulationSeed ?? 0) % 997);
  const currentCarrierId = Number(latestTick.ball.ownerPlayerId) || null;
  [...homeLineup, ...awayLineup].forEach((player) => {
    player.tackleState = advanceTackleState(player.tackleState, actionTick, currentCarrierId);
  });
  const second = getNextMatchClockSecond(latestTick);
  const minute = getDisplayMatchMinute(second);
  const lifecycleAction =
    latestTick.highlight?.event === EMatchEvent.GOAL ||
    latestTick.highlight?.event === EMatchEvent.GOAL_RESET
      ? null
      : resolveMatchLifecycleAction(latestTick, nextTickValue, second);
  if (lifecycleAction) {
    const isHalfTimeWhistle = lifecycleAction.event === EMatchEvent.FIRST_HALF_END;
    const isHalfTimeTunnel = lifecycleAction.event === EMatchEvent.HALF_TIME_TUNNEL;
    const isSecondHalfStart = lifecycleAction.event === EMatchEvent.SECOND_HALF_START;
    const lifecycleSecond =
      isHalfTimeWhistle || isHalfTimeTunnel || isSecondHalfStart ? MATCH_CLOCK_SECONDS / 2 : second;
    if (isSecondHalfStart) {
      resetLineupsToOwnHalf(homeLineup, awayLineup);
    }
    const allPlayers = [...homeLineup, ...awayLineup];
    const currentOwnerId = Number(
      latestTick.ball.ownerPlayerId ?? latestTick.highlight?.actorPlayerId,
    );
    const currentOwner =
      allPlayers.find((player) => player.userPlayerId === currentOwnerId) ??
      (isSecondHalfStart
        ? (awayLineup.find((player) => player.role !== "GK") ?? awayLineup[0])
        : fallbackHomeKickoff);
    const secondHalfKickoff = isSecondHalfStart ? applyAwayKickoffPair(awayLineup) : null;
    const lifecycleOwner = secondHalfKickoff?.awayKickoff ?? currentOwner;
    const lifecyclePartner = secondHalfKickoff?.awayKickoffPartner ?? null;
    const lifecyclePositionState = previousPositionState;
    const ball = isSecondHalfStart
      ? { x: lifecycleOwner.x, y: lifecycleOwner.y }
      : isHalfTimeTunnel
        ? getTunnelBallSpot()
        : { x: latestTick.ball.x, y: latestTick.ball.y };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second: lifecycleSecond,
      tick: nextTickValue,
      matchStep: lifecycleAction.matchStep,
      phase: lifecycleAction.phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: lifecycleAction.possession ?? latestTick.possession ?? "home",
      homeLineup,
      awayLineup,
      ballOwner: lifecycleOwner,
      ball,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, ball),
      highlight: createHighlight(
        lifecycleAction.event,
        lifecycleAction.label,
        lifecycleAction.possession ?? latestTick.possession ?? "home",
        lifecycleOwner.userPlayerId,
        lifecyclePartner?.userPlayerId ?? null,
        null,
      ),
      activeSkill: null,
      focusId: lifecycleOwner.userPlayerId,
      pressId: null,
      forceLooseBall: isHalfTimeWhistle || isHalfTimeTunnel,
      durationMsOverride: isHalfTimeWhistle
        ? HALF_TIME_WHISTLE_DURATION_MS
        : isHalfTimeTunnel
          ? HALF_TIME_TUNNEL_DURATION_MS
          : isSecondHalfStart
            ? SECOND_HALF_KICKOFF_DURATION_MS
            : undefined,
      positionState: lifecyclePositionState,
    });
    if (isSecondHalfStart) {
      snapshot.durationMs = Math.max(SECOND_HALF_KICKOFF_DURATION_MS, KICKOFF_WHISTLE_DURATION_MS);
      snapshot.highlight.kickoffWhistle = true;
    }

    return {
      snapshot,
      event: {
        event: lifecycleAction.event,
        minute,
        teamId: lifecycleOwner.teamId,
        actorPlayerId: lifecycleOwner.userPlayerId,
        secondaryPlayerId: lifecyclePartner?.userPlayerId ?? null,
        payload: { label: snapshot.highlight.label },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.GOAL) {
    const scoringSide = latestTick.highlight.teamSide ?? latestTick.possession ?? "home";
    const scoringLineup = scoringSide === "home" ? homeLineup : awayLineup;
    const scorer =
      scoringLineup.find((player) => player.userPlayerId === latestTick.highlight?.actorPlayerId) ??
      scoringLineup.find((player) => player.role !== "GK") ??
      scoringLineup[0];
    const celebrationBall = { x: latestTick.ball.x, y: latestTick.ball.y };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "goal_celebration",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: scoringSide,
      homeLineup,
      awayLineup,
      ballOwner: scorer,
      ball: celebrationBall,
      ballPath: fixedBallPath(celebrationBall.x, celebrationBall.y),
      highlight: createHighlight(
        EMatchEvent.GOAL_RESET,
        `Tick ${nextTickValue}: ${scorer.shortName} an mung ban thang`,
        scoringSide,
        scorer.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      focusId: scorer.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      durationMsOverride: GOAL_CELEBRATION_DURATION_MS,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.GOAL_RESET,
        minute,
        teamId: scorer.teamId,
        actorPlayerId: scorer.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          clockFrozen: true,
          goalCelebration: true,
          celebrationDurationMs: GOAL_CELEBRATION_DURATION_MS,
          scoringSide,
          ball: celebrationBall,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.GOAL_RESET) {
    const celebrationSide = latestTick.highlight.teamSide ?? latestTick.possession ?? "home";
    const losingSide: Side =
      latestTick.matchStep === "goal_celebration"
        ? celebrationSide === "home"
          ? "away"
          : "home"
        : (latestTick.possession ?? "home");
    resetLineupsToOwnHalf(homeLineup, awayLineup);
    const kickoffLineup = losingSide === "home" ? homeLineup : awayLineup;
    const { kickoff: kickoffPlayer, partner: kickoffPartner } =
      losingSide === "home"
        ? applyHomeKickoffPair(kickoffLineup)
        : applyAwayKickoffPair(kickoffLineup);
    const kickoffSpot = { x: kickoffPlayer.x, y: kickoffPlayer.y };
    const ball = { x: kickoffPartner.x, y: kickoffPartner.y };
    const kickoffPositionState = createInitialPositionState(
      homeLineup,
      awayLineup,
      losingSide,
      previousPositionState.matchStats,
    );
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: losingSide,
      homeLineup,
      awayLineup,
      ballOwner: kickoffPartner,
      ball,
      ballPath: pathBetween(kickoffSpot, ball),
      highlight: createHighlight(
        EMatchEvent.PASS,
        `Tick ${nextTickValue}: ${losingSide === "home" ? "Home" : "Away"} giao bong lai`,
        losingSide,
        kickoffPlayer.userPlayerId,
        kickoffPartner.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: kickoffPartner.userPlayerId,
      pressId: null,
      durationMsOverride: KICKOFF_WHISTLE_DURATION_MS,
      positionState: kickoffPositionState,
    });
    snapshot.highlight.kickoffWhistle = true;

    return {
      snapshot,
      event: {
        event: EMatchEvent.PASS,
        minute,
        teamId: kickoffPlayer.teamId,
        actorPlayerId: kickoffPlayer.userPlayerId,
        secondaryPlayerId: kickoffPartner.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          kickoffAfterGoal: true,
          kickoffWhistle: true,
          whistleDurationMs: KICKOFF_WHISTLE_DURATION_MS,
          clockFrozen: true,
          from: kickoffSpot,
          to: ball,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.OFFSIDE) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const spot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const quickTaker = findNearestOutfieldPlayer(attackingLineup, spot, previousPositionState);
    const quick = shouldTakeQuickFreeKick({
      possession: freeKickSide,
      spot,
      taker: quickTaker,
      positionState: previousPositionState,
    });
    const taker =
      (quick ? quickTaker : null) ??
      chooseFreeKickTaker(attackingLineup, spot, previousPositionState);
    const wallPlayerIds = quick
      ? []
      : selectFreeKickWall({
          defending: defendingLineup,
          ball: spot,
          possession: freeKickSide,
          previousPositionState,
        }).wallPlayerIds;
    const restart: MatchRestart = {
      kind: "indirect_free_kick",
      source: "offside",
      spot,
      takerPlayerId: taker.userPlayerId,
      wallPlayerIds,
      distanceToGoal: distanceToAttackingGoal(freeKickSide, spot),
      quick,
    };
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: freeKickSide,
      homeLineup,
      awayLineup,
      ballOwner: taker,
      ball: spot,
      ballPath: pathBetween(spot, spot),
      highlight: createHighlight(
        EMatchEvent.FREE_KICK,
        `Tick ${nextTickValue}: ${taker.shortName} ${
          quick ? "da phat nhanh sau loi viet vi" : "chuan bi da phat gian tiep sau loi viet vi"
        }`,
        freeKickSide,
        taker.userPlayerId,
        wallPlayerIds[0] ?? null,
        null,
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: wallPlayerIds[0] ?? null,
      durationMsOverride: getRestartDurationMs(
        getFreeKickSetupKind(restart, freeKickSide),
        setupTargets,
        previousPositionState,
        restart.takerPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
      restart,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.FREE_KICK,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: wallPlayerIds[0] ?? null,
        payload: {
          label: snapshot.highlight.label,
          freeKickSetup: true,
          freeKickKind: restart.kind,
          source: restart.source,
          clockFrozen: true,
          wallCount: wallPlayerIds.length,
          wallPlayerIds,
          distanceToGoal: restart.distanceToGoal,
          quickFreeKick: restart.quick,
          spot,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.FREE_KICK) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const restart: MatchRestart = latestTick.restart ?? {
      kind: "direct_free_kick",
      source: "foul",
      spot: { x: latestTick.ball.x, y: latestTick.ball.y },
      takerPlayerId: latestTick.highlight.actorPlayerId ?? attackingLineup[0].userPlayerId,
      wallPlayerIds: [],
      distanceToGoal: distanceToAttackingGoal(freeKickSide, latestTick.ball),
      quick: false,
    };
    const taker =
      attackingLineup.find((player) => player.userPlayerId === restart.takerPlayerId) ??
      chooseFreeKickTaker(attackingLineup, restart.spot, previousPositionState);
    const freeKick = resolveFreeKickAction({
      taker,
      attacking: attackingLineup,
      defending: defendingLineup,
      ball: restart.spot,
      possession: freeKickSide,
      previousPositionState,
      nextTick: actionTick,
      kind: restart.kind,
      wallPlayerIds: restart.wallPlayerIds,
      minute,
      lead:
        (Number(latestTick.homeScore ?? 0) - Number(latestTick.awayScore ?? 0)) *
        (freeKickSide === "home" ? 1 : -1),
    });
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (freeKick.isGoal && freeKickSide === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (freeKick.isGoal && freeKickSide === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: freeKick.isGoal ? freeKickSide : freeKick.nextPossession,
      homeLineup,
      awayLineup,
      ballOwner: freeKick.nextOwner,
      ball: freeKick.target,
      ballPath: freeKick.ballPath,
      highlight: createHighlight(
        freeKick.event,
        `Tick ${nextTickValue}: ${taker.shortName} ${freeKick.label}`,
        freeKick.highlightSide ?? freeKickSide,
        freeKick.highlightActorId ?? taker.userPlayerId,
        freeKick.highlightActorId ? taker.userPlayerId : freeKick.secondaryPlayerId,
        null,
        {
          outcome: freeKick.outcome,
          ...(freeKick.passStyle ? { passStyle: freeKick.passStyle } : {}),
        },
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: freeKick.wallPlayerIds[0] ?? null,
      keeperAction: freeKick.keeperAction ?? null,
      forceAttachBall: freeKick.forceAttachBall,
      forceLooseBall: freeKick.forceLooseBall,
      loose: freeKick.loose,
      // logic.md 25.13 F16: the receiver of a short free kick waits for the ball.
      passTargetIntent: freeKick.passTargetIntent,
      durationMsOverride:
        freeKick.decision === "shoot"
          ? getMatchActionDurationMs({ kind: "shot", distance: freeKick.distanceToGoal })
          : getMatchActionDurationMs({
              kind: "pass",
              distance: distance(restart.spot, freeKick.target),
              // F17: crosses hang in the air; a short ball is a ground pass.
              style: freeKick.passStyle ?? "cross",
            }),
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: freeKick.event,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: freeKick.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          freeKick: true,
          freeKickKind: restart.kind,
          source: restart.source,
          freeKickDecision: freeKick.decision,
          wallCount: freeKick.wallPlayerIds.length,
          wallPlayerIds: freeKick.wallPlayerIds,
          distanceToGoal: freeKick.distanceToGoal,
          quickFreeKick: restart.quick,
          from: restart.spot,
          to: freeKick.target,
          isGoal: freeKick.isGoal,
          homeScore,
          awayScore,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.PENALTY) {
    const penaltySide = latestTick.possession ?? "home";
    const attackingLineup = penaltySide === "home" ? homeLineup : awayLineup;
    const defendingLineup = penaltySide === "home" ? awayLineup : homeLineup;
    const taker =
      attackingLineup.find(
        (player) => player.userPlayerId === latestTick.highlight?.actorPlayerId,
      ) ??
      choosePenaltyTaker(attackingLineup) ??
      attackingLineup[0];
    const penalty = resolvePenaltyKickAction({
      taker,
      defending: defendingLineup,
      possession: penaltySide,
      nextTick: actionTick,
    });
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (penalty.isGoal && penaltySide === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (penalty.isGoal && penaltySide === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: penalty.nextPossession,
      homeLineup,
      awayLineup,
      ballOwner: penalty.nextOwner,
      ball: penalty.target,
      ballPath: penalty.ballPath,
      highlight: createHighlight(
        penalty.event,
        `Tick ${nextTickValue}: ${taker.shortName} ${penalty.label}`,
        penalty.highlightSide,
        taker.userPlayerId,
        penalty.secondaryPlayerId,
        null,
        { outcome: penalty.outcome },
      ),
      activeSkill: null,
      focusId: taker.userPlayerId,
      pressId: penalty.keeper.userPlayerId,
      keeperAction: penalty.keeperAction,
      forceAttachBall: penalty.forceAttachBall,
      loose: { source: "shot", side: penaltySide },
      durationMsOverride: PENALTY_KICK_FRAME_DURATION_MS,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: penalty.event,
        minute,
        teamId: taker.teamId,
        actorPlayerId: taker.userPlayerId,
        secondaryPlayerId: penalty.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          penaltyKick: true,
          from: getPenaltySpot(penaltySide),
          to: penalty.target,
          isGoal: penalty.isGoal,
          homeScore,
          awayScore,
        },
      },
    };
  }

  if (latestTick.highlight?.event === EMatchEvent.FOUL) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    const taker =
      attackingLineup.find(
        (player) => player.userPlayerId === latestTick.highlight?.actorPlayerId,
      ) ??
      findNearestPlayer(attackingLineup, latestTick.ball, (player) => player.role !== "GK") ??
      attackingLineup[0];

    if (isPenaltyFoul(freeKickSide, latestTick.ball)) {
      const penaltySpot = getPenaltySpot(freeKickSide);
      const penaltyTaker = choosePenaltyTaker(attackingLineup) ?? taker;
      const keeper = defendingLineup.find((player) => player.role === "GK") ?? defendingLineup[0];
      const penaltyTargets = getPenaltyKickSetupTargets({
        attacking: attackingLineup,
        defending: defendingLineup,
        possession: freeKickSide,
        spot: penaltySpot,
        takerId: penaltyTaker.userPlayerId,
        keeperId: keeper.userPlayerId,
        positionState: previousPositionState,
      });
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: freeKickSide,
        homeLineup,
        awayLineup,
        ballOwner: penaltyTaker,
        ball: penaltySpot,
        ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, penaltySpot),
        highlight: createHighlight(
          EMatchEvent.PENALTY,
          `Tick ${nextTickValue}: ${penaltyTaker.shortName} dung truoc cham penalty`,
          freeKickSide,
          penaltyTaker.userPlayerId,
          keeper.userPlayerId,
          null,
        ),
        activeSkill: null,
        focusId: penaltyTaker.userPlayerId,
        pressId: keeper.userPlayerId,
        durationMsOverride: getRestartDurationMs(
          "penalty",
          penaltyTargets,
          previousPositionState,
          penaltyTaker.userPlayerId,
        ),
        setPieceTargetsOverride: penaltyTargets,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: EMatchEvent.PENALTY,
          minute,
          teamId: penaltyTaker.teamId,
          actorPlayerId: penaltyTaker.userPlayerId,
          secondaryPlayerId: keeper.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            penaltySetup: true,
            foulSpot: { x: latestTick.ball.x, y: latestTick.ball.y },
            penaltySpot,
          },
        },
      };
    }

    const spot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const quickTaker =
      findNearestOutfieldPlayer(attackingLineup, spot, previousPositionState) ?? taker;
    const quick = shouldTakeQuickFreeKick({
      possession: freeKickSide,
      spot,
      taker: quickTaker,
      positionState: previousPositionState,
    });
    const freeKickTaker =
      (quick ? quickTaker : null) ??
      chooseFreeKickTaker(attackingLineup, spot, previousPositionState) ??
      taker;
    const wallPlayerIds = quick
      ? []
      : selectFreeKickWall({
          defending: defendingLineup,
          ball: spot,
          possession: freeKickSide,
          previousPositionState,
        }).wallPlayerIds;
    const restart: MatchRestart = {
      kind: "direct_free_kick",
      source: "foul",
      spot,
      takerPlayerId: freeKickTaker.userPlayerId,
      wallPlayerIds,
      distanceToGoal: distanceToAttackingGoal(freeKickSide, spot),
      quick,
    };
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: freeKickSide,
      homeLineup,
      awayLineup,
      ballOwner: freeKickTaker,
      ball: spot,
      ballPath: pathBetween(spot, spot),
      highlight: createHighlight(
        EMatchEvent.FREE_KICK,
        `Tick ${nextTickValue}: ${freeKickTaker.shortName} ${
          quick ? "thuc hien da phat nhanh" : "chuan bi da phat truc tiep"
        }`,
        freeKickSide,
        freeKickTaker.userPlayerId,
        wallPlayerIds[0] ?? null,
        null,
      ),
      activeSkill: null,
      focusId: freeKickTaker.userPlayerId,
      pressId: wallPlayerIds[0] ?? null,
      durationMsOverride: getRestartDurationMs(
        getFreeKickSetupKind(restart, freeKickSide),
        setupTargets,
        previousPositionState,
        restart.takerPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
      restart,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.FREE_KICK,
        minute,
        teamId: freeKickTaker.teamId,
        actorPlayerId: freeKickTaker.userPlayerId,
        secondaryPlayerId: wallPlayerIds[0] ?? null,
        payload: {
          label: snapshot.highlight.label,
          freeKickSetup: true,
          freeKickKind: restart.kind,
          source: restart.source,
          clockFrozen: true,
          wallCount: wallPlayerIds.length,
          wallPlayerIds,
          distanceToGoal: restart.distanceToGoal,
          quickFreeKick: restart.quick,
          spot,
        },
      },
    };
  }

  if (isOutOfPlayRestartEvent(latestTick.highlight?.event ?? null)) {
    const restart = resolveOutOfPlayRestart({
      latestTick,
      homeLineup,
      awayLineup,
      previousPositionState,
      nextTick: actionTick,
    });
    const restartSpot = { x: latestTick.ball.x, y: latestTick.ball.y };
    const attacking = restart.possession === "home" ? homeLineup : awayLineup;
    const defending = restart.possession === "home" ? awayLineup : homeLineup;
    const presentation = getMatchPassPresentation({
      from: restartSpot,
      intendedTarget: restart.target,
      style: restart.passStyle,
      frames: FRAMES_PER_ACTION,
      curveSign: ((actionTick + restart.taker.userPlayerId) % 2) * 2 - 1,
      // logic.md 25.23 BF10–BF11: a goal kick hangs; the taker's kick shifts it.
      isKeeper: normalizeRole(restart.taker.role) === "GK",
      flightScale: getPassFlightScale(restart.taker, actionTick),
    });
    // logic.md 8.2 AC6: the specialist's corner is an Arc Cross when his bar is full.
    const cornerArcCross =
      restart.isCornerCross && getChargedSkill(restart.taker, "cross") === EPlayerSkill.ARC_CROSS;
    if (cornerArcCross) consumeSkillCharge(restart.taker, EPlayerSkill.ARC_CROSS);
    const restartPath = restart.isCornerCross
      ? buildCornerCrossPath({
          from: restartSpot,
          to: restart.target,
          possession: restart.possession,
          nextTick: actionTick,
        })
      : presentation.trajectory;
    // A throw or a goal kick can be cut out or won in the air like any other
    // pass; a corner cross is resolved by its own aerial duel.
    const restartAerialOut: AerialOut = {};
    const interception = restart.isCornerCross
      ? null
      : resolveDebugPassInterception({
          actor: restart.taker,
          receiver: restart.receiver,
          defending,
          previousPositionState,
          ball: restartSpot,
          ballTarget: restart.target,
          passStyle: restart.passStyle,
          nextTick: actionTick,
          aerialOut: restartAerialOut,
        });
    const passBreak = interception?.outcome === "P2" ? null : interception;
    // logic.md 25.21: a long goal kick or throw comes down in an aerial duel too.
    const restartAerial = passBreak ? null : (restartAerialOut.drop ?? null);
    // logic.md 25.23 BF1: the ball flies in at the delivery's pace and off him at its own.
    const restartBreakTiming = passBreak
      ? getPassBreakTiming({
          passBreak,
          passOrigin: restartSpot,
          ballPath: restartPath,
          passDurationMs: restart.isCornerCross
            ? CORNER_DELIVERY_FRAME_DURATION_MS
            : presentation.durationMs,
        })
      : null;
    const setPieceTargetsOverride = restart.isCornerCross
      ? getCornerKickAttackTargets({
          attacking,
          defending,
          possession: restart.possession,
          ball: restartSpot,
          target: restart.target,
          takerId: restart.taker.userPlayerId,
          receiverId: restart.receiver.userPlayerId,
          positionState: previousPositionState,
        })
      : restart.deadBallEvent === EMatchEvent.GOAL_KICK
        ? undefined
        : getRestartPlayTargets({
            event: restart.deadBallEvent,
            attacking,
            defending,
            possession: restart.possession,
            spot: restartSpot,
            takerId: restart.taker.userPlayerId,
            receiverId: restart.receiver.userPlayerId,
            positionState: previousPositionState,
          });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: restart.possession,
      homeLineup,
      awayLineup,
      ballOwner: restart.receiver,
      ball: restart.target,
      ballPath: restartPath,
      highlight: createHighlight(
        restart.event,
        `Tick ${nextTickValue}: ${
          cornerArcCross
            ? restart.label.replace(" treo bong", ` dung ${getSkillLabel(EPlayerSkill.ARC_CROSS)} treo bong`)
            : restart.label
        }`,
        restart.possession,
        restart.taker.userPlayerId,
        restart.receiver.userPlayerId,
        cornerArcCross ? EPlayerSkill.ARC_CROSS : null,
        { passStyle: restart.passStyle, outcome: restart.outcome },
      ),
      activeSkill: null,
      focusId: restart.receiver.userPlayerId,
      pressId: null,
      loose: {
        source: "pass",
        side: restart.possession,
        ...(restartAerial ? { aerialDrop: restartAerial } : {}),
      },
      setPieceTargetsOverride,
      // AD13: a long goal kick or throw is read and attacked like any lofted ball.
      aerialChase: passBreak
        ? undefined
        : getLoftedDefenceChase({
            plan: restartAerialOut.defence,
            landing: restart.target,
            flightSeconds: restartAerialOut.flightSeconds ?? presentation.durationMs / 1000,
            receiverId: restartAerial ? restart.receiver.userPlayerId : null,
          }),
      ...(passBreak
        ? {
            ...getPassBreakFrame({
              passBreak,
              possession: restart.possession,
              passer: restart.taker,
              passOrigin: restartSpot,
              ballPath: restartPath,
              timing: restartBreakTiming,
            }),
            highlight: createHighlight(
              EMatchEvent.INTERCEPTION,
              `Tick ${nextTickValue}: ${passBreak.defender.shortName} ${passBreak.label}`,
              passBreak.defender.side,
              passBreak.defender.userPlayerId,
              restart.taker.userPlayerId,
              null,
              { outcome: passBreak.outcome },
            ),
          }
        : {}),
      durationMsOverride:
        restartBreakTiming?.durationMs ??
        (restart.isCornerCross ? CORNER_DELIVERY_FRAME_DURATION_MS : presentation.durationMs),
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: passBreak ? EMatchEvent.INTERCEPTION : restart.event,
        minute,
        teamId: passBreak?.defender.teamId ?? restart.taker.teamId,
        actorPlayerId: passBreak?.defender.userPlayerId ?? restart.taker.userPlayerId,
        secondaryPlayerId: passBreak
          ? restart.taker.userPlayerId
          : restart.receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          restart: true,
          restartEvent: restart.deadBallEvent,
          restartVariant: restart.variant,
          outcome: passBreak?.outcome ?? restart.outcome,
          passStyle: restart.passStyle,
          from: restartSpot,
          to: passBreak?.target ?? restart.target,
        },
      },
    };
  }

  const cornerDelivery = resolveCornerDeliveryResult({
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    nextTick: actionTick,
  });
  if (cornerDelivery) {
    const isCornerKeeperSave = cornerDelivery.event === EMatchEvent.GOALKEEPER_SAVE;
    const cornerAttackingSide: Side = cornerDelivery.actor.side === "home" ? "away" : "home";
    const homeScore =
      Number(latestTick.homeScore ?? 0) +
      (cornerDelivery.isGoal && cornerDelivery.possession === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) +
      (cornerDelivery.isGoal && cornerDelivery.possession === "away" ? 1 : 0);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore,
      awayScore,
      possession: cornerDelivery.possession,
      homeLineup,
      awayLineup,
      ballOwner: cornerDelivery.nextOwner,
      ball: cornerDelivery.target,
      ballPath: cornerDelivery.ballPath,
      highlight: createHighlight(
        cornerDelivery.event,
        `Tick ${nextTickValue}: ${cornerDelivery.label}`,
        // A keeper save is still the attacking side's shot: credit it to them,
        // with the header taker as actor, like open-play saves (plan.md 1.3).
        isCornerKeeperSave ? cornerAttackingSide : cornerDelivery.possession,
        isCornerKeeperSave ? cornerDelivery.secondaryPlayerId : cornerDelivery.actor.userPlayerId,
        isCornerKeeperSave ? cornerDelivery.actor.userPlayerId : cornerDelivery.secondaryPlayerId,
        null,
        { outcome: cornerDelivery.outcome },
      ),
      activeSkill: null,
      focusId: cornerDelivery.actor.userPlayerId,
      pressId: cornerDelivery.secondaryPlayerId,
      keeperAction: cornerDelivery.keeperAction,
      forceLooseBall: cornerDelivery.forceLooseBall,
      loose: cornerDelivery.loose,
      forceAttachBall: cornerDelivery.forceAttachBall,
      durationMsOverride: cornerDelivery.durationMsOverride,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: cornerDelivery.event,
        minute,
        teamId: cornerDelivery.actor.teamId,
        actorPlayerId: cornerDelivery.actor.userPlayerId,
        secondaryPlayerId: cornerDelivery.secondaryPlayerId,
        payload: {
          label: snapshot.highlight.label,
          cornerDelivery: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: cornerDelivery.target,
          isGoal: cornerDelivery.isGoal,
          homeScore,
          awayScore,
          ...cornerDelivery.payload,
        },
      },
    };
  }

  const keeperCollected =
    latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE ||
    latestTick.highlight?.outcome === "G4" ||
    latestTick.highlight?.outcome === "G5";
  if (keeperCollected && latestTick.ball.ownerPlayerId != null) {
    const keeper = [...homeLineup, ...awayLineup].find(
      (player) =>
        player.userPlayerId === Number(latestTick.ball.ownerPlayerId) &&
        normalizeRole(player.role) === "GK",
    );

    if (keeper) {
      const keeperPosition = previousPositionState.players.get(keeper.userPlayerId) ?? {
        x: latestTick.ball.x,
        y: latestTick.ball.y,
      };
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: keeper.side,
        homeLineup,
        awayLineup,
        ballOwner: keeper,
        ball: { x: latestTick.ball.x, y: latestTick.ball.y },
        ballPath: fixedBallPath(latestTick.ball.x, latestTick.ball.y),
        highlight: createHighlight(
          EMatchEvent.DRIBBLE,
          `Tick ${nextTickValue}: ${keeper.shortName} om bong va quan sat`,
          keeper.side,
          keeper.userPlayerId,
          null,
          null,
        ),
        activeSkill: null,
        focusId: keeper.userPlayerId,
        pressId: null,
        keeperAction: {
          playerId: keeper.userPlayerId,
          state: "KEEPER_HOLD",
          target: keeperPosition,
          outcome: "hold",
        },
        forceAttachBall: true,
        durationMsOverride: KEEPER_HOLD_FRAME_DURATION_MS,
        setPieceTargetsOverride: getKeeperHoldTargets({
          keeper,
          lineup: keeper.side === "home" ? homeLineup : awayLineup,
          opponents: keeper.side === "home" ? awayLineup : homeLineup,
          ball: { x: latestTick.ball.x, y: latestTick.ball.y },
          positionState: previousPositionState,
        }),
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: EMatchEvent.DRIBBLE,
          minute,
          teamId: keeper.teamId,
          actorPlayerId: keeper.userPlayerId,
          secondaryPlayerId: null,
          payload: {
            label: snapshot.highlight.label,
            goalkeeperHold: true,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: { x: snapshot.ball.x, y: snapshot.ball.y },
          },
        },
      };
    }
  }

  const outOfPlay = resolveOutOfPlayEvent({
    latestTick,
    homeLineup,
    awayLineup,
    positionState: previousPositionState,
  });
  if (outOfPlay) {
    const setupTargets = getOutOfPlaySetupTargets({
      event: outOfPlay.event,
      attacking: outOfPlay.restartSide === "home" ? homeLineup : awayLineup,
      defending: outOfPlay.restartSide === "home" ? awayLineup : homeLineup,
      possession: outOfPlay.restartSide,
      spot: outOfPlay.spot,
      takerId: outOfPlay.taker.userPlayerId,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: outOfPlay.restartSide,
      homeLineup,
      awayLineup,
      ballOwner: outOfPlay.taker,
      ball: outOfPlay.spot,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, outOfPlay.spot),
      highlight: createHighlight(
        outOfPlay.event,
        `Tick ${nextTickValue}: ${outOfPlay.label}`,
        outOfPlay.restartSide,
        outOfPlay.taker.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      focusId: outOfPlay.taker.userPlayerId,
      pressId: null,
      durationMsOverride: getRestartDurationMs(
        outOfPlay.event === EMatchEvent.CORNER_KICK
          ? "corner"
          : outOfPlay.event === EMatchEvent.THROW_IN
            ? "throw_in"
            : "goal_kick",
        setupTargets,
        previousPositionState,
        outOfPlay.taker.userPlayerId,
      ),
      setPieceTargetsOverride: setupTargets,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: outOfPlay.event,
        minute,
        teamId: outOfPlay.taker.teamId,
        actorPlayerId: outOfPlay.taker.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          outOfPlay: true,
          restartSide: outOfPlay.restartSide,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: outOfPlay.spot,
        },
      },
    };
  }

  const looseBallContest = resolveLooseBallContest({
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    nextTick: actionTick,
  });
  if (looseBallContest?.winner && looseBallContest.playsFirstTime) {
    // S4 / C2: a rebound in front of goal is hit or cleared without a first
    // touch. The decision code below runs as if he already had the ball.
    const firstTime = generateNextMatchTick({
      ...input,
      previousTicks: [
        ...previousTicks.slice(0, -1),
        {
          ...latestTick,
          possession: looseBallContest.winner.side,
          ball: {
            ...latestTick.ball,
            ...looseBallContest.ball,
            ownerPlayerId: looseBallContest.winner.userPlayerId,
            lastTouchSide: looseBallContest.winner.side,
            loose: null,
          },
          highlight: { ...latestTick.highlight, outcome: looseBallContest.outcome },
        },
      ],
    });
    // logic.md 25.21 AD4: say that the header came out of an aerial duel.
    const aerialNote = looseBallContest.label;
    if (firstTime && aerialNote) {
      const label = firstTime.snapshot.highlight.label.replace(
        /^(Tick \d+: )/,
        `$1${aerialNote}, `,
      );
      firstTime.snapshot.highlight.label = label;
      if (firstTime.event.payload && typeof firstTime.event.payload === "object") {
        (firstTime.event.payload as { label?: string }).label = label;
      }
    }
    return firstTime;
  }
  if (looseBallContest?.foul) {
    // AD6: a push or a hold in the duel: free kick (or penalty) for the other side.
    const { offender, fouled } = looseBallContest.foul;
    const spot = { x: clamp(looseBallContest.ball.x, 3, 97), y: clamp(looseBallContest.ball.y, 3, 97) };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: fouled.side,
      homeLineup,
      awayLineup,
      ballOwner: fouled,
      ball: spot,
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, spot),
      highlight: createHighlight(
        EMatchEvent.FOUL,
        `Tick ${nextTickValue}: ${looseBallContest.label ?? `${offender.shortName} pham loi voi ${fouled.shortName}`}`,
        fouled.side,
        fouled.userPlayerId,
        offender.userPlayerId,
        null,
      ),
      activeSkill: null,
      focusId: fouled.userPlayerId,
      pressId: offender.userPlayerId,
      forceLooseBall: true,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.FOUL,
        minute,
        teamId: fouled.teamId,
        actorPlayerId: fouled.userPlayerId,
        secondaryPlayerId: offender.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          foulByPlayerId: offender.userPlayerId,
          fouledPlayerId: fouled.userPlayerId,
          freeKickSide: fouled.side,
          aerialDuel: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: spot,
        },
      },
    };
  }
  if (looseBallContest) {
    const { winner, rival, loose } = looseBallContest;
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    if (winner) {
      const isKeeper = normalizeRole(winner.role) === "GK";
      const isRecoveryByOpponent = winner.side !== (latestTick.possession ?? winner.side);
      const isIntendedReceiver =
        winner.userPlayerId === Number(latestTick.highlight?.secondaryPlayerId);
      const controlledEvent = isRecoveryByOpponent ? EMatchEvent.INTERCEPTION : EMatchEvent.DRIBBLE;
      const label = looseBallContest.label
        ? looseBallContest.label
        : isKeeper
        ? `${winner.shortName} lao ra om bong`
        : loose.source !== "pass"
          ? `${winner.shortName} gianh duoc bong bat ra`
          : winner.side !== loose.side
            ? `${winner.shortName} lao vao cuop bong`
            : isIntendedReceiver
              ? `${winner.shortName} nhan bong`
              : `${winner.shortName} toi bong truoc dong doi`;
      // A pass counts as completed when it is played; here only the cases that
      // turn out differently are corrected.
      const passCredit: PassCredit =
        loose.source === "pass" && loose.passPending && winner.side === loose.side
          ? { side: loose.side, attempted: 0, completed: 1 }
          : loose.source === "pass" && !loose.passPending && winner.side !== loose.side
            ? { side: loose.side, attempted: 0, completed: -1 }
            : { side: winner.side, attempted: 0, completed: 0 };
      // logic.md 25.23 BF5: he runs onto a lofted pass where it has run on to;
      // the ball is never pulled back to his feet.
      const landedPassStyle = latestTick.highlight?.passStyle;
      const isLoftedLanding =
        latestTick.highlight?.event === EMatchEvent.PASS &&
        landedPassStyle != null &&
        isLoftedPassStyle(landedPassStyle);
      const receiverPosition = getPlayerPosition(previousPositionState, winner);
      const receiverSpeed = getSprintMetersPerSecond(winner.raw.stats.speed);
      const ballHeading = getLooseBallHeading(latestTick);
      const loftedMeeting =
        ballHeading && (latestTick.ball.loose?.rollSpeed != null || isLoftedLanding) && !isKeeper
          ? getLoftedReceiveMeeting({
              passOrigin: { x: from.x - ballHeading.x, y: from.y - ballHeading.y },
              landing: from,
              receiver: receiverPosition,
              receiverSpeed,
              bounceSpeed: latestTick.ball.loose?.rollSpeed ?? 0,
            })
          : null;
      // logic.md 25.37 LB1–LB2: any other ball, rolling or still, he goes to; it
      // keeps its own direction and never comes back to him.
      const rollingMeeting = loftedMeeting
        ? null
        : getRollingReceiveMeeting({
            ball: from,
            heading: ballHeading,
            ballSpeed: getRollingBallSpeed(latestTick),
            receiver: receiverPosition,
            receiverSpeed,
          });
      // He takes it before it crosses a line (the contest gave it to him in play).
      const meetingPoint = loftedMeeting?.ball ?? rollingMeeting?.ball ?? null;
      const meetingBall = meetingPoint
        ? { x: clamp(meetingPoint.x, 4.6, 95.4), y: clamp(meetingPoint.y, 4.6, 95.4) }
        : null;
      // LB3: the first touch (25.25) starts where he meets the ball, and keeps
      // it in play (the lines are at 4.2 / 95.8).
      const touchOffset = looseBallContest.touchOffset;
      const receivedBall = meetingBall
        ? touchOffset
          ? {
              x: clamp(meetingBall.x + touchOffset.x, 4.6, 95.4),
              y: clamp(meetingBall.y + touchOffset.y, 4.6, 95.4),
            }
          : meetingBall
        : looseBallContest.ball;
      const touchMeters = meetingBall ? ballFlightMeters(meetingBall, receivedBall) : 0;
      const receiveMeeting = meetingBall
        ? {
            // He follows his touch, a step behind the ball; with no touch he stands at it.
            receiverAt:
              touchMeters > 0.05
                ? stepAlong(receivedBall, meetingBall, Math.min(0.55, touchMeters))
                : (loftedMeeting?.receiverAt ??
                  stepAlong(
                    meetingBall,
                    receiverPosition,
                    Math.min(0.55, ballFlightMeters(meetingBall, receiverPosition)),
                  )),
            durationMs:
              loftedMeeting?.durationMs ??
              clamp(
                Math.round(
                  ((rollingMeeting?.runSeconds ?? 0) + touchMeters / receiverSpeed) * 1000 + 50,
                ),
                400,
                1_000,
              ),
          }
        : null;
      // LB4: the ball reaches him first, then goes where he touches it.
      const meetShare = receiveMeeting
        ? clamp(
            ballFlightMeters(receiverPosition, meetingBall!) /
              receiverSpeed /
              Math.max(0.2, receiveMeeting.durationMs / 1000),
            0.15,
            0.9,
          )
        : 0;
      const receivedBallPath =
        receiveMeeting && meetingBall
          ? buildReboundPath({
              incoming: [from],
              contact: meetingBall,
              target: receivedBall,
              frames: FRAMES_PER_ACTION,
              contactShare: meetShare,
            })
          : pathBetween(from, receivedBall);
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: winner.side,
        homeLineup,
        awayLineup,
        ballOwner: winner,
        ball: receivedBall,
        ballPath: receivedBallPath,
        ...(receiveMeeting
          ? {
              durationMsOverride: receiveMeeting.durationMs,
              setPieceTargetsOverride: new Map<number, SetPiecePlayerTarget>([
                [
                  winner.userPlayerId,
                  {
                    target: receiveMeeting.receiverAt,
                    intent: "run",
                    aiState: isKeeper ? "KEEPER_CATCH" : "RECEIVE_PASS",
                    exact: true,
                  },
                ],
              ]),
            }
          : {}),
        highlight: createHighlight(
          controlledEvent,
          `Tick ${nextTickValue}: ${label}`,
          winner.side,
          winner.userPlayerId,
          rival?.userPlayerId ?? null,
          // logic.md 8.5 TT2.
          looseBallContest.skill ?? null,
          {
            ...(winner.side === loose.side && loose.source === "pass"
              ? {
                  passStyle: latestTick.highlight?.passStyle,
                  combination: latestTick.highlight?.combination ?? null,
                }
              : {}),
            outcome: isKeeper ? "G5" : looseBallContest.outcome,
          },
        ),
        activeSkill: null,
        focusId: winner.userPlayerId,
        pressId: rival?.userPlayerId ?? null,
        collectsLooseBall: !receiveMeeting,
        passCredit,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: controlledEvent,
          minute,
          teamId: winner.teamId,
          actorPlayerId: winner.userPlayerId,
          secondaryPlayerId: rival?.userPlayerId ?? null,
          payload: {
            label: snapshot.highlight.label,
            looseBallRecovery: true,
            outcome: snapshot.highlight.outcome,
            looseBallSource: loose.source,
            contestedByPlayerId: rival?.userPlayerId ?? null,
            from,
            to: looseBallContest.ball,
            recoveredPossession: winner.side,
          },
        },
      };
    }

    const nearest = rival ?? homeLineup[0];
    const looseLabel = looseBallContest.label
      ? looseBallContest.label
      : looseBallContest.outcome === "P10"
        ? `${nearest.shortName} khong che loi, bong bat ra`
        : looseBallContest.outcome === "B8"
          ? `${nearest.shortName} tranh chap, bong lai bat ra`
          : loose.source === "shot"
            ? `bong bat ra truoc khung thanh, ${nearest.shortName} lao vao`
            : loose.source === "clearance"
              ? `${nearest.shortName} duoi theo bong pha len`
              : `${nearest.shortName} lao vao bong khong chu`;
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: latestTick.possession ?? nearest.side,
      homeLineup,
      awayLineup,
      ballOwner: nearest,
      ball: looseBallContest.ball,
      ballPath: pathBetween(from, looseBallContest.ball),
      highlight: createHighlight(
        EMatchEvent.TACKLE,
        `Tick ${nextTickValue}: ${looseLabel}`,
        latestTick.possession ?? nearest.side,
        nearest.userPlayerId,
        null,
        // logic.md 8.5 TT2.
        looseBallContest.skill ?? null,
        { outcome: looseBallContest.outcome },
      ),
      activeSkill: null,
      focusId: nearest.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      loose: looseBallContest.loose,
      lastTouchSide: looseBallContest.lastTouchSide,
      // AD16: a header away travels at a header's pace, and the pass was lost.
      passCredit: looseBallContest.passCredit,
      durationMsOverride: looseBallContest.durationMs ?? LOOSE_BALL_BALANCE.raceFrameDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.TACKLE,
        minute,
        teamId: nearest.teamId,
        actorPlayerId: nearest.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          looseBallContest: true,
          outcome: looseBallContest.outcome,
          looseBallSource: looseBallContest.loose.source,
          sourceEvent: looseBallContest.sourceEvent,
          from,
          to: looseBallContest.ball,
        },
      },
    };
  }

  const latestOwnerId = Number(
    latestTick.ball.ownerPlayerId ?? latestTick.highlight?.secondaryPlayerId,
  );
  const latestOwner = [...homeLineup, ...awayLineup].find(
    (player) => player.userPlayerId === latestOwnerId,
  );
  const possession = latestOwner?.side ?? latestTick.possession ?? "home";
  const attacking = possession === "home" ? homeLineup : awayLineup;
  const defending = possession === "home" ? awayLineup : homeLineup;
  const actor =
    (latestOwner?.side === possession ? latestOwner : null) ??
    findNearestPlayer(
      attacking,
      latestTick.ball,
      (player) => player.role !== "GK",
      previousPositionState,
    ) ??
    attacking[0];
  const phase = latestTick.phase === "second_half" ? "second_half" : "first_half";
  const activeCombination = getActiveMatchCombination(latestTick, actor, nextTickValue);
  const preActionDefensivePlan = resolveDefensiveUtilityPlan({
    attacking,
    defending,
    carrier: actor,
    ball: latestTick.ball,
    ballVelocity: { x: 0, y: 0 },
    ballOwnerId: actor.userPlayerId,
    intendedReceiverId: null,
    isLoose: false,
    possession,
    previousPossession: previousPositionState.possession ?? possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    tick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    positionState: previousPositionState,
  });
  const previousAttackingDecision = latestTick.tactical?.attackingDecision;
  const isBallInHands =
    normalizeRole(actor.role) === "GK" && latestTick.highlight?.event === EMatchEvent.DRIBBLE
      ? [...homeLineup, ...awayLineup].some(
          (player) =>
            player.userPlayerId === actor.userPlayerId &&
            previousPositionState.players.get(player.userPlayerId)?.aiState === "KEEPER_HOLD",
        )
      : false;
  // Frames replayed by the first-time branch above keep the event of the ball
  // that reached him; a controlled reception is a DRIBBLE / INTERCEPTION frame.
  const isFirstTouch =
    (latestTick.highlight?.outcome === "B7" || latestTick.highlight?.outcome === "B8") &&
    latestTick.highlight.event !== EMatchEvent.DRIBBLE &&
    latestTick.highlight.event !== EMatchEvent.INTERCEPTION;
  const attackingDecision = resolveAttackingUtilityDecision({
    actor,
    attacking,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    nextTick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    lastPassStyle: latestTick.highlight?.passStyle,
    activeCombination,
    actionMemory:
      previousAttackingDecision?.actorPlayerId === actor.userPlayerId
        ? previousAttackingDecision.actionMemory
        : null,
    previousPasserId: latestTick.ball.lastPasserId ?? null,
    previousConnectorId:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          intent.midfieldDuty === "connector" &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      )?.playerId ?? null,
    previousPasserMove:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          Boolean(intent.passAndMove) &&
          intent.playerId === latestTick.ball.lastPasserId &&
          intent.expiresAtTick >= actionTick &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      ) ?? null,
    previousPass: latestTick.ball.lastPass ?? null,
    isBallInHands,
    isFirstTouch,
    isSkillAssist:
      isFirstTouch &&
      latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE &&
      distanceToAttackingGoal(possession, latestTick.ball) <= EAGLE_EYE_BALANCE.maxGoalMeters,
  });
  const clearance = resolveClearanceAction({
    actor,
    decision: attackingDecision,
    isBallInHands,
    isFirstTouchAfterScramble: isFirstTouch && latestTick.highlight?.event !== EMatchEvent.PASS,
    ball: latestTick.ball,
    minute,
    lead:
      (Number(latestTick.homeScore ?? 0) - Number(latestTick.awayScore ?? 0)) *
      (possession === "home" ? 1 : -1),
    nextTick: actionTick,
  });
  if (clearance) {
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    const presentation = getMatchPassPresentation({
      from,
      intendedTarget: clearance.target,
      style: "long",
      frames: FRAMES_PER_ACTION,
      curveSign: ((actionTick + actor.userPlayerId) % 2) * 2 - 1,
    });
    // logic.md 25.23 BF3 / BF6: it flies at its own speed and runs on after landing.
    const clearanceMeters = ballFlightMeters(from, clearance.target);
    const clearanceRollSpeed =
      clearance.speed *
      getClearanceBounceKeep(createDeterministicSkillRandom(actionTick * 53 + 3, actor.userPlayerId));
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession,
      homeLineup,
      awayLineup,
      ballOwner: actor,
      ball: clearance.target,
      ballPath: presentation.trajectory,
      highlight: createHighlight(
        EMatchEvent.PASS,
        `Tick ${nextTickValue}: ${actor.shortName} ${clearance.label}`,
        possession,
        actor.userPlayerId,
        null,
        null,
        { outcome: clearance.code },
      ),
      activeSkill: null,
      focusId: actor.userPlayerId,
      pressId: preActionDefensivePlan.primaryPresserId,
      forceLooseBall: true,
      loose: { source: "clearance", side: possession, rollSpeed: clearanceRollSpeed },
      lastTouchSide: possession,
      passCredit: { side: possession, attempted: 0, completed: 0 },
      committedIds: [actor.userPlayerId],
      durationMsOverride: getKickedClearanceDurationMs(clearanceMeters, clearance.speed),
      attackingDecision,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.PASS,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          clearance: true,
          outcome: clearance.code,
          result: clearance.result,
          from,
          to: clearance.target,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }
  const tempoDecision = toPossessionTempoDecision({
    decision: attackingDecision,
    actor,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    preferredPressDefenderId: preActionDefensivePlan.primaryPresserId,
  });
  const shotAction =
    attackingDecision.selected.kind === "shoot"
      ? resolveDebugShotAction(
          {
            shooter: actor,
            attacking,
            defending,
            possession,
            ball: latestTick.ball,
            previousPositionState,
            nextTick: actionTick,
            latestEvent: latestTick.highlight?.event ?? null,
            forcedShotStyle: attackingDecision.selected.shotStyle,
            forcedExpectedGoal: attackingDecision.selected.shot?.expectedGoalValue,
          },
          true,
        )
      : null;

  if (shotAction) {
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (shotAction.isGoal && possession === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (shotAction.isGoal && possession === "away" ? 1 : 0);
    const keeper = shotAction.keeper;
    const blocker = shotAction.blocker;
    const nextOwner = shotAction.isGoal ? actor : (blocker?.player ?? keeper);
    const shotTargets =
      mergeAttackingTargets(
        attackingDecision.intentions,
        getCarrierActionTargets(attackingDecision, actor),
      ) ?? new Map<number, SetPiecePlayerTarget>();
    if (blocker) {
      // He lunges into the line of the shot.
      shotTargets.set(blocker.player.userPlayerId, {
        target: blocker.contact,
        intent: "press",
        aiState: "PRESS_BALL",
      });
    }
    consumeSkillCharge(actor, shotAction.skill);
    // logic.md 8.5 IG6: the keeper's Iron Grip is spent once he goes for it.
    consumeSkillCharge(keeper, shotAction.keeperSkill ?? null);
    const ironGripSave = Boolean(shotAction.keeperSkill) && !shotAction.isGoal;
    // logic.md 25.38 WF2 / WF3: say when he set it onto his strong foot, or had to use the other.
    // Said first, so it reads right whatever follows (miss, save, block).
    const footNote =
      shotAction.shotMetadata?.strikingFoot === "weak"
        ? "dung chan khong thuan, "
        : shotAction.shotMetadata?.footShift
          ? "chinh bong sang chan thuan, "
          : "";
    const shotLabel = shotAction.skillLabel
      ? `dung ${shotAction.skillLabel}`
      : `${footNote}${shotAction.label}`;
    const keeperSkillLabel = shotAction.keeperSkill
      ? ironGripSave
        ? `, ${keeper.shortName} dung ${getSkillLabel(shotAction.keeperSkill)} cuu thua`
        : `, ${getSkillLabel(shotAction.keeperSkill)} cua ${keeper.shortName} khong can noi`
      : "";
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore,
      awayScore,
      possession: shotAction.isGoal ? possession : possession === "home" ? "away" : "home",
      homeLineup,
      awayLineup,
      ballOwner: nextOwner,
      ball: shotAction.target,
      ballPath: shotAction.ballPath,
      highlight: createHighlight(
        shotAction.event,
        `Tick ${nextTickValue}: ${actor.shortName} ${shotLabel}${keeperSkillLabel}`,
        possession,
        actor.userPlayerId,
        (blocker?.player ?? keeper).userPlayerId,
        ironGripSave ? shotAction.keeperSkill! : shotAction.skill,
        { outcome: shotAction.outcome },
      ),
      activeSkill: shotAction.skill,
      focusId: actor.userPlayerId,
      pressId: keeper.userPlayerId,
      keeperAction: shotAction.keeperAction,
      forceLooseBall:
        Boolean(shotAction.forceLooseBall) ||
        (shotAction.event === EMatchEvent.GOALKEEPER_SAVE &&
          shotAction.shotMetadata.goalkeeperAction === "parry"),
      forceAttachBall: shotAction.forceAttachBall,
      durationMsOverride: shotAction.durationMsOverride,
      setPieceTargetsOverride: shotTargets,
      loose: { source: "shot", side: possession },
      committedIds: blocker ? [blocker.player.userPlayerId] : [],
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: shotAction.event,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: keeper.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: shotAction.target,
          ballPath: shotAction.ballPath,
          shotQuality: shotAction.shotQuality,
          distanceToGoal: shotAction.distanceToGoal,
          isGoal: shotAction.isGoal,
          outcome: shotAction.outcome ?? null,
          shotMetadata: shotAction.shotMetadata,
          shotStyle: attackingDecision.selected.shotStyle ?? null,
          attackingDecision: serializeAttackingDecision(attackingDecision),
          goalkeeperAction: shotAction.shotMetadata.goalkeeperAction,
          goalkeeperTarget: shotAction.shotMetadata.goalkeeperTarget,
          skill: shotAction.skill,
          skillLabel: shotAction.skillLabel,
          homeScore,
          awayScore,
        },
      },
    };
  }

  // plan.md 1.6: a presser tight on a passer sometimes gets to the ball (or
  // fouls) before the release. A beaten challenge lets the pass go normally.
  const releaseChallenge = (() => {
    const presser = tempoDecision.pressDefender;
    if (tempoDecision.kind !== "pass" || !presser) return null;
    if (hasPostChallengeControlProtection(previousTicks, actor.userPlayerId)) return null;
    const presserPosition = getPlayerPosition(previousPositionState, presser);
    if (distance(presserPosition, latestTick.ball) > TAKE_ON_BALANCE.releaseChallengeDistanceUnits) {
      return null;
    }
    const roll = createDeterministicSkillRandom(
      actionTick * 7 + 5,
      actor.userPlayerId * 31 + presser.userPlayerId,
    )();
    if (roll >= TAKE_ON_BALANCE.releaseChallengeChance) return null;
    const decision = resolveDebugDefensiveAction({
      defender: presser,
      actor,
      ball: latestTick.ball,
      ballTarget: tempoDecision.ballTarget,
      previousPositionState,
      nextTick: actionTick,
      forceChallenge: true,
      // logic.md 25.22 TF2: tight on the passer, he may still just contain.
      optionalChallenge: true,
      defending,
    });
    return decision && decision.outcome !== "beaten" ? decision : null;
  })();

  if (tempoDecision.kind !== "pass" || releaseChallenge) {
    const dribbleDuel = evaluateDribbleDuelContext({
      actor,
      defending,
      ball: latestTick.ball,
      target: tempoDecision.ballTarget,
      possession,
      previousPositionState,
      pressDefender: tempoDecision.pressDefender,
    });
    // plan.md 1.6: a take-on, or a carry straight into a facing defender at
    // close range, is a real duel. The facing defender must contest it; the
    // tackle model decides won / beaten / loose ball / foul.
    const duelDefender = dribbleDuel.defender;
    const duelDefenderPosition = duelDefender
      ? getPlayerPosition(previousPositionState, duelDefender)
      : null;
    const forceChallenge = Boolean(
      duelDefender &&
        duelDefenderPosition &&
        distance(duelDefenderPosition, latestTick.ball) <= TAKE_ON_BALANCE.duelDistanceUnits &&
        (attackingDecision.selected.kind === "dribble" ||
          (attackingDecision.selected.kind === "carry_ball" &&
            (duelDefenderPosition.y - latestTick.ball.y) * attackDirection(possession) >= -1)),
    );
    // A ready dribble skill fires in a take-on or in a forced duel (plan.md 1.2).
    const dribbleSkill =
      attackingDecision.selected.kind === "dribble" || forceChallenge
        ? resolveDribbleSkill(actor, {
            canUseSkill: dribbleDuel.canUseSkill,
          })
        : // logic.md 8.2 LD1: Lightning also bursts past a close defender on a carry.
          attackingDecision.selected.kind === "carry_ball" &&
            dribbleDuel.canUseSkill &&
            getChargedSkill(actor, "dribble") === EPlayerSkill.LIGHTNING_DRIBBLE
          ? EPlayerSkill.LIGHTNING_DRIBBLE
          : null;
    // logic.md 8.2 SK3: every take-on or forced duel builds the dribble skills up.
    if (!dribbleSkill && (attackingDecision.selected.kind === "dribble" || forceChallenge)) {
      for (const skill of DRIBBLE_SKILLS) {
        addSkillCharge(actor, skill, SKILL_CHARGE_RULES.takeOnCharge);
      }
    }
    const takeOn = resolveTakeOnOutcome({
      actor,
      defender: dribbleDuel.defender,
      skill: dribbleSkill,
      duel: dribbleDuel,
      random: createDeterministicSkillRandom(actionTick + 3, actor.userPlayerId),
    });
    // logic.md 8.3 DS8: an easy duel (defender far, wrong-footed or getting
    // up) lets almost anyone through; the skill's own roll decides the rest.
    const skillDuel =
      dribbleSkill && dribbleDuel.defender
        ? getSkillDribbleDuelContext({
            actor,
            defender: dribbleDuel.defender,
            ball: latestTick.ball,
            positionState: previousPositionState,
          })
        : null;
    // P(success) = p + (1 − p) · ease (applySkillDribbleEase).
    const skillTakeOnSuccess = Boolean(
      dribbleSkill &&
        (takeOn.success ||
          createDeterministicSkillRandom(actionTick + 29, actor.userPlayerId)() <
            (skillDuel?.ease ?? 0)),
    );
    const magicEvadeRoll =
      ((actionTick * 13 +
        actor.userPlayerId * 5 +
        (tempoDecision.pressDefender?.userPlayerId ?? 0)) %
        100) /
      100;
    // DS6: the beaten defender cannot tackle in this frame; a second presser
    // may still try, more often against a weaker dribbler.
    const skillPresser = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const magicEvadesPressure = Boolean(
      dribbleSkill &&
        skillTakeOnSuccess &&
        (skillPresser == null ||
          skillPresser.userPlayerId === dribbleDuel.defender?.userPlayerId ||
          magicEvadeRoll <
            getSkillDribbleEvadeChance({
              skill: dribbleSkill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
              carrier: actor.raw.stats,
              presser: skillPresser.raw.stats,
            })),
    );
    const hasProtectedControl = hasPostChallengeControlProtection(
      previousTicks,
      actor.userPlayerId,
    );
    // A presser already at the carrier (any angle) also has to make a
    // challenge; challenges from behind carry the higher foul risk.
    const presserPosition = tempoDecision.pressDefender
      ? getPlayerPosition(previousPositionState, tempoDecision.pressDefender)
      : null;
    // logic.md 8.5 TT1: a charged tank closes the last metres in one stride.
    const presserTankReady =
      tempoDecision.pressDefender != null &&
      getChargedSkill(tempoDecision.pressDefender, "tackle") === EPlayerSkill.TANK_TACKLE;
    const presserChallenge = Boolean(
      !forceChallenge &&
        presserPosition &&
        distance(presserPosition, latestTick.ball) <=
          TAKE_ON_BALANCE.presserDuelDistanceUnits +
            (presserTankReady ? TANK_TACKLE_REACH_UNITS : 0),
    );
    const challenger = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const tackleDecision = releaseChallenge
      ? releaseChallenge
      : challenger != null && !magicEvadesPressure && !hasProtectedControl
        ? resolveDebugDefensiveAction({
            defender: challenger,
            actor,
            ball: latestTick.ball,
            ballTarget: tempoDecision.ballTarget,
            previousPositionState,
            nextTick: actionTick,
            forceChallenge: forceChallenge || presserChallenge,
            // TF2 / TF3: a take-on must be contested; a presser who is only
            // close may contain instead.
            optionalChallenge: !forceChallenge && presserChallenge,
            defending,
          })
        : null;

    if (tackleDecision) {
      const tackleDurationMs = getMatchActionDurationMs({
        kind: "tackle",
        distance: tackleDecision.distanceToCarrierMeters,
        hasSkill: tackleDecision.skill != null,
      });
      const tacklePlayerTargets = getTacklePlayerTargets({
        defender: challenger,
        actor,
        ball: latestTick.ball,
        positionState: previousPositionState,
        resolution: tackleDecision,
        // logic.md 25.35 DR5: a take-on that beats him ends behind him.
        takeOnTarget:
          attackingDecision.selected.kind === "dribble" && !dribbleSkill
            ? attackingDecision.selected.target
            : undefined,
      });
      if (tackleDecision.isFoul) {
        const snapshot = buildSnapshot({
          frameId,
          minute,
          second,
          tick: nextTickValue,
          matchStep: "play",
          phase,
          homeScore: Number(latestTick.homeScore ?? 0),
          awayScore: Number(latestTick.awayScore ?? 0),
          possession,
          homeLineup,
          awayLineup,
          ballOwner: actor,
          ball: tackleDecision.target,
          ballPath: pathBetween(
            { x: latestTick.ball.x, y: latestTick.ball.y },
            tackleDecision.target,
          ),
          highlight: createHighlight(
            EMatchEvent.FOUL,
            `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label} voi ${actor.shortName}`,
            possession,
            actor.userPlayerId,
            challenger.userPlayerId,
            null,
          ),
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: challenger.userPlayerId,
          durationMsOverride: tackleDurationMs,
          forceLooseBall: true,
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });

        return {
          snapshot,
          event: {
            event: EMatchEvent.FOUL,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              foulByPlayerId: challenger.userPlayerId,
              fouledPlayerId: actor.userPlayerId,
              freeKickSide: possession,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: tackleDecision.target,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              card: tackleDecision.card,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      if (tackleDecision.outcome === "beaten") {
        const snapshot = buildSnapshot({
          frameId,
          minute,
          second,
          tick: nextTickValue,
          matchStep: "play",
          phase,
          homeScore: Number(latestTick.homeScore ?? 0),
          awayScore: Number(latestTick.awayScore ?? 0),
          possession,
          homeLineup,
          awayLineup,
          ballOwner: actor,
          ball: tackleDecision.target,
          ballPath: pathBetween(
            { x: latestTick.ball.x, y: latestTick.ball.y },
            tackleDecision.target,
          ),
          highlight: createHighlight(
            EMatchEvent.DRIBBLE,
            `Tick ${nextTickValue}: ${actor.shortName} vuot qua pha ${
              tackleDecision.style === "sliding" ? "xoac bong" : "tac bong"
            } cua ${challenger.shortName}`,
            possession,
            actor.userPlayerId,
            challenger.userPlayerId,
            null,
          ),
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: null,
          durationMsOverride: tackleDurationMs,
          forceAttachBall: true,
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });

        return {
          snapshot,
          event: {
            event: EMatchEvent.DRIBBLE,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: tackleDecision.target,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              defenderRecoveryUntilTick:
                challenger.tackleState?.recoveryUntilTick ?? null,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      const newPossession: Side = possession === "home" ? "away" : "home";
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase,
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: newPossession,
        homeLineup,
        awayLineup,
        ballOwner: challenger,
        ball: tackleDecision.target,
        ballPath: pathBetween(
          { x: latestTick.ball.x, y: latestTick.ball.y },
          tackleDecision.target,
        ),
        highlight: createHighlight(
          tackleDecision.event,
          `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label}`,
          newPossession,
          challenger.userPlayerId,
          actor.userPlayerId,
          tackleDecision.skill ?? null,
        ),
        activeSkill: tackleDecision.skill ?? null,
        focusId: challenger.userPlayerId,
        pressId: actor.userPlayerId,
        durationMsOverride: tackleDurationMs,
        forceLooseBall: tackleDecision.outcome === "loose_ball",
        forceAttachBall: tackleDecision.outcome === "won",
        setPieceTargetsOverride: tacklePlayerTargets,
        committedIds: [...tacklePlayerTargets.keys()],
        attackingDecision,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: tackleDecision.event,
          minute,
          teamId: challenger.teamId,
          actorPlayerId: challenger.userPlayerId,
          secondaryPlayerId: actor.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: tackleDecision.target,
            recoveredPossession: newPossession,
            skill: tackleDecision.skill ?? null,
            skillLabel: tackleDecision.skillLabel ?? null,
            isDeflection: tackleDecision.outcome === "loose_ball",
            tackleStyle: tackleDecision.style,
            tackleOutcome: tackleDecision.outcome,
            distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
            ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
            approachDot: tackleDecision.approachDot,
            closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
            successChance: tackleDecision.successChance,
            foulChance: tackleDecision.foulChance,
            attackingDecision: serializeAttackingDecision(attackingDecision),
          },
        },
      };
    }

    // DS1: the "skill past the man" frame only for a take-on that worked; a
    // failed one the defender could not reach is an ordinary carry (charge kept).
    const skill = skillTakeOnSuccess ? dribbleSkill : null;
    const skillDribble = skill
      ? buildSkillDribbleFrame({
          skill: skill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
          actor,
          defender: dribbleDuel.defender,
          possession,
          ball: latestTick.ball,
          aim: tempoDecision.ballTarget,
          positionState: previousPositionState,
          ease: skillDuel?.ease ?? 0,
          actionTick,
        })
      : null;
    const dribbleTarget = skillDribble?.move.end ?? tempoDecision.ballTarget;
    // logic.md 25.35 DR6: a take-on at a defender in range who cannot go in
    // this frame is settled by the dribble roll; won, he is gone past (DR5).
    const uncontestedTakeOnTargets =
      !dribbleSkill &&
      attackingDecision.selected.kind === "dribble" &&
      forceChallenge &&
      duelDefender &&
      takeOn.success
        ? getTacklePlayerTargets({
            defender: duelDefender,
            actor,
            ball: latestTick.ball,
            positionState: previousPositionState,
            resolution: { outcome: "beaten", style: "standing", target: dribbleTarget },
            takeOnTarget: attackingDecision.selected.target,
          })
        : null;
    const ballPath = skillDribble
      ? skillDribble.ballPath
      : buildDribbleBallPath({
          skill,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: dribbleTarget,
          random: createDeterministicSkillRandom(actionTick, actor.userPlayerId),
        });
    const carryDurationMs = getMatchActionDurationMs({
      kind: "carry",
      distance: distance({ x: latestTick.ball.x, y: latestTick.ball.y }, dribbleTarget),
      hasSkill: skill != null,
    });
    consumeSkillCharge(actor, skill);
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession,
      homeLineup,
      awayLineup,
      ballOwner: actor,
      ball: dribbleTarget,
      ballPath,
      highlight: createHighlight(
        skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        `Tick ${nextTickValue}: ${actor.shortName} ${
          skill
            ? `dung ${getSkillLabel(skill)} ${
                dribbleDuel.isOneOnMany ? "vuot vong vay" : "qua nguoi"
              }`
            : tempoDecision.label
        }`,
        possession,
        actor.userPlayerId,
        dribbleDuel.defender?.userPlayerId ?? null,
        skill,
      ),
      activeSkill: skill,
      focusId: actor.userPlayerId,
      pressId:
        dribbleDuel.defender?.userPlayerId ?? tempoDecision.pressDefender?.userPlayerId ?? null,
      setPieceTargetsOverride: mergeAttackingTargets(
        attackingDecision.intentions,
        skillDribble?.targets ??
          uncontestedTakeOnTargets ??
          getCarrierActionTargets(attackingDecision, actor),
      ),
      attackingDecision,
      durationMsOverride: carryDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: dribbleDuel.defender?.userPlayerId ?? null,
        payload: {
          label: snapshot.highlight.label,
          action: dribbleDuel.canUseSkill ? "take_on" : tempoDecision.kind,
          success: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: dribbleTarget,
          skill,
          skillLabel: skill ? getSkillLabel(skill) : null,
          dribbleChance: takeOn.chance,
          skillEase: skillDuel?.ease ?? null,
          skillCleanness: skillDribble?.cleanness ?? null,
          duelType: dribbleDuel.isOneOnMany ? "1-n" : dribbleDuel.canUseSkill ? "1-1" : "carry",
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const passDecision = resolveDebugPassingAction({
    lineup: attacking,
    defending,
    actor,
    previousPositionState,
    ball: latestTick.ball,
    tick: latestTick.tick,
    nextTick: actionTick,
    possession,
    preferProgressive:
      countConsecutivePossessionTicks(previousTicks, possession) <=
      Math.max(5, Math.round(4 * TICKS_PER_SECOND)),
    preferredReceiverIds: activeCombination
      ? getCombinationReceiverPriority(activeCombination)
      : undefined,
    forcedPassStyle: activeCombination ? "one_two" : undefined,
    forcedSelection:
      attackingDecision.selected.kind === "pass" && attackingDecision.selected.receiverId != null
        ? {
            receiverId: attackingDecision.selected.receiverId,
            passStyle: attackingDecision.selected.passStyle ?? "short",
            target: applyControlledPassError({
              target: attackingDecision.selected.target,
              decision: attackingDecision,
              nextTick: actionTick,
              playerId: actor.userPlayerId,
            }),
            estimatedCompletion:
              (attackingDecision.selected.pass?.completionProbability ?? 0.5) *
              (1 - attackingDecision.selected.executionError * 0.24),
            runTiming: attackingDecision.selected.runTiming,
          }
        : undefined,
  });
  const {
    receiver,
    ballTarget,
    pressDefender,
    passStyle,
    targetIntent: passTargetIntent,
    skill: passSkill,
    skillLabel: passSkillLabel,
    selectionPhase: passSelectionPhase,
    estimatedCompletion: passEstimatedCompletion,
    offside,
    offsideSnapshot,
    triangleRunner,
  } = passDecision;
  const passOrigin = { x: latestTick.ball.x, y: latestTick.ball.y };
  const passPresentation = getMatchPassPresentation({
    from: passOrigin,
    intendedTarget: ballTarget,
    style: passStyle,
    frames: FRAMES_PER_ACTION,
    curveSign: ((actionTick + actor.userPlayerId + receiver.userPlayerId) % 2) * 2 - 1,
    hasSkill: passSkill != null,
    // logic.md 25.23 BF10–BF11: a lofted ball's time in the air.
    isKeeper: normalizeRole(actor.role) === "GK",
    flightScale: getPassFlightScale(actor, actionTick),
  });
  const intendedPassBallPath =
    passSkill === EPlayerSkill.EAGLE_EYE
      ? buildEagleEyePassTrajectory(
          passOrigin.x,
          passOrigin.y,
          ballTarget.x,
          ballTarget.y,
          possession,
          FRAMES_PER_ACTION,
        )
      : passPresentation.trajectory;
  const defensiveAction = passDecision.interception;
  const offsideReceive = checkOffsideOnReceive(receiver, offsideSnapshot);

  if (offsideReceive.offsideCalledOnReceive) {
    // logic.md 8.5 AC5: the cross was played; its charge is spent.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
    const newPossession: Side = possession === "home" ? "away" : "home";
    const freeKickTaker =
      pressDefender ??
      findNearestPlayer(defending, ballTarget, (player) => player.role !== "GK") ??
      defending[0];
    const receiverPositionAtPass =
      offsideSnapshot?.receiverPositionAtPass ?? getPlayerPosition(previousPositionState, receiver);
    const offsideSpot = {
      x: clamp(receiverPositionAtPass.x, 6, 94),
      y: clamp(receiverPositionAtPass.y, 6, 94),
    };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: newPossession,
      homeLineup,
      awayLineup,
      ballOwner: freeKickTaker,
      ball: offsideSpot,
      ballPath: retargetMatchTrajectory(intendedPassBallPath, offsideSpot),
      highlight: createHighlight(
        EMatchEvent.OFFSIDE,
        `Tick ${nextTickValue}: ${receiver.shortName} viet vi khi nhan ${getPassStyleLabel(passStyle)}`,
        newPossession,
        freeKickTaker.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      durationMsOverride: passPresentation.durationMs,
      focusId: freeKickTaker.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.OFFSIDE,
        minute,
        teamId: freeKickTaker.teamId,
        actorPlayerId: freeKickTaker.userPlayerId,
        secondaryPlayerId: receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          reason: "offside",
          offenderPlayerId: receiver.userPlayerId,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          lineY: offside.lineY,
          offsideSnapshot,
          receiverWasOffsideAtPass: offsideReceive.receiverWasOffsideAtPass,
          passWasLegal: false,
          offsideCalledOnReceive: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: offsideSpot,
          recoveredPossession: newPossession,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const interceptor = defensiveAction?.defender ?? null;
  if (defensiveAction && interceptor) {
    // logic.md 25.23 BF1: in at the pass's pace, off him at its own.
    const breakTiming = getPassBreakTiming({
      passBreak: defensiveAction,
      passOrigin,
      ballPath: intendedPassBallPath,
      passDurationMs: passPresentation.durationMs,
    });
    const breakFrame = getPassBreakFrame({
      passBreak: defensiveAction,
      possession,
      passer: actor,
      passOrigin,
      ballPath: intendedPassBallPath,
      timing: breakTiming,
    });
    // logic.md 8.5 AC5: an Arc Cross the defence still wins was played all the
    // same: the charge is spent and the label says so.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
    const crossSkillNote =
      passSkill === EPlayerSkill.ARC_CROSS
        ? `${actor.shortName} dung ${passSkillLabel}, `
        : "";
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      homeLineup,
      awayLineup,
      ...breakFrame,
      highlight: createHighlight(
        EMatchEvent.INTERCEPTION,
        `Tick ${nextTickValue}: ${crossSkillNote}${interceptor.shortName} ${defensiveAction.label}`,
        interceptor.side,
        interceptor.userPlayerId,
        actor.userPlayerId,
        // logic.md 8.2 IG7: the keeper's Iron Grip claim shows as his skill.
        defensiveAction.skill ?? null,
        { outcome: defensiveAction.outcome },
      ),
      activeSkill: null,
      durationMsOverride: breakTiming?.durationMs ?? passPresentation.durationMs,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.INTERCEPTION,
        minute,
        teamId: interceptor.teamId,
        actorPlayerId: interceptor.userPlayerId,
        secondaryPlayerId: actor.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: breakFrame.ball,
          contact: defensiveAction.contact,
          outcome: defensiveAction.outcome ?? (defensiveAction.isControlled ? "P3" : "P4"),
          recoveredPossession: breakFrame.possession,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          offsideSnapshot,
          receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
          passWasLegal: passDecision.passWasLegal,
          offsideCalledOnReceive: false,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const combination: MatchCombination | null = activeCombination
    ? {
        ...activeCombination,
        step: 2,
        expiresAtTick: nextTickValue + Math.max(2, Math.round(1.2 * TICKS_PER_SECOND)),
      }
    : passStyle === "one_two"
      ? {
          kind: triangleRunner ? "triangle" : "one_two",
          step: 1,
          initiatorPlayerId: actor.userPlayerId,
          wallPlayerId: receiver.userPlayerId,
          thirdRunnerPlayerId: triangleRunner?.userPlayerId ?? null,
          expiresAtTick: nextTickValue + Math.max(3, Math.round(1.8 * TICKS_PER_SECOND)),
        }
      : null;
  // P5 / P6: the pass itself is bad. P7: somebody else gets to it first.
  const passAccuracy = getPasserAccuracy(actor, passStyle);
  const deliveryRandom = createDeterministicSkillRandom(
    actionTick * 61 + 19,
    actor.userPlayerId * 13 + receiver.userPlayerId,
  );
  const presserGap = Math.min(
    99,
    ...defending.map((player) =>
      distance(getPlayerPosition(previousPositionState, player), passOrigin),
    ),
  );
  // logic.md 25.21 LP1 / LP2: a lofted ball already comes down where it was
  // sampled; P5 is for ground passes. Far off its aim it is nobody's ball yet.
  const loftedErrorMeters = passDecision.loftedErrorMeters ?? null;
  const loftedOffAim = loftedErrorMeters != null && loftedErrorMeters > LOFTED_OFF_AIM_METERS;
  const isMisplaced =
    loftedErrorMeters == null &&
    passSkill == null &&
    normalizeRole(actor.role) !== "GK" &&
    deliveryRandom() <
      getMisplacedPassChance({
        passerAccuracy: passAccuracy,
        pressure: clamp((6 - presserGap) / 6, 0, 1),
        passDistance: distance(passOrigin, ballTarget),
        passStyle,
      });
  // An accurate pass stays on the pitch; a lofted one may drift out.
  const accurateTarget =
    loftedErrorMeters != null
      ? { x: ballTarget.x, y: ballTarget.y }
      : { x: clamp(ballTarget.x, 5, 95), y: clamp(ballTarget.y, 5, 95) };
  const deliveredTarget = isMisplaced
    ? getMisplacedPassTarget({ from: passOrigin, to: accurateTarget, random: deliveryRandom })
    : accurateTarget;
  const passGoesOut = isOutOfPlayBall(deliveredTarget);
  const deliveryArrivals = rankArrivals(
    toRacePlayers([attacking], previousPositionState),
    deliveredTarget,
  );
  const earlierTeammate = passGoesOut
    ? null
    : findEarlierTeammate({
        arrivals: deliveryArrivals,
        receiverId: receiver.userPlayerId,
        passerId: actor.userPlayerId,
        side: possession,
        flightSeconds: getMatchMovementDeltaSeconds({
          durationMs: passPresentation.durationMs,
          isOpenPlay: true,
          baseTickSeconds: SIM_TICK_SECONDS,
        }),
        isEligible: (playerId) => {
          const teammate = attacking.find((player) => player.userPlayerId === playerId);
          return (
            teammate != null &&
            !evaluateOffside({
              receiver: teammate,
              receiverPosition: getPlayerPosition(previousPositionState, teammate),
              ball: latestTick.ball,
              defending,
              possession,
              previousPositionState,
            }).isOffside
          );
        },
      });
  const passReceiver =
    (earlierTeammate
      ? attacking.find((player) => player.userPlayerId === earlierTeammate.id)
      : null) ?? receiver;
  const deliveryOutcome: MatchOutcomeCode | undefined = passGoesOut
    ? "P6"
    : isMisplaced
      ? "P5"
      : earlierTeammate
        ? "P7"
        : undefined;
  // logic.md 25.21 AD16: the duel is played where the pass really comes down.
  const aerialDrop = deliveryOutcome ? null : (passDecision.aerialDrop ?? null);
  const aerialRival =
    aerialDrop?.goerId != null
      ? (defending.find((player) => player.userPlayerId === aerialDrop.goerId) ?? null)
      : null;
  const deliveryNote = passGoesOut
    ? ", bong di ra ngoai"
    : isMisplaced
      ? ", duong chuyen hong"
      : earlierTeammate
        ? `, ${passReceiver.shortName} o gan hon lao toi lay bong`
        : aerialRival
          ? `, ${aerialRival.shortName} len tranh chap`
          : loftedOffAim
            ? ", bong roi lech diem"
            : "";
  const passTargets = mergeAttackingTargets(
    attackingDecision.intentions,
    combination
      ? getCombinationRunTargets({
          attacking,
          defending,
          possession,
          actor,
          receiver,
          combination,
          positionState: previousPositionState,
        })
      : !passGoesOut && (passStyle === "cross" || passStyle === "cut_back")
        ? getDeliveryBoxRunTargets({
            attacking,
            possession,
            actor,
            receiver: passReceiver,
            origin: passOrigin,
            delivery: deliveredTarget,
            playersInBox: attackingDecision.situation.tactics.playersInBox,
            positionState: previousPositionState,
            seed: actionTick * 71 + 29,
          })
        : undefined,
    [passReceiver.userPlayerId],
  );
  const passLabel =
    combination?.kind === "triangle"
      ? combination.step === 1
        ? "phoi hop tam giac"
        : "chuyen cho nguoi thu ba"
      : getPassStyleLabel(
          passStyle,
          isBehindLastDefender(ballTarget, defending, possession, previousPositionState),
        );
  consumeSkillCharge(actor, passSkill);
  const snapshot = buildSnapshot({
    frameId,
    minute,
    second,
    tick: nextTickValue,
    matchStep: "play",
    phase,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    possession,
    homeLineup,
    awayLineup,
    ballOwner: passReceiver,
    ball: deliveredTarget,
    ballPath: isMisplaced
      ? retargetMatchTrajectory(intendedPassBallPath, deliveredTarget)
      : intendedPassBallPath,
    highlight: createHighlight(
      EMatchEvent.PASS,
      `Tick ${nextTickValue}: ${actor.shortName} ${
        passSkill === EPlayerSkill.ARC_CROSS
          ? `dung ${passSkillLabel} tat bong bong cho`
          : passSkill
            ? `dung ${passSkillLabel} mo duong vuot tuyen cho`
            : `${passLabel} cho`
      } ${receiver.shortName}${deliveryNote}`,
      possession,
      actor.userPlayerId,
      passReceiver.userPlayerId,
      passSkill,
      {
        passStyle,
        combination: deliveryOutcome ? null : combination,
        outcome: deliveryOutcome,
      },
    ),
    activeSkill: passSkill,
    passTargetIntent: deliveryOutcome ? "lead" : passTargetIntent,
    loose: {
      source: "pass",
      side: possession,
      passPending: isMisplaced || loftedOffAim,
      ...(aerialDrop ? { aerialDrop } : {}),
      // logic.md 25.23 BF6: where it comes down it runs on, less off a good passer.
      ...(isLoftedPassStyle(passStyle)
        ? {
            rollSpeed: getLoftedLandingRollSpeed({
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: deliveredTarget,
              durationMs: passPresentation.durationMs,
              passer: actor,
              seed: actionTick,
            }),
          }
        : {}),
    },
    lastTouchSide: possession,
    passCredit:
      isMisplaced || loftedOffAim || passGoesOut
        ? { side: possession, attempted: 1, completed: 0 }
        : undefined,
    focusId: passReceiver.userPlayerId,
    pressId: aerialRival?.userPlayerId ?? pressDefender?.userPlayerId ?? null,
    setPieceTargetsOverride: passTargets,
    aerialChase: getLoftedDefenceChase({
      plan: passDecision.loftedDefence,
      landing: deliveredTarget,
      flightSeconds: passDecision.loftedFlightSeconds ?? passPresentation.durationMs / 1000,
      receiverId: aerialDrop ? passReceiver.userPlayerId : null,
    }),
    attackingDecision,
    durationMsOverride: passPresentation.durationMs,
    positionState: previousPositionState,
  });

  return {
    snapshot,
    event: {
      event: EMatchEvent.PASS,
      minute,
      teamId: actor.teamId,
      actorPlayerId: actor.userPlayerId,
      secondaryPlayerId: passReceiver.userPlayerId,
      payload: {
        label: snapshot.highlight.label,
        from: { x: latestTick.ball.x, y: latestTick.ball.y },
        to: deliveredTarget,
        intendedTarget: ballTarget,
        intendedReceiverId: receiver.userPlayerId,
        outcome: deliveryOutcome ?? "P11",
        passStyle,
        passTargetIntent,
        passSelectionPhase,
        passEstimatedCompletion,
        combination,
        skill: passSkill,
        skillLabel: passSkillLabel,
        receiverPositionAtPass: offsideSnapshot?.receiverPositionAtPass ?? ballTarget,
        receiverRunTarget: passTargetIntent === "through" ? ballTarget : null,
        offsideSnapshot,
        receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
        passWasLegal: passDecision.passWasLegal,
        offsideCalledOnReceive: false,
        attackingDecision: serializeAttackingDecision(attackingDecision),
      },
    },
  };
}

/** 25.7: turns "get rid of it" into a kick (C1, C2, C3, C5, C6). */
function resolveClearanceAction(input: {
  actor: InternalLineupPlayer;
  decision: AttackingDecision;
  isBallInHands: boolean;
  isFirstTouchAfterScramble: boolean;
  ball: TrajectoryPoint;
  minute: number;
  lead: number;
  nextTick: number;
}): {
  code: ClearanceDecision["code"];
  label: string;
  target: TrajectoryPoint;
  result: string;
  /** logic.md 25.23 BF3: how fast it flies (m/s). */
  speed: number;
} | null {
  const { actor, decision } = input;
  if (input.isBallInHands || decision.selected.kind === "shoot") return null;
  // A real break is still played (L1).
  if (decision.selected.pass?.buildUpCodes?.includes("L1")) return null;
  const ownGoal = ownGoalY(actor.side) < 50 ? 4 : 96;
  const choice = evaluateClearance({
    ownDepth: Math.abs(input.ball.y - ownGoal),
    offCentre: Math.abs(input.ball.x - 50),
    closePressure: decision.situation.closePressure,
    bestOutlet: decision.bestOutlet,
    isFirstTouchAfterScramble: input.isFirstTouchAfterScramble,
    isKeeper: normalizeRole(actor.role) === "GK",
    prefersPossession:
      decision.situation.tactics.buildUpStyle === "short_passing" ||
      decision.situation.tactics.playStyle === "possession_game",
    minute: input.minute,
    lead: input.lead,
  });
  if (!choice) return null;
  const stats = actor.raw.stats;
  const quality = clamp(
    (stats.loftedPass * 0.3 +
      stats.kickingPower * 0.25 +
      stats.tackle * 0.3 +
      stats.balance * 0.15) /
      100,
    0,
    1,
  );
  const cleared = resolveClearanceTarget({
    from: input.ball,
    ownGoalY: ownGoal,
    kind: choice.kind,
    quality,
    pressure: decision.situation.closePressure,
    random: createDeterministicSkillRandom(input.nextTick * 43 + 5, actor.userPlayerId),
  });
  // BF3: how fast it flies follows the quality of the strike.
  const speed = getKickedClearanceSpeed(
    quality,
    createDeterministicSkillRandom(input.nextTick * 47 + 13, actor.userPlayerId),
  );
  const label =
    cleared.result === "C13"
      ? "pha bong qua vach ngang"
      : cleared.result === "C11"
        ? "pha bong ra bien"
        : cleared.result === "C12"
          ? "pha bong hong"
          : choice.code === "C2"
            ? "pha bong mot cham khoi vung nguy hiem"
            : "pha bong len phia tren";
  return { code: choice.code, label, target: cleared.target, result: cleared.result, speed };
}

function resolveAttackingUtilityDecision(input: {
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  possession: Side;
  possessionTicks: number;
  nextTick: number;
  latestEvent: EMatchEvent | null;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  lastPassStyle?: PassStyle;
  activeCombination?: MatchCombination | null;
  actionMemory?: AttackingActionMemory | null;
  previousPasserId?: number | null;
  previousConnectorId?: number | null;
  /** logic.md 26.10 PM6: the previous passer's run to a new angle. */
  previousPasserMove?: AttackingIntent | null;
  /** logic.md 26.10 PM3–PM4: the pass that reached the carrier. */
  previousPass?: { from: TrajectoryPoint; isReturn: boolean } | null;
  /** The keeper holds the ball: nobody can close him down (G1–G3). */
  isBallInHands?: boolean;
  /** He plays the ball without controlling it first (N40–N43). */
  isFirstTouch?: boolean;
  /** EE3: the ball came from an Eagle Eye pass. */
  isSkillAssist?: boolean;
}): AttackingDecision {
  const direction = attackDirection(input.possession) as -1 | 1;
  const toUtilityPlayer = (player: InternalLineupPlayer): AttackingAiPlayer => {
    const state = input.previousPositionState.players.get(player.userPlayerId);
    const position = getPlayerPosition(input.previousPositionState, player);
    const velocity = { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) };
    return {
      id: player.userPlayerId,
      teamId: player.teamId,
      role: player.role,
      position,
      velocity,
      formationAnchor: { ...player.anchors },
      facing: Math.hypot(velocity.x, velocity.y) > 0.15 ? velocity : { x: 0, y: direction },
      preferredFoot: inferPreferredFoot(player),
      weakFoot: player.raw.feet?.weakFoot,
      // logic.md 5.10 PB5: the AI weighs passes to / by a player of a style.
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
      isOffside:
        player.userPlayerId !== input.actor.userPlayerId && player.side === input.possession
          ? evaluateOffside({
              receiver: player,
              receiverPosition: position,
              ball: input.ball,
              defending: input.defending,
              possession: input.possession,
              previousPositionState: input.previousPositionState,
            }).isOffside
          : false,
      stamina: player.stamina,
      stats: {
        ...player.raw.stats,
        ballControl:
          player.raw.stats.dribbling * 0.5 +
          player.raw.stats.balance * 0.28 +
          player.raw.stats.lowPass * 0.22,
        agility:
          player.raw.stats.acceleration * 0.42 +
          player.raw.stats.balance * 0.34 +
          player.raw.stats.dribbling * 0.24,
        confidence:
          (player.raw.stats.vision * 0.38 +
            player.raw.stats.balance * 0.27 +
            player.raw.stats.dribbling * 0.2 +
            player.raw.stats.finish * 0.15) *
          clamp(
            0.9 +
              getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1) * 0.08 +
              (getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) - 0.5) * 0.08,
            0.82,
            1.1,
          ),
        composure:
          player.raw.stats.vision * 0.44 +
          player.raw.stats.balance * 0.32 +
          player.raw.stats.finish * 0.24,
        // logic.md 25.27 AA1: run timing and run quality come mostly from attackAwareness.
        attackAwareness: resolveAttackAwareness(player.raw.stats),
        anticipation:
          resolveAttackAwareness(player.raw.stats) * 0.6 +
          player.raw.stats.vision * 0.2 +
          player.raw.stats.acceleration * 0.12 +
          player.raw.stats.balance * 0.08 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 5,
        offTheBall:
          resolveAttackAwareness(player.raw.stats) * 0.4 +
          player.raw.stats.acceleration * 0.24 +
          player.raw.stats.speed * 0.22 +
          player.raw.stats.vision * 0.14 +
          getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2) * 7,
        // logic.md 5.0: kicking power sets how far and how hard he can shoot.
        longShots:
          player.raw.stats.finish * 0.4 +
          player.raw.stats.kickingPower * 0.32 +
          player.raw.stats.loftedPass * 0.12 +
          player.raw.stats.balance * 0.16,
        shotPower:
          player.raw.stats.kickingPower * 0.7 +
          player.raw.stats.finish * 0.15 +
          player.raw.stats.balance * 0.15,
      },
      personality: {
        passBias: getClampedPlayerAiTendency(player, "passBias", 1, 0.45, 1.4),
        dribbleBias: getClampedPlayerAiTendency(player, "dribbleBias", 1, 0.65, 1.75),
        flair: getClampedPlayerAiTendency(player, "flairBias", 0, 0, 1),
        riskTaking: getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1),
        // logic.md 25.26 L1–L3: reach the carrier's own decision, not only the
        // fallback team tactics.
        shootBias: getClampedPlayerAiTendency(player, "shootBias", 1, 0.65, 1.8),
        comboBias: getClampedPlayerAiTendency(player, "comboBias", 1, 0.6, 1.8),
        assistBias: getClampedPlayerAiTendency(player, "assistBias", 1, 0.4, 1.4),
        // logic.md 8.5 TV5.
        cutInsideBias: getClampedPlayerAiTendency(player, "cutInsideBias", 1, 0.6, 2),
        crossBias: getClampedPlayerAiTendency(player, "crossBias", 1, 0.6, 2),
        // logic.md 8.5 TV6: he knows his curler is ready.
        crescentReady: getChargedSkill(player, "shoot") === EPlayerSkill.CRESCENT_SHOT,
        // logic.md 8.2 SK6: the AI knows which bar is full.
        shotSkillReady: getChargedSkill(player, "shoot") != null,
        readyShotSkill: getChargedSkill(player, "shoot"),
        dribbleSkillReady: getChargedSkill(player, "dribble") != null,
        arcCrossReady: getChargedSkill(player, "cross") === EPlayerSkill.ARC_CROSS,
        eagleEyeReady: getChargedSkill(player, "build_up") === EPlayerSkill.EAGLE_EYE,
      },
      runMemory: player.runTiming?.nextMemory ?? null,
    };
  };
  const actorTactics = input.actor.teamTactics;
  const baseTactics: AttackingTactics = actorTactics ?? {
    risk: getClampedPlayerAiTendency(input.actor, "riskTaking", 0.5, 0, 1),
    tempo: clamp(
      0.46 + getClampedPlayerAiTendency(input.actor, "offBallRunBias", 1, 0.6, 2) * 0.16,
      0,
      1,
    ),
    directness: clamp(
      0.38 + getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75) * 0.18,
      0,
      1,
    ),
    compactness: 0.5,
    shootingPriority: clamp(
      getClampedPlayerAiTendency(input.actor, "shootBias", 1, 0.65, 1.8) / 1.8,
      0,
      1,
    ),
    dribbleFrequency: clamp(
      getClampedPlayerAiTendency(input.actor, "dribbleBias", 1, 0.65, 1.75) / 1.55,
      0,
      1,
    ),
    carryDirectness: 0.58,
    riskTolerance: getClampedPlayerAiTendency(input.actor, "riskTaking", 0.5, 0, 1),
  };
  const flow = resolveMatchFlow({
    side: input.possession,
    minute: input.matchMinute,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possessionTicks: input.possessionTicks,
    ball: input.ball,
    playerDeficit: input.defending.length - input.attacking.length,
  });
  const tactics: AttackingTactics = {
    ...applyMatchAttackingFlow(baseTactics, flow),
    defensiveLine: input.actor.defensiveTactics?.defensiveLine ?? 0.5,
  };

  return runAttackingUtilityAi(
    {
      carrier: toUtilityPlayer(input.actor),
      teammates: input.attacking.map(toUtilityPlayer),
      opponents: input.defending.map(toUtilityPlayer),
      ball: input.ball,
      side: input.possession,
      tick: input.nextTick,
      possessionTicks: input.possessionTicks,
      latestEvent:
        input.latestEvent === EMatchEvent.PASS
          ? "PASS"
          : input.latestEvent == null
            ? null
            : String(input.latestEvent),
      lastPassStyle: normalizeUtilityPassStyle(input.lastPassStyle),
      tactics,
      activeCombination: input.activeCombination
        ? {
            kind: input.activeCombination.kind,
            step: input.activeCombination.step,
            initiatorPlayerId: input.activeCombination.initiatorPlayerId,
            wallPlayerId: input.activeCombination.wallPlayerId,
            thirdRunnerPlayerId: input.activeCombination.thirdRunnerPlayerId,
          }
        : null,
      actionMemory: input.actionMemory ?? null,
      previousPasserId: input.previousPasserId ?? null,
      previousConnectorId: input.previousConnectorId ?? null,
      previousPasserMove: input.previousPasserMove ?? null,
      previousPass: input.previousPass ?? null,
      isBallInHands: input.isBallInHands ?? false,
      isFirstTouch: input.isFirstTouch ?? false,
      isSkillAssist: input.isSkillAssist ?? false,
      eagleEyeTarget: getEagleEyeTarget(input),
    },
    createDeterministicSkillRandom(input.nextTick + 79, input.actor.userPlayerId),
  );
}

function normalizeUtilityPassStyle(style: PassStyle | undefined): AttackingPassStyle | null {
  if (!style) return null;
  return style === "lob" ? "long" : style;
}

function resolveDefensiveUtilityPlan(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  carrier: InternalLineupPlayer | null;
  ball: TrajectoryPoint;
  ballVelocity: TrajectoryPoint;
  ballOwnerId: number | null;
  intendedReceiverId?: number | null;
  isLoose: boolean;
  possession: Side;
  previousPossession: Side;
  possessionTicks: number;
  tick: number;
  latestEvent: EMatchEvent | null;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  positionState: PositionState;
}): DefensivePlan {
  const defendingSide = oppositeSide(input.possession);
  const getPositionAndVelocity = (player: InternalLineupPlayer) => {
    const state = input.positionState.players.get(player.userPlayerId);
    return {
      position: getPlayerPosition(input.positionState, player),
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
    };
  };
  const toDefender = (player: InternalLineupPlayer): DefensiveAiPlayer => {
    const { position, velocity } = getPositionAndVelocity(player);
    const tackle = player.raw.stats.tackle;
    const vision = player.raw.stats.vision;
    const balance = player.raw.stats.balance;
    const stamina = player.raw.stats.stamina;
    const defenseAwareness = resolveDefenseAwareness(player.raw.stats);
    const workRate = clamp(
      getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8) * 58,
      25,
      100,
    );
    // logic.md 5.10 PB3: only a player with a style carries the press weight.
    const stylePressScale = player.playStyle
      ? getPlayerStylePressScale(getActiveStyleOf(player))
      : null;
    return {
      id: player.userPlayerId,
      side: player.side,
      role: player.role,
      position,
      velocity,
      homePosition: player.anchors,
      stamina: player.stamina,
      ...(stylePressScale != null && stylePressScale !== 1 ? { stylePressScale } : {}),
      currentState: toDefensiveState(
        input.positionState.players.get(player.userPlayerId)?.aiState ?? null,
      ),
      // logic.md 25.27 DA1: reading the play comes from defenseAwareness.
      stats: {
        awareness: defenseAwareness * 0.7 + vision * 0.15 + workRate * 0.15,
        positioning:
          defenseAwareness * 0.5 + tackle * 0.2 + stamina * 0.12 + workRate * 0.18,
        marking: tackle * 0.42 + defenseAwareness * 0.3 + balance * 0.16 + workRate * 0.12,
        tackling: tackle,
        aggression:
          tackle * 0.48 +
          workRate * 0.32 +
          getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) * 20,
        stamina,
        teamwork: vision * 0.34 + player.raw.stats.lowPass * 0.24 + stamina * 0.2 + workRate * 0.22,
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
      },
    };
  };
  const toAttacker = (player: InternalLineupPlayer): DefensiveAttacker => {
    const { position, velocity } = getPositionAndVelocity(player);
    return {
      id: player.userPlayerId,
      side: player.side,
      role: player.role,
      position,
      velocity,
      speed: player.raw.stats.speed,
      ballControl:
        player.raw.stats.dribbling * 0.52 +
        player.raw.stats.balance * 0.3 +
        player.raw.stats.lowPass * 0.18,
      vision: player.raw.stats.vision,
    };
  };
  const baseTactics =
    input.defending[0]?.defensiveTactics ??
    getSimulationTeamDefensiveTacticsFromPlayers(input.defending);
  const flow = resolveMatchFlow({
    side: defendingSide,
    minute: input.matchMinute,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possessionTicks: input.possessionTicks,
    ball: input.ball,
    playerDeficit: input.attacking.length - input.defending.length,
  });
  const tactics: DefensiveTactics = applyMatchDefensiveFlow(baseTactics, flow);

  return runDefensiveUtilityAi(
    {
      tick: input.tick,
      defendingSide,
      previousPossession: input.previousPossession,
      possessionSide: input.possession,
      possessionTicks: input.possessionTicks,
      ball: {
        position: input.ball,
        velocity: input.ballVelocity,
        ownerPlayerId: input.ballOwnerId,
        intendedReceiverId: input.intendedReceiverId,
        isLoose: input.isLoose,
      },
      carrier: input.carrier ? toAttacker(input.carrier) : null,
      defenders: input.defending.map(toDefender),
      attackers: input.attacking.map(toAttacker),
      tactics,
      latestEvent: input.latestEvent == null ? null : String(input.latestEvent),
    },
    createDeterministicSkillRandom(input.tick + 211, input.defending[0]?.teamId ?? 1),
  );
}

function toDefensiveState(state: PlayerAIState | null): DefensiveState | null {
  switch (state) {
    case "HOLD_POSITION":
    case "HOLD_LINE":
      return "HoldShape";
    case "TRACK_RUNNER":
      return "TrackRunner";
    case "MARK_OPPONENT":
    case "MARK_MAN":
      return "MarkOpponent";
    case "PRESS_BALL":
      return "PressBall";
    case "COVER_SPACE":
      return "Cover";
    case "BLOCK_LANE":
      return "BlockLane";
    case "TACKLE_APPROACH":
    case "TACKLE_COMMIT":
      return "Tackle";
    case "INTERCEPT":
      return "Intercept";
    case "RETREAT":
    case "RECOVER_DEFENSE":
    case "RECOVER_SHAPE":
      return "Retreat";
    default:
      return null;
  }
}

function toPlayerAiState(assignment: DefensiveAssignment, role: string): PlayerAIState {
  switch (assignment.state) {
    case "HoldShape":
      return normalizeRole(role) === "CB" || normalizeRole(role) === "FB"
        ? "HOLD_LINE"
        : "HOLD_POSITION";
    case "TrackRunner":
      return "TRACK_RUNNER";
    case "MarkOpponent":
      return "MARK_MAN";
    case "PressBall":
      return "PRESS_BALL";
    case "Cover":
      return "COVER_SPACE";
    case "BlockLane":
      return "BLOCK_LANE";
    case "Tackle":
      return "TACKLE_APPROACH";
    case "Intercept":
      return "INTERCEPT";
    case "Retreat":
      return "RETREAT";
  }
}

function toPossessionTempoDecision(input: {
  decision: AttackingDecision;
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  preferredPressDefenderId?: number | null;
}): {
  kind: PossessionTempoKind;
  label: string;
  ballTarget: TrajectoryPoint;
  pressDefender: InternalLineupPlayer | null;
} {
  const selected = input.decision.selected;
  const pressDefender =
    input.defending.find((player) => player.userPlayerId === input.preferredPressDefenderId) ??
    findNearestPlayer(
      input.defending,
      input.ball,
      (player) => player.role !== "GK",
      input.previousPositionState,
    ) ??
    input.defending[0] ??
    null;
  if (selected.kind === "pass") {
    return {
      kind: "pass",
      label: `chon ${getPassStyleLabel(selected.passStyle ?? "short")} theo utility AI`,
      ballTarget: selected.target,
      pressDefender,
    };
  }
  if (selected.kind === "carry_ball" || selected.kind === "dribble") {
    return {
      kind: "carry",
      label:
        selected.kind === "carry_ball"
          ? "dan bong vao hanh lang trong de keo doi hinh len"
          : "doi huong va vuot qua doi thu truc tiep",
      ballTarget: selected.target,
      pressDefender,
    };
  }
  if (selected.kind === "wait") {
    return {
      kind: "reposition",
      label: "cho dong doi di chuyen va doi goc tan cong",
      ballTarget: selected.target,
      pressDefender,
    };
  }
  return {
    kind: "hold",
    label: selected.kind === "shoot" ? "giu bong sau khi huy cu sut" : "giu bong cho doi hinh len",
    ballTarget: settleBallNearOwner(input.actor, input.ball, 0.18),
    pressDefender,
  };
}

function getAttackingIntentTargets(
  intentions: AttackingIntent[],
): Map<number, SetPiecePlayerTarget> {
  return new Map(
    intentions.map((intention) => {
      // logic.md 25.24 K12: the rest defence holds a line, like the live override.
      const holdsRestLine =
        intention.supportRole === "RestDefense" && intention.runType === "HOLD_POSITION";
      const state: PlayerAIState = holdsRestLine
        ? "HOLD_LINE"
        : intention.timingState
        ? toRunTimingPlayerState(intention.timingState, intention.runTiming?.runType)
        : intention.runType === "OVERLAP"
          ? "OVERLAP"
          : intention.runType === "UNDERLAP"
            ? "UNDERLAP"
            : intention.runType === "THIRD_MAN_RUN"
              ? "THIRD_MAN_RUN"
              : intention.runType === "RECEIVE"
                ? "RECEIVE_PASS"
                : intention.runType === "ONE_TWO_RETURN" || intention.runType === "BOX_RUN"
                  ? "ATTACK_SPACE"
                  : intention.runType === "STRETCH"
                    ? "HOLD_WIDTH"
                    : intention.runType === "SUPPORT"
                      ? "PASS_SUPPORT"
                      : "HOLD_POSITION";
      return [
        intention.playerId,
        {
          target: intention.target,
          intent: getIntentForState(state),
          aiState: state,
          openPlay: true,
          urgent: Boolean(intention.isUrgent),
        },
      ];
    }),
  );
}

function toRunTimingPlayerState(
  state: AttackingRunTimingState,
  runType?: AttackingRunDecision["runType"],
): PlayerAIState {
  switch (state) {
    case "HoldPosition":
      return "HOLD_POSITION";
    case "OfferSupport":
      return "PASS_SUPPORT";
    case "PrepareRun":
      return "DELAY_RUN";
    case "TriggerRun":
      return runType === "Diagonal"
        ? "DIAGONAL_RUN"
        : runType === "ThirdMan"
          ? "THIRD_MAN_RUN"
          : "ATTACK_SPACE_BEHIND";
    case "CurveRun":
      return "CURVED_RUN";
    case "CheckBack":
      return "CHECK_BACK_ONSIDE";
    case "ReceivePass":
      return "RECEIVE_PASS";
    case "AbortRun":
      return "DROP_SHORT";
  }
}

/**
 * plan.md 2.6: once a cross or cut-back is played, the attackers chosen by the
 * players-in-box tactic sprint to box spots; offside was judged at the pass.
 */
function getDeliveryBoxRunTargets(input: {
  attacking: InternalLineupPlayer[];
  possession: Side;
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  origin: TrajectoryPoint;
  delivery: TrajectoryPoint;
  playersInBox: number | undefined;
  positionState: PositionState;
  seed: number;
}): Map<number, SetPiecePlayerTarget> {
  const runs = assignDeliveryBoxRuns({
    side: input.possession,
    delivery: input.delivery,
    origin: input.origin,
    players: input.attacking
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => ({
        id: player.userPlayerId,
        role: player.role,
        position: getPlayerPosition(input.positionState, player),
      })),
    passerId: input.actor.userPlayerId,
    receiverId: input.receiver.userPlayerId,
    playersInBox: input.playersInBox,
    random: createDeterministicSkillRandom(input.seed, input.actor.userPlayerId),
  });
  return new Map(
    runs.map((run) => [
      run.playerId,
      {
        target: run.target,
        intent: "attack_space" as PlayerMoveIntent,
        aiState: (run.spot === 1 ? "BACK_POST_RUN" : "ATTACK_SPACE") as PlayerAIState,
        openPlay: true,
        urgent: true,
        afterRelease: true,
      },
    ]),
  );
}

function mergeAttackingTargets(
  intentions: AttackingIntent[],
  priorityTargets?: Map<number, SetPiecePlayerTarget>,
  excludedPlayerIds: number[] = [],
): Map<number, SetPiecePlayerTarget> {
  const targets = getAttackingIntentTargets(intentions);
  priorityTargets?.forEach((target, playerId) => targets.set(playerId, target));
  excludedPlayerIds.forEach((playerId) => targets.delete(playerId));
  return targets;
}

function getCarrierActionTargets(
  decision: AttackingDecision,
  actor: InternalLineupPlayer,
): Map<number, SetPiecePlayerTarget> | undefined {
  if (decision.selected.kind !== "carry_ball" && decision.selected.kind !== "dribble") {
    return undefined;
  }
  return new Map([
    [
      actor.userPlayerId,
      {
        target: decision.selected.target,
        intent: "run" as PlayerMoveIntent,
        aiState: "DRIBBLE" as PlayerAIState,
      },
    ],
  ]);
}

function serializeAttackingDecision(decision: AttackingDecision) {
  return {
    kind: decision.selected.kind,
    passStyle: decision.selected.passStyle ?? null,
    shotStyle: decision.selected.shotStyle ?? null,
    receiverId: decision.selected.receiverId ?? null,
    target: decision.selected.target,
    utility: Number(decision.selected.finalScore.toFixed(3)),
    executionError: Number(decision.selected.executionError.toFixed(3)),
    pressure: Number(decision.situation.pressure.toFixed(3)),
    scoreLog: {
      ...decision.scoreLog,
      carryBall:
        decision.scoreLog.carryBall == null ? null : Number(decision.scoreLog.carryBall.toFixed(3)),
      dribble:
        decision.scoreLog.dribble == null ? null : Number(decision.scoreLog.dribble.toFixed(3)),
      pass: decision.scoreLog.pass == null ? null : Number(decision.scoreLog.pass.toFixed(3)),
      shoot: decision.scoreLog.shoot == null ? null : Number(decision.scoreLog.shoot.toFixed(3)),
      hold: decision.scoreLog.hold == null ? null : Number(decision.scoreLog.hold.toFixed(3)),
    },
    actionMemory: decision.nextActionMemory,
    runTiming: decision.runTiming,
    attackingStructure: decision.attackingStructure,
    debugLog: decision.debugLog,
    alternatives: decision.options.slice(0, 5).map((option) => ({
      kind: option.kind,
      passStyle: option.passStyle ?? null,
      shotStyle: option.shotStyle ?? null,
      receiverId: option.receiverId ?? null,
      utility: Number(option.finalScore.toFixed(3)),
    })),
    intentions: decision.intentions,
  };
}

function getActiveMatchCombination(
  latestTick: MatchSnapshot,
  actor: InternalLineupPlayer,
  nextTick: number,
): MatchCombination | null {
  const combination = latestTick.highlight?.combination;
  if (
    !combination ||
    combination.step !== 1 ||
    combination.wallPlayerId !== actor.userPlayerId ||
    combination.expiresAtTick < nextTick
  ) {
    return null;
  }

  return combination;
}

function getCombinationReceiverPriority(combination: MatchCombination): number[] {
  const priority =
    combination.kind === "triangle"
      ? [combination.thirdRunnerPlayerId, combination.initiatorPlayerId]
      : [combination.initiatorPlayerId, combination.thirdRunnerPlayerId];

  return priority.filter(
    (playerId): playerId is number => playerId != null && playerId !== combination.wallPlayerId,
  );
}

function getCombinationRunTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  combination: MatchCombination;
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const actorPosition = getPlayerPosition(input.positionState, input.actor);
  const receiverPosition = getPlayerPosition(input.positionState, input.receiver);
  const offsideLine = getOffsideLine(
    input.possession,
    input.defending,
    actorPosition,
    input.positionState,
  );
  const runnerIds = [
    input.combination.initiatorPlayerId,
    input.combination.thirdRunnerPlayerId,
    input.combination.wallPlayerId,
  ].filter(
    (playerId): playerId is number => playerId != null && playerId !== input.receiver.userPlayerId,
  );

  runnerIds.forEach((playerId, index) => {
    const player = input.attacking.find((item) => item.userPlayerId === playerId);
    if (!player) return;
    const current = getPlayerPosition(input.positionState, player);
    const sideFromReceiver =
      Math.abs(current.x - receiverPosition.x) >= 2
        ? Math.sign(current.x - receiverPosition.x)
        : index % 2 === 0
          ? -1
          : 1;
    const isThirdRunner = playerId === input.combination.thirdRunnerPlayerId;
    const isInitiator = playerId === input.combination.initiatorPlayerId;
    const rawY =
      current.y +
      direction * (isThirdRunner ? 13 : isInitiator ? 11 : input.combination.step === 2 ? 9 : 7);
    const onsideY =
      direction < 0
        ? Math.max(rawY, offsideLine.effectiveOffsideLineY + 1.25)
        : Math.min(rawY, offsideLine.effectiveOffsideLineY - 1.25);
    const target = {
      x: clamp(
        lerp(current.x, receiverPosition.x + sideFromReceiver * (isThirdRunner ? 13 : 9), 0.72),
        9,
        91,
      ),
      y: clamp(onsideY, 6, 94),
    };

    targets.set(playerId, {
      target,
      intent: "attack_space",
      aiState: isThirdRunner
        ? "THIRD_MAN_RUN"
        : isInitiator
          ? "ATTACK_SPACE_BEHIND"
          : "DIAGONAL_RUN",
    });
  });

  return targets;
}

function countConsecutivePossessionTicks(
  previousTicks: ReadonlyArray<MatchHistoryFrame>,
  possession: Side,
) {
  let count = 0;
  for (let index = previousTicks.length - 1; index >= 0; index -= 1) {
    if ((previousTicks[index]?.possession ?? possession) !== possession) break;
    count += 1;
  }
  return count;
}

/**
 * logic.md 25.23 BF15: a frame whose ball is in the air as a lofted ball: a
 * lofted pass, cross or goal kick, a clearance (C1–C13), or a lofted ball met
 * in the air and coming off a player (A3, A4, A6, AD5, AD7).
 */
function isLoftedFlightHighlight(highlight: MatchSnapshot["highlight"]): boolean {
  const outcome = String(highlight.outcome ?? "");
  if (highlight.event === EMatchEvent.PASS) {
    const style = highlight.passStyle;
    return (style != null && isLoftedPassStyle(style)) || /^C\d/.test(outcome);
  }
  return highlight.event === EMatchEvent.INTERCEPTION && /^(A[346]|AD[57])$/.test(outcome);
}

// logic.md 25.33 WG2: the keeper's numbers live in one place for the engine and the AI.
export { KEEPER_SWEEP_BALANCE };

function resolveDebugShotAction(
  input: {
    shooter: InternalLineupPlayer;
    attacking: InternalLineupPlayer[];
    defending: InternalLineupPlayer[];
    possession: Side;
    ball: TrajectoryPoint;
    previousPositionState: PositionState;
    nextTick: number;
    latestEvent: EMatchEvent | null;
    forcedShotStyle?: AttackingShotStyle;
    /** xG the utility AI estimated for this shot; anchors the goal chance (plan.md 1.3). */
    forcedExpectedGoal?: number;
  },
  canReleaseBall = true,
): {
  event: EMatchEvent;
  label: string;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  shotQuality: number;
  distanceToGoal: number;
  isGoal: boolean;
  keeper: InternalLineupPlayer;
  skill: EPlayerSkill | null;
  skillLabel: string | null;
  /** logic.md 8.5 IG6: the keeper used Iron Grip on this shot. */
  keeperSkill?: EPlayerSkill | null;
  shotMetadata: ShotMetadata;
  keeperAction: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  durationMsOverride?: number;
  outcome?: MatchOutcomeCode;
  /** The defender in the way and where he met the ball. */
  blocker?: { player: InternalLineupPlayer; contact: TrajectoryPoint };
} | null {
  if (!canReleaseBall) {
    return null;
  }

  if (normalizeRole(input.shooter.role) === "GK") {
    return null;
  }

  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const attackDirectionValue = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const role = normalizeRole(input.shooter.role);
  const shootBias = getClampedPlayerAiTendency(input.shooter, "shootBias", 1, 0.65, 1.8);
  const passBias = getClampedPlayerAiTendency(input.shooter, "passBias", 1, 0.45, 1.4);
  const riskTaking = getClampedPlayerAiTendency(input.shooter, "riskTaking", 0.5, 0, 1);
  const goalCenter = { x: 50, y: goalY };
  const distanceToGoal = pitchDistanceMeters(input.ball, goalCenter);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressure = evaluateBallPressure({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const forwardCarrySpace = evaluateForwardCarrySpace({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const angleScore = evaluateShotAngle(input.ball, input.possession);
  const baseMaxShotDistance = getRoleMaxShotDistance(role, false);
  const centralPenalty = clamp(Math.abs(input.ball.x - goalCenter.x) / 40, 0, 0.22);
  const composurePenalty = pressure.distance <= 2.5 ? 0.18 : pressure.score * 0.08;
  const pressureUrgency = pressure.distance <= 3.2 && distanceToGoal <= 24 ? 0.08 : 0;
  const roleConfidence = role === "ST" ? 0.16 : role === "W" ? 0.1 : role === "CM" ? 0.05 : 0;
  const aiShotConfidence = clamp((shootBias - 1) * 0.12 + (riskTaking - 0.5) * 0.06, -0.05, 0.14);
  const closeRangeBonus = distanceToGoal <= 18 ? 0.22 : distanceToGoal <= 26 ? 0.14 : 0;
  const decisionRoll =
    ((input.nextTick * 23 + input.shooter.userPlayerId * 17 + Math.round(input.ball.x * 3)) % 100) /
    100;
  const skillRandom = createDeterministicSkillRandom(input.nextTick, input.shooter.userPlayerId);
  const shootSkillChargeMultiplier = getClampedPlayerAiTendency(
    input.shooter,
    "shootSkillChargeMultiplier",
    1,
    0.6,
    2,
  );
  // logic.md 8.3 KS1: a charged shooting skill is kept for a shot worth it.
  const defenderCoverage = getDefenderCoverage({
    shooter: input.ball,
    goal: { x: 50, y: goalY },
    defenders: input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => getPlayerPosition(input.previousPositionState, player)),
  });
  const chargedShotSkill = getChargedSkill(input.shooter, "shoot");
  // logic.md 8.5 TV1: the curler is played from the inside channel or the flank.
  const isCrescentCharged = chargedShotSkill === EPlayerSkill.CRESCENT_SHOT;
  const crescentSpotOk =
    !isCrescentCharged ||
    isCrescentShotSpot({ ballX: input.ball.x, goalMeters: distanceToGoal });
  const skill =
    chargedShotSkill &&
    crescentSpotOk &&
    distanceToGoal <= SHOT_SKILL_BALANCE.maxMeters &&
    // TV1: the curler bends round bodies, so it tolerates a tighter angle and more cover.
    angleScore >=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.minAngleScore : SHOT_SKILL_BALANCE.minAngleScore) &&
    defenderCoverage <=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.maxCoverage : SHOT_SKILL_BALANCE.maxCoverage) &&
    // logic.md 8.2 SK9: only on a shot good enough; otherwise a plain shot and the bar is kept.
    isSkillShotWorthIt({
      skill: chargedShotSkill,
      expectedGoal: input.forcedExpectedGoal ?? 0,
      distanceToGoal,
      coverage: defenderCoverage,
    })
      ? chargedShotSkill
      : null;
  const hasThunderShot = skill === EPlayerSkill.SHOOT_THUNDER;
  const hasKaiserShot = skill === EPlayerSkill.KAISER_SHOT;
  const hasPowerShotSkill = hasThunderShot || hasKaiserShot;
  const hasCrescentShot = skill === EPlayerSkill.CRESCENT_SHOT;
  const unmarkedSpace = clamp((pressure.distance - 6) / 12, 0, 1);
  const tightMarkPenalty = clamp((3.2 - pressure.distance) / 3.2, 0, 1);
  const crowdPenalty = clamp((pressure.nearbyCount - 1) * 0.05, 0, 0.16);
  const effectivePressure = {
    ...pressure,
    distance: pressure.distance + (hasThunderShot ? 1.8 : hasKaiserShot ? 1.2 : 0),
    score: clamp(
      pressure.score * (hasThunderShot ? 0.68 : hasKaiserShot ? 0.76 : 1) -
        unmarkedSpace * 0.1 +
        crowdPenalty,
      0,
      1,
    ),
  };
  const technicalRangeAdjustment = clamp((input.shooter.raw.stats.finish - 72) / 14, -2, 2);
  const tendencyRangeAdjustment = clamp((shootBias - 1) * 1.8 + (riskTaking - 0.5) * 0.8, -1, 2);
  const maxShotDistance = clamp(
    getRoleMaxShotDistance(role, hasPowerShotSkill) +
      technicalRangeAdjustment +
      tendencyRangeAdjustment,
    10,
    hasPowerShotSkill ? 30 : 27,
  );
  const distanceScore = getShotDistanceDecisionScore(distanceToGoal, maxShotDistance);
  const locationScore = clamp(distanceScore * 0.78 + angleScore * 0.22, 0, 1);
  // TV3: the curler always goes for the far corner.
  const plannedShotType: ShotType = hasCrescentShot
    ? "FAR_POST_SHOT"
    : input.forcedShotStyle
      ? mapUtilityShotType(input.forcedShotStyle, hasThunderShot, hasKaiserShot)
      : chooseShotType({
          shooter: input.shooter,
          role,
          ball: input.ball,
          possession: input.possession,
          keeperPosition,
          pressure: effectivePressure,
          distanceToGoal,
          angleScore,
          latestEvent: input.latestEvent,
          hasThunderShot,
          hasKaiserShot,
          random: skillRandom,
          chipExposure: getKeeperStyleChipExposure(getActiveStyleOf(keeper)),
        });
  // logic.md 5.10 PB6 15: an Offensive Goalkeeper caught off his line invites
  // the chip (no draw without that style).
  const chipExposure = keeper.playStyle ? getKeeperStyleChipExposure(getActiveStyleOf(keeper)) : 1;
  const shotType: ShotType =
    chipExposure > 1 &&
    input.forcedShotStyle &&
    !hasCrescentShot &&
    !hasThunderShot &&
    !hasKaiserShot &&
    (plannedShotType === "PLACED_SHOT" ||
      plannedShotType === "LOW_DRIVEN_SHOT" ||
      plannedShotType === "FIRST_TIME_SHOT") &&
    Math.abs(keeperPosition.y - (input.possession === "home" ? 4 : 96)) > 12 &&
    distanceToGoal <= 22 &&
    skillRandom() < chipExposure - 1
      ? "CHIP_SHOT"
      : plannedShotType;
  // logic.md 25.38 WF1–WF3: which foot strikes it. Headers and skill shots
  // (the skill's own strike, always on the strong foot) are left out.
  const strike =
    shotType === "HEADER_SHOT" || skill != null
      ? null
      : resolveShotFoot({
          weakFoot: input.shooter.raw.feet?.weakFoot,
          pressure: effectivePressure.score,
          firstTime: shotType === "FIRST_TIME_SHOT",
          towardWeak: getTowardWeakSide({
            from: input.ball,
            to: { x: 50, y: goalY },
            preferredFoot: inferPreferredFoot(input.shooter),
            attackDirection: attackDirectionValue,
          }),
          dribbling: input.shooter.raw.stats.dribbling,
          composure: (input.shooter.raw.stats.finish + input.shooter.raw.stats.balance) / 2,
          random: createDeterministicSkillRandom(
            input.nextTick * 61 + 13,
            input.shooter.userPlayerId * 5 + 3,
          ),
        });
  const targetSelection = chooseShotTargetPlan({
    shooter: input.shooter,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    previousPositionState: input.previousPositionState,
    keeperPosition,
    shotType,
    pressure: effectivePressure,
    distanceToGoal,
    angleScore,
    random: skillRandom,
    errorScale:
      (hasPowerShotSkill
        ? SHOT_SKILL_BALANCE.errorShare
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.errorShare
          : 1) * (strike?.errorScale ?? 1),
    // logic.md 8.5 TV4: the banana bends back inside the far post.
    aimInsetUnits: hasCrescentShot ? CRESCENT_SHOT_BALANCE.aimInsetUnits : 0,
    speedScale: strike?.powerScale ?? 1,
  });
  if (strike) {
    targetSelection.metadata.strikingFoot = strike.foot;
    targetSelection.metadata.footShift = strike.shifted;
  }
  const lane = targetSelection.lane;
  const targetScoreBonus = clamp((targetSelection.score - 0.45) * 0.16, -0.04, 0.08);
  const unmarkedShotBonus = clamp(unmarkedSpace * (distanceToGoal <= 24 ? 0.16 : 0.1), 0, 0.16);
  const closePressureShotPenalty = clamp(tightMarkPenalty * 0.14 + crowdPenalty * 0.7, 0, 0.22);
  const rawShotQuality = clamp(
    distanceScore * 0.38 +
      angleScore * 0.28 +
      lane.score * 0.22 +
      targetScoreBonus +
      roleConfidence +
      aiShotConfidence +
      closeRangeBonus -
      centralPenalty -
      closePressureShotPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.62 : 1) +
      unmarkedShotBonus +
      (hasThunderShot ? 0.07 : hasKaiserShot ? 0.06 : 0) +
      pressureUrgency,
    0,
    1,
  );
  const shotQuality = clamp(rawShotQuality * (0.28 + locationScore * 0.72), 0, 1);
  const betterChance = evaluateBetterShotPass({
    shooter: input.shooter,
    attacking: input.attacking,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
    currentShotQuality: shotQuality,
  });
  const betterPassMargin = 0.2 + clamp((shootBias - passBias) * 0.12, -0.08, 0.16);
  const betterPassAvailable = betterChance.score > shotQuality + betterPassMargin;
  const blockedLane =
    lane.distance < (hasThunderShot ? 3.1 : 4.1) &&
    lane.blockerDistanceToBall < (hasThunderShot ? 13 : 17);
  const emergencyShot =
    pressure.distance <= 2.6 && distanceToGoal <= 18 && lane.score >= 0.2 && angleScore >= 0.3;
  const cadenceWindow = input.nextTick % SHOT_CADENCE_TICKS === 0;
  const closeRangeShot =
    distanceToGoal <= 17 &&
    locationScore >= 0.5 &&
    (shotQuality >= 0.3 || decisionRoll < shotQuality * 0.9 * shootBias);
  const standardShot =
    distanceToGoal <= 20.5 &&
    locationScore >= 0.48 &&
    lane.score >= 0.28 &&
    (shotQuality >= 0.54 || decisionRoll < shotQuality * 0.42 * shootBias);
  const selectiveLongShot =
    distanceToGoal > 20.5 &&
    distanceToGoal <= Math.min(maxShotDistance, 24) &&
    locationScore >= 0.5 &&
    angleScore >= 0.58 &&
    lane.score >= 0.62 &&
    pressure.distance >= 5 &&
    shotQuality >= 0.65 &&
    decisionRoll < shotQuality * 0.08 * shootBias;
  const powerSkillLongShot =
    hasPowerShotSkill &&
    distanceToGoal > 21 &&
    distanceToGoal <= maxShotDistance &&
    locationScore >= 0.42 &&
    angleScore >= 0.52 &&
    lane.score >= 0.5 &&
    pressure.distance >= 4 &&
    shotQuality >= 0.58 &&
    decisionRoll < shotQuality * (distanceToGoal <= 24 ? 0.18 : 0.08) * shootBias;
  const positionAllowsShot =
    emergencyShot ||
    closeRangeShot ||
    (cadenceWindow && (standardShot || selectiveLongShot || powerSkillLongShot));
  const preferredFinishingDistance =
    (role === "ST" ? 13.5 : role === "W" ? 15 : 14.5) + (hasPowerShotSkill ? 2.5 : 0);
  const openPathToBetterShot =
    !emergencyShot &&
    distanceToGoal > preferredFinishingDistance + 1.5 &&
    forwardCarrySpace >= 0.46 &&
    pressure.frontDistance >= 6 &&
    pressure.frontNearbyCount <= 1;
  // The utility AI decides when to shoot; the resolver only re-checks the
  // shared role range (match-shot-range.util.ts) with a small margin for
  // ratings the AI derives differently.
  const sharedShotRange = getShotRangeMeters({
    role: input.shooter.role,
    longShots:
      input.shooter.raw.stats.finish * 0.5 +
      input.shooter.raw.stats.kickingPower * 0.35 +
      input.shooter.raw.stats.loftedPass * 0.15,
    hasPowerShotSkill,
  });
  // A defender in the lane blocks the shot with a probability that grows the
  // tighter he stands to it, not every time (plan.md Phase 7). The goal
  // chance below is divided by the chance of getting past him, so blockers
  // are not counted twice (xG already accounts for them).
  // logic.md 25.17 D9–D12: defenders cover part of the goal, height included;
  // the shot is aimed at the rest. KS2: a skill shot goes through bodies.
  const blockChance = clamp(
    defenderCoverage *
      SHOT_CONVERSION_BALANCE.blockPerCoverage *
      (hasThunderShot
        ? SHOT_SKILL_BALANCE.thunderBlockShare
        : hasKaiserShot
          ? SHOT_SKILL_BALANCE.kaiserBlockShare
          : 1),
    0,
    SHOT_CONVERSION_BALANCE.maxBlockChance,
  );
  const blockRoll = createDeterministicSkillRandom(
    input.nextTick * 29 + 13,
    input.shooter.userPlayerId * 5 + 3,
  )();
  const isBlocked = blockChance > 0 && blockRoll < blockChance;
  // Q1: the AI chose the shot, the role range is only a comfort range for it.
  const shouldShoot = input.forcedShotStyle
    ? distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3
    : distanceToGoal <= maxShotDistance &&
      positionAllowsShot &&
      !openPathToBetterShot &&
      (!blockedLane || hasThunderShot) &&
      (!betterPassAvailable ||
        emergencyShot ||
        shotQuality >= betterChance.score + 0.08 - clamp((shootBias - 1) * 0.08, 0, 0.1));

  const blockedInRange =
    Boolean(input.forcedShotStyle) &&
    distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3 &&
    isBlocked;
  if (blockedInRange) {
    // A shot into a defender is a blocked shot, not a cancelled one: it counts
    // as an attempt and the deflection becomes a loose ball (plan.md 1.3).
    addSkillCharge(input.shooter, EPlayerSkill.SHOOT_THUNDER, Math.round(12 * shootSkillChargeMultiplier));
    addSkillCharge(input.shooter, EPlayerSkill.KAISER_SHOT, Math.round(10 * shootSkillChargeMultiplier));
    const blocker = findShotBlocker({
      defending: input.defending,
      previousPositionState: input.previousPositionState,
      from: input.ball,
      to: targetSelection.metadata.finalTargetAfterError,
    });
    const aim = targetSelection.metadata.finalTargetAfterError;
    const contact = blocker
      ? closestPointOnSegment(
          getPlayerPosition(input.previousPositionState, blocker),
          input.ball,
          aim,
        )
      : moveToward(input.ball, aim, 4);
    // S11–S13 (logic.md 25.3): back into play, behind for a corner, or held.
    const rebound = resolveBlockedShot({ blocker: contact, goalY, random: skillRandom });
    const isHeld = rebound.outcome === "S13" && blocker != null;
    return {
      event: EMatchEvent.BLOCK,
      outcome: rebound.outcome,
      label: `${blocker ? `bi ${blocker.shortName} chan` : "bi chan"}${
        isHeld ? " gon" : rebound.outcome === "S12" ? " ra ngoai duong bien ngang" : ", bong bat ra"
      }`,
      target: rebound.target,
      ballPath: buildReboundPath({
        incoming: [input.ball],
        contact,
        target: rebound.target,
        frames: FRAMES_PER_ACTION,
        contactShare: 0.55,
      }),
      blocker: blocker ? { player: blocker, contact } : undefined,
      forceAttachBall: isHeld,
      shotQuality,
      distanceToGoal,
      isGoal: false,
      keeper,
      skill: null,
      skillLabel: null,
      shotMetadata: {
        ...targetSelection.metadata,
        isOnTarget: false,
        isSaveable: false,
        missReason: "blocked",
        goalkeeperAction: "none",
        goalkeeperTarget: null,
      },
      keeperAction: null,
      forceLooseBall: !isHeld,
    };
  }

  if (!shouldShoot) {
    return null;
  }

  addSkillCharge(
    input.shooter,
    EPlayerSkill.SHOOT_THUNDER,
    Math.round(25 * shootSkillChargeMultiplier),
  );
  addSkillCharge(
    input.shooter,
    EPlayerSkill.KAISER_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );
  addSkillCharge(
    input.shooter,
    EPlayerSkill.CRESCENT_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );

  const shooterQuality =
    input.shooter.raw.stats.finish * 0.5 +
    input.shooter.raw.stats.dribbling * 0.16 +
    input.shooter.raw.stats.vision * 0.08;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const activation = skill
    ? resolveSkillActivation(skill, createSkillContext(input.shooter, keeper, keeper, skillRandom))
    : null;
  const longShotPenalty = clamp((distanceToGoal - baseMaxShotDistance + 4) / 18, 0, 0.42);
  // D13: a shot that gets past the defenders goes into the open part of the
  // goal; it is not marked down again for them.
  const blockedPenalty = 0;
  const unmarkedGoalBonus =
    clamp(
      unmarkedSpace * (distanceToGoal <= 18 ? 0.18 : distanceToGoal <= 26 ? 0.12 : 0.06),
      0,
      0.18,
    ) + (pressure.nearbyCount === 0 && distanceToGoal <= 24 ? 0.05 : 0);
  const pressureGoalPenalty = clamp(tightMarkPenalty * 0.12 + crowdPenalty * 0.85, 0, 0.24);
  const skillGoalBonus =
    skill === EPlayerSkill.SHOOT_THUNDER
      ? 0.16 + clamp((activation?.attackBonus ?? 0) / 260, 0, 0.08)
      : skill === EPlayerSkill.KAISER_SHOT
        ? 0.14 + clamp((activation?.attackBonus ?? 0) / 280, 0, 0.08)
        : 0;
  const qualityEdge = clamp(
    (shooterQuality + (activation?.attackBonus ?? 0) - keeperQuality + 20) / 140,
    0,
    hasPowerShotSkill ? 0.38 : 0.24,
  );
  // logic.md 25.15: the keeper who has closed the angle saves more, one caught
  // out of position less. The AI weighs shots with the same factor.
  // Softened (^0.6): the keeper's quality and the save difficulty below already
  // count part of what the angle measures.
  // KS3: the keeper reads a skill shot much less well.
  const openGoalFactor = Math.pow(
    getOpenGoalFactor({ shooter: input.ball, keeper: keeperPosition, goal: goalCenter }),
    hasThunderShot
      ? SHOT_SKILL_BALANCE.thunderOpenGoalExponent
      : hasKaiserShot
        ? SHOT_SKILL_BALANCE.kaiserOpenGoalExponent
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.openGoalExponent
          : SHOT_CONVERSION_BALANCE.openGoalExponent,
  );
  const goalChance = clamp(
    openGoalFactor *
      (targetSelection.metadata.expectedGoalValue +
        shotQuality * 0.18 +
      qualityEdge +
      unmarkedGoalBonus +
      skillGoalBonus -
      pressureGoalPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.24 : 0.42) -
      longShotPenalty * (hasPowerShotSkill ? 0.5 : 0.9) -
      blockedPenalty * (hasThunderShot ? 0.72 : hasKaiserShot ? 0.65 : 1.12)),
    targetSelection.metadata.isOnTarget ? 0.02 : 0,
    hasThunderShot
      ? distanceToGoal > 38
        ? 0.22
        : distanceToGoal > 28
          ? 0.42
          : 0.72
      : hasKaiserShot
        ? distanceToGoal > 36
          ? 0.2
          : distanceToGoal > 28
            ? 0.38
            : 0.68
        : distanceToGoal > 30
          ? 0.08
          : distanceToGoal > 24
            ? 0.18 + unmarkedGoalBonus * 0.35
            : 0.46 + unmarkedGoalBonus * 0.45,
  );
  const goalRoll =
    ((input.nextTick * 31 + input.shooter.userPlayerId * 29 + keeper.userPlayerId * 13) % 100) /
    100;
  // When the utility AI chose the shot, the goal chance comes from its xG so
  // decisions and outcomes agree: P(goal) ≈ xG over many shots. Only on-target
  // shots can score, hence the division by the expected on-target share.
  const anchoredGoalChance =
    input.forcedExpectedGoal != null
      ? clamp(
          // Divide by this shot's own on-target probability (angle, distance,
          // pressure) so that, over many shots, P(goal) matches xG.
          (input.forcedExpectedGoal /
            (Math.max(
              SHOT_CONVERSION_BALANCE.minOnTargetShare,
              targetSelection.metadata.onTargetProbability ??
                SHOT_CONVERSION_BALANCE.expectedOnTargetShare,
            ) *
              Math.max(0.25, 1 - blockChance))) *
            // C5: the shooter's weights add up to less than the keeper's, so
            // rescale before comparing, or equal players lose ~20 points.
            clamp(
              1 +
                (shooterQuality / SHOT_CONVERSION_BALANCE.shooterQualityWeight - keeperQuality) /
                  SHOT_CONVERSION_BALANCE.qualityScale,
              0.75,
              1.3,
            ) +
            // KS5 / SK8: the AI's xG knows nothing of the skill: a skill shot beats
            // the keeper far more often than the plain shot it was rated as, less so from far.
            getSkillShotRangeShare(distanceToGoal, skill) *
              (skillGoalBonus * SHOT_CONVERSION_BALANCE.skillBonusShare +
                (hasThunderShot
                  ? SHOT_SKILL_BALANCE.thunderGoalBonus
                  : hasKaiserShot
                    ? SHOT_SKILL_BALANCE.kaiserGoalBonus
                    : hasCrescentShot
                      ? CRESCENT_SHOT_BALANCE.goalBonus
                      : 0)),
          0.02,
          hasThunderShot ? SHOT_SKILL_BALANCE.thunderMaxGoalChance : SHOT_CONVERSION_BALANCE.maxGoalChance,
        )
      : goalChance;
  // logic.md 5.10 PB6 15: a Defensive Goalkeeper's close-range reflexes (none without the style).
  const effectiveGoalChance = targetSelection.metadata.isOnTarget
    ? keeper.playStyle
      ? applyKeeperStyleCloseSave({
          goalChance: anchoredGoalChance,
          active: getActiveStyleOf(keeper),
          distanceMeters: distanceToGoal,
          reflex: keeper.raw.stats.gkReflex,
        })
      : anchoredGoalChance
    : 0;
  const kaiserFreezeChance =
    hasKaiserShot && targetSelection.metadata.isOnTarget
      ? clamp(
          0.08 +
            targetSelection.metadata.saveDifficulty * 0.18 +
            clamp((shooterQuality - keeperQuality + 12) / 240, 0, 0.1),
          0.08,
          0.34,
        )
      : 0;
  const kaiserFreezeRoll =
    ((input.nextTick * 47 + input.shooter.userPlayerId * 19 + keeper.userPlayerId * 17) % 100) /
    100;
  const keeperFrozenByKaiser =
    hasKaiserShot && goalRoll >= effectiveGoalChance && kaiserFreezeRoll < kaiserFreezeChance;
  // logic.md 8.5 IG2–IG5: a charged keeper goes for a dangerous shot on target;
  // a shot that would have gone in is stopped with a stat-based chance.
  const ironGrip =
    targetSelection.metadata.isOnTarget &&
    (effectiveGoalChance >= IRON_GRIP_BALANCE.minGoalChance ||
      distanceToGoal <= IRON_GRIP_BALANCE.maxMeters) &&
    getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
  const ironGripSaves =
    ironGrip &&
    createDeterministicSkillRandom(input.nextTick * 71 + 13, keeper.userPlayerId)() <
      getIronGripRescueChance({ keeperQuality, shotSkill: skill });
  const isGoal = (goalRoll < effectiveGoalChance || keeperFrozenByKaiser) && !ironGripSaves;
  // IG1: every shot on target he faces builds the skill up.
  if (targetSelection.metadata.isOnTarget && !ironGrip) {
    addSkillCharge(keeper, EPlayerSkill.IRON_GRIP, IRON_GRIP_BALANCE.chargePerShotFaced);
  }
  const keeperSkill = ironGrip ? EPlayerSkill.IRON_GRIP : null;
  const goalKeeperAction = buildKeeperReactionAction({
    keeper,
    keeperPosition,
    shotTarget: targetSelection.metadata.finalTargetAfterError,
    possession: input.possession,
    outcome: "dive",
  });

  if (isGoal) {
    return {
      event: EMatchEvent.GOAL,
      label: getShotLabel(shotType, "goal", distanceToGoal),
      target: targetSelection.metadata.finalTargetAfterError,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        endTarget: targetSelection.metadata.finalTargetAfterError,
        possession: input.possession,
        outcome: "goal",
        shotType,
        skill,
        random: skillRandom,
      }),
      shotQuality,
      distanceToGoal,
      isGoal: true,
      keeper,
      skill,
      skillLabel: skill ? getSkillLabel(skill) : null,
      keeperSkill,
      keeperAction: keeperFrozenByKaiser ? null : goalKeeperAction,
      durationMsOverride: getMatchActionDurationMs({
        kind: "shot",
        distance: distanceToGoal,
        style: shotType,
        hasSkill: skill != null,
        outcome: "goal",
      }),
      shotMetadata: {
        ...targetSelection.metadata,
        expectedGoalValue: effectiveGoalChance,
        difficulty: clamp(targetSelection.metadata.difficulty + qualityEdge * 0.35, 0, 1),
        goalkeeperAction: keeperFrozenByKaiser ? "none" : "dive",
        goalkeeperTarget: keeperFrozenByKaiser ? keeperPosition : goalKeeperAction.target,
      },
    };
  }

  const savePoint = {
    x: clamp(
      lerp(targetSelection.metadata.finalTargetAfterError.x, keeperPosition.x, 0.22),
      36,
      64,
    ),
    y: clamp(goalY - attackDirectionValue * 4.8, 5, 95),
  };
  const reboundRandom = createDeterministicSkillRandom(
    input.nextTick * 41 + 17,
    input.shooter.userPlayerId * 3 + keeper.userPlayerId,
  );
  const isKeeperSave = targetSelection.metadata.isOnTarget;
  const catchRoll =
    ((input.nextTick * 43 + input.shooter.userPlayerId * 7 + keeper.userPlayerId * 31) % 100) / 100;
  const keeperCatchChance =
    calculateKeeperCatchChance({
      keeper,
      shooterQuality,
      keeperQuality,
      saveDifficulty: targetSelection.metadata.saveDifficulty,
      shotType,
      shotSpeed: targetSelection.metadata.shotSpeed,
      finalTarget: targetSelection.metadata.finalTargetAfterError,
      distanceMeters: distanceToGoal,
    }) *
    (hasThunderShot
      ? 0.55
      : hasKaiserShot
        ? 0.45
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.catchShare
          : 1);
  const isCaught =
    isKeeperSave &&
    catchRoll <
      (ironGrip
        ? getIronGripCatchChance(keeperCatchChance, keeper.raw.stats.gkKeeping)
        : keeperCatchChance);
  // S15–S17: where the ball goes depends on the shot and the keeper's hands.
  const parry =
    isKeeperSave && !isCaught
      ? resolveKeeperParry({
          shotTarget: targetSelection.metadata.finalTargetAfterError,
          savePoint,
          goalY,
          handling: getKeeperHandling(keeper),
          random: reboundRandom,
        })
      : null;
  // S18 / S19: some of the shots that beat the keeper hit the frame.
  const woodwork = isKeeperSave
    ? null
    : resolveWoodwork({
        aim: targetSelection.metadata.finalTargetAfterError,
        goalY,
        random: reboundRandom,
      });
  // logic.md 25.19 M1–M3: a shot that misses always carries over the goal line.
  const missEnd =
    isKeeperSave || woodwork
      ? null
      : carryMissBehindGoalLine(
          input.ball,
          targetSelection.metadata.finalTargetAfterError,
          input.possession,
        );
  const target = isKeeperSave
    ? (parry?.target ?? savePoint)
    : (woodwork?.target ?? missEnd ?? targetSelection.metadata.finalTargetAfterError);
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession: input.possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : goalKeeperAction;

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    outcome: parry?.outcome ?? woodwork?.outcome,
    label: isCaught
      ? getShotLabel(shotType, "catch", distanceToGoal)
      : woodwork
        ? `sut trung cot doc${woodwork.outcome === "S18" ? ", bong doi ra" : " roi ra ngoai"}`
        : `${getShotLabel(
            shotType,
            isKeeperSave ? "save" : "miss",
            distanceToGoal,
            missEnd != null && isOverTheBar(targetSelection.metadata.finalTargetAfterError),
          )}${getParryLabel(parry?.outcome)}`,
    target,
    ballPath: buildShotBallPath({
      from: input.ball,
      aimTarget: woodwork?.post ?? missEnd ?? targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : woodwork?.post,
      endTarget: target,
      possession: input.possession,
      outcome: isKeeperSave || woodwork ? "save" : "miss",
      shotType,
      skill,
      random: skillRandom,
    }),
    shotQuality,
    distanceToGoal,
    isGoal: false,
    keeper,
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
    keeperSkill,
    keeperAction,
    forceAttachBall: isCaught,
    durationMsOverride: getMatchActionDurationMs({
      kind: "shot",
      distance: distanceToGoal,
      style: shotType,
      hasSkill: skill != null,
      outcome: isCaught ? "catch" : isKeeperSave ? "save" : "miss",
    }),
    shotMetadata: {
      ...targetSelection.metadata,
      expectedGoalValue: effectiveGoalChance,
      isSaveable: isKeeperSave,
      ...(woodwork ? { missReason: "woodwork" } : {}),
      goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
      goalkeeperTarget: keeperAction.target,
    },
  };
}

/** logic.md 8.3 KS1–KS4: when a shooting skill fires and what it does. */
export const SHOT_SKILL_BALANCE = Object.freeze({
  maxMeters: 36,
  /** logic.md 8.2 SK5: windows wide enough for 2+ uses a match (were 0.28 / 0.6). */
  minAngleScore: 0.15,
  /** Not into a wall of defenders. */
  maxCoverage: 0.85,
  thunderBlockShare: 0.4,
  kaiserBlockShare: 0.5,
  // logic.md 8.2 SK8: the keeper reads a skill shot badly (SK7 had 0.45 / 0.5).
  thunderOpenGoalExponent: 0.25,
  kaiserOpenGoalExponent: 0.35,
  /** KS4: aim error of a skill shot. */
  errorShare: 0.5,
  /** KS5 / SK8: extra goal chance of an on-target skill shot, and the Thunder ceiling. */
  thunderGoalBonus: 0.3,
  kaiserGoalBonus: 0.18,
  thunderMaxGoalChance: 0.85,
  /** SK8: the bonus is full up to ~20 m and fades to 35 % from ~33 m. */
  bonusRangeMeters: 20,
  minBonusRangeShare: 0.35,
});

/** SK8: share of a skill shot's goal bonus kept at this distance. */
function getSkillShotRangeShare(distanceToGoal: number, skill?: EPlayerSkill | null): number {
  // The curler from the edge of the box keeps its full bonus further out.
  const fullMeters =
    skill === EPlayerSkill.CRESCENT_SHOT
      ? CRESCENT_SHOT_BALANCE.rangeFullMeters
      : SHOT_SKILL_BALANCE.maxMeters + 4;
  return clamp(
    (fullMeters - distanceToGoal) / SHOT_SKILL_BALANCE.bonusRangeMeters,
    SHOT_SKILL_BALANCE.minBonusRangeShare,
    1,
  );
}

function findShotBlocker(input: {
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
}): InternalLineupPlayer | null {
  return (
    input.defending
      .filter((player) => player.role !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          lane: distanceToSegment(position, input.from, input.to),
          ball: distance(position, input.from),
        };
      })
      .filter((item) => item.ball < 17)
      .sort((left, right) => left.lane - right.lane || left.ball - right.ball)[0]?.player ?? null
  );
}

function getShotDistanceDecisionScore(distanceToGoal: number, maxShotDistance: number) {
  const closeRangeMeters = 14;
  const range = Math.max(8, maxShotDistance - closeRangeMeters + 3);
  const rangeProgress = clamp((distanceToGoal - closeRangeMeters) / range, 0, 1);

  return clamp(1 - Math.pow(rangeProgress, 1.15), 0, 1);
}

function evaluateBetterShotPass(input: {
  shooter: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  currentShotQuality: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const goalCenter = { x: 50, y: goalY };
  const candidates = input.attacking.filter(
    (player) =>
      player.userPlayerId !== input.shooter.userPlayerId && normalizeRole(player.role) !== "GK",
  );

  return candidates.reduce(
    (best, teammate) => {
      const teammatePosition =
        input.previousPositionState.players.get(teammate.userPlayerId) ?? teammate.anchors;
      const role = normalizeRole(teammate.role);
      const teammateDistance = pitchDistanceMeters(teammatePosition, goalCenter);
      const maxDistance = getRoleMaxShotDistance(role, false) + 1.5;
      if (teammateDistance > maxDistance) return best;

      const passLane = evaluatePassLane({
        from: input.ball,
        to: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const shotLane = evaluateShotLane({
        from: teammatePosition,
        to: goalCenter,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const availability = evaluateTeammateAvailability({
        receiver: teammate,
        target: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const angle = evaluateShotAngle(teammatePosition, input.possession);
      const distanceValue = clamp((maxDistance + 4 - teammateDistance) / maxDistance, 0, 1);
      const centralBonus = clamp((18 - Math.abs(teammatePosition.x - 50)) / 18, 0, 0.16);
      const value = clamp(
        distanceValue * 0.34 +
          angle * 0.24 +
          shotLane.score * 0.18 +
          passLane.score * 0.14 +
          availability * 0.16 +
          centralBonus,
        0,
        1,
      );

      return value > best.score ? { score: value, receiver: teammate } : best;
    },
    { score: 0, receiver: null as InternalLineupPlayer | null },
  );
}

function getPenaltySpot(possession: Side): TrajectoryPoint {
  return { x: 50, y: possession === "home" ? 12 : 88 };
}

function choosePenaltyTaker(lineup: InternalLineupPlayer[]) {
  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => ({
        player,
        score:
          player.raw.stats.finish * 0.52 +
          player.raw.stats.balance * 0.18 +
          player.raw.stats.dribbling * 0.16 +
          player.raw.stats.vision * 0.08 +
          (normalizeRole(player.role) === "ST" ? 10 : normalizeRole(player.role) === "W" ? 5 : 0),
      }))
      .sort((left, right) => right.score - left.score)[0]?.player ?? null
  );
}

function chooseFreeKickTaker(
  lineup: InternalLineupPlayer[],
  spot: TrajectoryPoint,
  positionState: PositionState,
) {
  const side = lineup[0]?.side ?? "home";
  const shootingRange = distanceToAttackingGoal(side, spot) <= 34;

  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => {
        const playerPosition = getPlayerPosition(positionState, player);
        const technique = shootingRange
          ? player.raw.stats.finish * 0.52 +
            player.raw.stats.vision * 0.2 +
            player.raw.stats.balance * 0.14 +
            player.raw.stats.dribbling * 0.14
          : player.raw.stats.loftedPass * 0.42 +
            player.raw.stats.lowPass * 0.34 +
            player.raw.stats.vision * 0.24;
        // Technique dominates: the specialist walks over even from 25 m away.
        const proximity = clamp(18 - pitchDistanceMeters(playerPosition, spot), -10, 18);

        return { player, score: technique + proximity * 0.2 };
      })
      .sort((left, right) => right.score - left.score)[0]?.player ?? lineup[0]
  );
}

function findNearestOutfieldPlayer(
  lineup: InternalLineupPlayer[],
  spot: TrajectoryPoint,
  positionState: PositionState,
) {
  return (
    lineup
      .filter((player) => player.role !== "GK")
      .map((player) => ({
        player,
        distance: pitchDistanceMeters(getPlayerPosition(positionState, player), spot),
      }))
      .sort((left, right) => left.distance - right.distance)[0]?.player ?? null
  );
}

function shouldTakeQuickFreeKick(input: {
  possession: Side;
  spot: TrajectoryPoint;
  taker: InternalLineupPlayer | null;
  positionState: PositionState;
}) {
  if (!input.taker) return false;

  return (
    distanceToAttackingGoal(input.possession, input.spot) >=
      QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS &&
    pitchDistanceMeters(getPlayerPosition(input.positionState, input.taker), input.spot) <=
      QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS
  );
}

export const PENALTY_BALANCE = Object.freeze({
  woodworkShareOfMisses: 0.35,
  catchShare: 0.28,
});

function resolvePenaltyKickAction(input: {
  taker: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  possession: Side;
  nextTick: number;
}): {
  event: EMatchEvent.GOAL | EMatchEvent.GOALKEEPER_SAVE | EMatchEvent.SHOOT;
  label: string;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  nextOwner: InternalLineupPlayer;
  nextPossession: Side;
  highlightSide: Side;
  secondaryPlayerId: number | null;
  keeper: InternalLineupPlayer;
  isGoal: boolean;
  outcome?: MatchOutcomeCode;
  keeperAction: KeeperReactionAction;
  forceAttachBall?: boolean;
} {
  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const spot = getPenaltySpot(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const random = createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId);
  const keeperRandom = createDeterministicSkillRandom(input.nextTick + 7, keeper.userPlayerId);
  const shooterQuality =
    input.taker.raw.stats.finish * 0.58 +
    input.taker.raw.stats.balance * 0.18 +
    input.taker.raw.stats.dribbling * 0.14 +
    input.taker.raw.stats.vision * 0.1;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.42 +
    keeper.raw.stats.gkReflex * 0.32 +
    keeper.raw.stats.gkDiving * 0.18 +
    keeper.raw.stats.gkReach * 0.08;
  const sideTargets = [42.6, 46.8, 53.2, 57.4];
  const targetX = sideTargets[Math.floor(random() * sideTargets.length)] ?? 50;
  const target = { x: targetX, y: goalY };
  const missChance = clamp(0.18 - shooterQuality / 520, 0.04, 0.14);
  const saveChance = clamp(0.15 + (keeperQuality - shooterQuality + 10) / 360, 0.08, 0.34);
  const roll = random();
  const guessedSide = keeperRandom() > 0.5 ? 1 : -1;
  const dive = (outcome: KeeperReactionAction["outcome"], x: number, contact?: TrajectoryPoint) =>
    buildKeeperReactionAction({
      keeper,
      keeperPosition: { x: 50, y: goalY },
      // logic.md 25.37 LB5: a save is made where the ball meets his hands.
      shotTarget: contact ?? { x, y: goalY },
      possession: input.possession,
      outcome,
    });

  if (roll < missChance) {
    // T6: a third of the misses hit the frame and may come back into play.
    const woodwork =
      keeperRandom() < PENALTY_BALANCE.woodworkShareOfMisses
        ? resolveWoodwork({ aim: target, goalY, random: keeperRandom, share: 1 })
        : null;
    if (woodwork) {
      return {
        event: EMatchEvent.SHOOT,
        outcome: woodwork.outcome,
        label: `sut penalty trung cot doc${woodwork.outcome === "S18" ? ", bong doi ra" : ""}`,
        target: woodwork.target,
        ballPath: buildReboundPath({
          incoming: [spot],
          contact: woodwork.post,
          target: woodwork.target,
          frames: FRAMES_PER_ACTION,
        }),
        nextOwner: keeper,
        nextPossession: input.possession === "home" ? "away" : "home",
        highlightSide: input.possession,
        secondaryPlayerId: keeper.userPlayerId,
        keeper,
        isGoal: false,
        keeperAction: dive("dive", 50 + guessedSide * 6),
      };
    }
    const missSide = targetX < 50 ? -1 : 1;
    const missTarget = {
      x: clamp(targetX + missSide * (5 + random() * 4), -3, 103),
      y: goalY + attackDirection(input.possession) * (2.5 + random() * 3),
    };

    return {
      event: EMatchEvent.SHOOT,
      label: "sut penalty ra ngoai",
      target: missTarget,
      ballPath: buildPenaltyBallPath(spot, missTarget, input.possession),
      nextOwner: keeper,
      nextPossession: input.possession === "home" ? "away" : "home",
      highlightSide: input.possession,
      secondaryPlayerId: keeper.userPlayerId,
      keeper,
      isGoal: false,
      keeperAction: dive("dive", 50 + guessedSide * 6),
    };
  }

  if (roll < missChance + saveChance) {
    const savePoint = {
      x: lerp(targetX, 50, 0.15),
      y: goalY - attackDirection(input.possession) * 1.6,
    };
    const isCaught = keeperRandom() < PENALTY_BALANCE.catchShare;
    const parry = isCaught
      ? null
      : resolveKeeperParry({
          shotTarget: target,
          savePoint,
          goalY,
          handling: getKeeperHandling(keeper),
          random: keeperRandom,
        });
    const saveTarget = parry?.target ?? savePoint;

    return {
      event: EMatchEvent.GOALKEEPER_SAVE,
      outcome: parry?.outcome,
      forceAttachBall: isCaught,
      keeperAction: dive(isCaught ? "catch" : "parry", targetX, savePoint),
      label: isCaught
        ? "sut penalty bi thu mon bat gon"
        : `sut penalty bi thu mon can pha${getParryLabel(parry?.outcome)}`,
      target: saveTarget,
      ballPath: buildReboundPath({
        incoming: [spot],
        contact: savePoint,
        target: saveTarget,
        frames: FRAMES_PER_ACTION,
      }),
      nextOwner: keeper,
      nextPossession: input.possession === "home" ? "away" : "home",
      highlightSide: input.possession,
      secondaryPlayerId: keeper.userPlayerId,
      keeper,
      isGoal: false,
    };
  }

  return {
    event: EMatchEvent.GOAL,
    label: "sut penalty ghi ban",
    target,
    ballPath: buildPenaltyBallPath(spot, target, input.possession),
    nextOwner: input.taker,
    nextPossession: input.possession,
    highlightSide: input.possession,
    secondaryPlayerId: keeper.userPlayerId,
    keeper,
    isGoal: true,
    keeperAction: dive("dive", 50 + guessedSide * 6),
  };
}

function buildPenaltyBallPath(
  from: TrajectoryPoint,
  to: TrajectoryPoint,
  possession: Side,
): TrajectoryPoint[] {
  const direction = attackDirection(possession);
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const t = (index + 1) / FRAMES_PER_ACTION;
    const dip = Math.sin(Math.PI * t) * 0.7;
    return {
      x: clamp(lerp(from.x, to.x, t), -4, 104),
      y: clamp(lerp(from.y, to.y, t) - direction * dip, -4, 104),
    };
  });
}

function resolveFreeKickAction(input: {
  taker: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  nextTick: number;
  kind?: MatchRestart["kind"];
  wallPlayerIds?: number[];
  minute?: number;
  /** Goals ahead (negative: behind), from the kicking side. */
  lead?: number;
}): {
  event: EMatchEvent;
  label: string;
  decision: "shoot" | "pass";
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  nextOwner: InternalLineupPlayer;
  nextPossession: Side;
  secondaryPlayerId: number | null;
  wallPlayerIds: number[];
  distanceToGoal: number;
  isGoal: boolean;
  /** For outcomes credited to the defending side (a cleared delivery). */
  highlightSide?: Side;
  highlightActorId?: number;
  outcome?: MatchOutcomeCode;
  keeperAction?: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  loose?: LooseBallState;
  /** logic.md 25.13 F16: the pass's intent (to feet, through, lead). */
  passTargetIntent?: PassTargetIntent;
  /** F17: "short" (ground) or "long" (lofted), for its pace and drawing. */
  passStyle?: "short" | "long";
} {
  const goalY = input.possession === "home" ? 4 : 96;
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.ball);
  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const wall = {
    wallPlayerIds:
      input.wallPlayerIds ??
      selectFreeKickWall({
        defending: input.defending,
        ball: input.ball,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      }).wallPlayerIds,
  };
  const canShoot =
    input.kind !== "indirect_free_kick" && distanceToGoal <= 36 && distanceToGoal >= 10;
  const choice = chooseFreeKickOption({
    ...input,
    distanceToGoal,
    wallCount: wall.wallPlayerIds.length,
    canShoot,
  });
  const shouldShoot = choice === "shoot";

  if (shouldShoot) {
    const goalTarget = chooseShotTarget(input.ball, input.possession, input.nextTick);
    const shouldCurveFreeKick =
      wall.wallPlayerIds.length >= 3 &&
      distanceToGoal <= 26 &&
      Math.abs(goalTarget.x - input.ball.x) >= 4;
    const freeKickShotType: ShotType = shouldCurveFreeKick ? "PLACED_SHOT" : "POWER_SHOT";
    // Real direct free kicks: ~11 % from 18 m, ~8 % from 25 m, ~6 % from
    // 30 m; most of the rest hit the wall, go over or are saved (Phase 7).
    const balance = FREE_KICK_BALANCE;
    const goalChance = clamp(
      balance.goalAt18m -
        Math.max(0, distanceToGoal - 18) * balance.goalDropPerMeter +
        (input.taker.raw.stats.finish - 75) / 600 +
        (shouldCurveFreeKick ? 0.01 : 0) -
        wall.wallPlayerIds.length * 0.004,
      0.02,
      0.16,
    );
    const outcomeRandom = createDeterministicSkillRandom(
      input.nextTick * 19 + 5,
      input.taker.userPlayerId * 3 + 1,
    );
    const outcomeRoll = outcomeRandom();
    const isGoal = outcomeRoll < goalChance;
    const notGoalRoll = outcomeRandom();
    const hitsWall = !isGoal && wall.wallPlayerIds.length > 0 && notGoalRoll < balance.wallShare;
    const isSaved = !isGoal && !hitsWall && notGoalRoll < balance.wallShare + balance.saveShare;
    const wallPlayer = hitsWall
      ? input.defending.find((player) => player.userPlayerId === wall.wallPlayerIds[0]) ?? keeper
      : null;
    const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
    const saveTarget = {
      x: clamp(lerp(goalTarget.x, keeperPosition.x, 0.2), 38, 62),
      y: clamp(goalY - attackDirection(input.possession) * 4.5, 5, 95),
    };
    const missTarget = {
      x: clamp(goalTarget.x + (goalTarget.x < 50 ? -6 : 6), 30, 70),
      y: clamp(goalY + attackDirection(input.possession) * 2, 2, 98),
    };
    const isCaught = isSaved && outcomeRandom() < FREE_KICK_BALANCE.catchShare;
    const parry =
      isSaved && !isCaught
        ? resolveKeeperParry({
            shotTarget: goalTarget,
            savePoint: saveTarget,
            goalY,
            handling: getKeeperHandling(keeper),
            random: outcomeRandom,
          })
        : null;
    // T4: the wall sends the ball back into play or behind, it never keeps it.
    const wallPosition = wallPlayer
      ? getPlayerPosition(input.previousPositionState, wallPlayer)
      : null;
    const wallRebound = wallPosition
      ? resolveBlockedShot({ blocker: wallPosition, goalY, random: outcomeRandom })
      : null;
    const woodwork =
      !isGoal && !hitsWall && !isSaved
        ? resolveWoodwork({ aim: missTarget, goalY, random: outcomeRandom })
        : null;
    const contact = wallPosition ?? (isSaved ? saveTarget : (woodwork?.post ?? null));
    const target = isGoal
      ? goalTarget
      : (wallRebound?.target ??
        parry?.target ??
        woodwork?.target ??
        (isSaved ? saveTarget : missTarget));

    return {
      event: isGoal
        ? EMatchEvent.GOAL
        : hitsWall
          ? EMatchEvent.BLOCK
          : isSaved
            ? EMatchEvent.GOALKEEPER_SAVE
            : EMatchEvent.SHOOT,
      label: isGoal
        ? shouldCurveFreeKick
          ? "sut phat xoay ghi ban"
          : "sut phat cang ghi ban"
        : hitsWall
          ? "sut phat trung hang rao, bong bat ra"
          : isSaved
            ? `${shouldCurveFreeKick ? "sut phat xoay" : "sut phat cang"}, thu mon ${
                isCaught ? "bat gon" : "can pha"
              }${getParryLabel(parry?.outcome)}`
            : woodwork
              ? "sut phat trung cot doc"
              : "sut phat ra ngoai",
      outcome: wallRebound
        ? wallRebound.outcome === "S13"
          ? "S11"
          : wallRebound.outcome
        : (parry?.outcome ?? woodwork?.outcome),
      keeperAction:
        isGoal || hitsWall
          ? null
          : buildKeeperReactionAction({
              keeper,
              keeperPosition,
              shotTarget: isSaved ? saveTarget : goalTarget,
              possession: input.possession,
              outcome: isCaught ? "catch" : isSaved ? "parry" : "dive",
            }),
      forceAttachBall: isCaught,
      forceLooseBall: !isCaught && !isGoal,
      loose: { source: "shot", side: input.possession },
      decision: "shoot",
      target,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: contact ?? goalTarget,
        impactTarget: contact ?? undefined,
        endTarget: target,
        possession: input.possession,
        outcome: isGoal ? "goal" : contact ? "save" : "miss",
        shotType: freeKickShotType,
        skill: null,
        random: createDeterministicSkillRandom(input.nextTick, input.taker.userPlayerId),
      }),
      nextOwner: isGoal ? input.taker : (wallPlayer ?? keeper),
      nextPossession: isGoal ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: keeper.userPlayerId,
      wallPlayerIds: wall.wallPlayerIds,
      distanceToGoal,
      isGoal,
    };
  }

  // Within crossing range a free kick is delivered into the box for the best
  // header, and defenders can clear it (Phase 7).
  if (choice === "cross") {
    // Near post, penalty spot or far post (logic.md 25.13).
    const spotRandom = createDeterministicSkillRandom(
      input.nextTick * 43 + 17,
      input.taker.userPlayerId,
    );
    const spots = FREE_KICK_BALANCE.crossSpots;
    let spotRoll = spotRandom() * spots.reduce((sum, spot) => sum + spot.weight, 0);
    const spot = spots.find((item) => (spotRoll -= item.weight) < 0) ?? spots[0];
    const nearSide = input.ball.x < 50 ? -1 : 1;
    const deliveryTarget = {
      x: clamp(50 + nearSide * spot.nearOffset, 38, 62),
      y: clamp(goalY - attackDirection(input.possession) * spot.depth, 6, 94),
    };
    const header =
      input.attacking
        .filter((player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK")
        .map((player) => ({
          player,
          score:
            getCornerAerialRating(player) -
            distance(getPlayerPosition(input.previousPositionState, player), deliveryTarget) * 0.6,
        }))
        .sort((left, right) => right.score - left.score)[0]?.player ?? input.taker;
    const clearer =
      input.defending
        .filter((player) => player.role !== "GK")
        .map((player) => ({
          player,
          score:
            getCornerDefensiveAerialRating(player) -
            distance(getPlayerPosition(input.previousPositionState, player), deliveryTarget) * 0.6,
        }))
        .sort((left, right) => right.score - left.score)[0]?.player ?? keeper;
    const deliveryQuality =
      (input.taker.raw.stats.loftedPass * 0.6 + input.taker.raw.stats.vision * 0.4) / 100;
    const winChance = clamp(
      FREE_KICK_BALANCE.deliveryWinBase +
        (getCornerAerialRating(header) - getCornerDefensiveAerialRating(clearer)) / 160 +
        (deliveryQuality - 0.75) * 0.4 -
        Math.max(0, distanceToGoal - FREE_KICK_BALANCE.crossAccurateMeters) *
          FREE_KICK_BALANCE.crossAccuracyDropPerMeter,
      0.12,
      0.65,
    );
    const won =
      createDeterministicSkillRandom(input.nextTick * 23 + 9, header.userPlayerId)() < winChance;
    // A3: the defender heads it away and the ball is loose, not at his feet.
    const clearance = won
      ? null
      : resolveClearanceTarget({
          from: deliveryTarget,
          ownGoalY: goalY,
          kind: "header",
          quality: getCornerDefensiveAerialRating(clearer) / 110,
          pressure: 0.6,
          random: createDeterministicSkillRandom(input.nextTick * 23 + 31, clearer.userPlayerId),
        });
    const landing = clearance?.target ?? deliveryTarget;
    return {
      event: won ? EMatchEvent.PASS : EMatchEvent.INTERCEPTION,
      label: won ? `da phat treo vao cho ${header.shortName}` : `da phat bi ${clearer.shortName} pha ra`,
      decision: "pass",
      target: landing,
      ballPath: clearance
        ? buildReboundPath({
            incoming: [input.ball],
            contact: deliveryTarget,
            target: landing,
            frames: FRAMES_PER_ACTION,
          })
        : pathBetween(input.ball, landing),
      nextOwner: won ? header : clearer,
      nextPossession: won ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: won ? header.userPlayerId : clearer.userPlayerId,
      wallPlayerIds: wall.wallPlayerIds,
      distanceToGoal,
      isGoal: false,
      ...(won
        ? {}
        : {
            highlightSide: (input.possession === "home" ? "away" : "home") as Side,
            highlightActorId: clearer.userPlayerId,
            outcome: (clearance?.result === "C13" ? "A4" : "A3") as MatchOutcomeCode,
            forceLooseBall: true,
            loose: { source: "clearance" as const, side: oppositeSide(input.possession) },
          }),
    };
  }

  // A short free kick goes to the man waiting next to the ball (25.13); F18:
  // the freer of the near men is preferred, the nearer still counts.
  const shortOption =
    choice === "short" && distanceToGoal <= FREE_KICK_BALANCE.deliveryRangeMeters
      ? (input.attacking
          .filter(
            (player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK",
          )
          .map((player) => {
            const position = getPlayerPosition(input.previousPositionState, player);
            const freedom = Math.min(
              ...input.defending.map((defender) =>
                distance(getPlayerPosition(input.previousPositionState, defender), position),
              ),
            );
            const gap = distance(position, input.ball);
            return {
              player,
              gap,
              score:
                clamp(
                  (freedom - FREE_KICK_BALANCE.shortFreedomMin) / FREE_KICK_BALANCE.shortFreedomSpan,
                  0,
                  1,
                ) - gap / FREE_KICK_BALANCE.shortGapScale,
            };
          })
          .filter((item) => item.gap >= 4 && item.gap <= 18)
          .sort((left, right) => right.score - left.score || left.gap - right.gap)[0]?.player ??
        null)
      : null;
  const receiver =
    shortOption ??
    input.attacking
      .filter((player) => player.userPlayerId !== input.taker.userPlayerId && player.role !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        const freedom = Math.min(
          ...input.defending.map((defender) =>
            distance(getPlayerPosition(input.previousPositionState, defender), position),
          ),
        );
        return {
          player,
          score:
            evaluateTacticalAdvantage({
              receiver: player,
              from: input.ball,
              to: position,
              possession: input.possession,
            }) +
            clamp((35 - distance(position, input.ball)) / 40, 0, 0.4) +
            // F18: a free man is worth more than a marked one for a set ball.
            clamp((freedom - 3) / 12, 0, 0.5),
        };
      })
      .sort((left, right) => right.score - left.score)[0]?.player ?? input.taker;
  const passTarget = getDebugPassTarget({
    receiver,
    receiverPreviousPosition:
      input.previousPositionState.players.get(receiver.userPlayerId) ?? receiver.anchors,
    ball: input.ball,
    tick: input.nextTick,
    possession: input.possession,
    preferProgressive: false,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });

  return {
    event: EMatchEvent.PASS,
    label:
      input.kind === "indirect_free_kick"
        ? "da phat gian tiep phoi hop"
        : shortOption
          ? `da phat ngan cho ${receiver.shortName}`
          : distanceToGoal > 34
            ? "da phat xa trien khai bong"
            : "da phat phoi hop",
    decision: "pass",
    target: passTarget.target,
    ballPath: pathBetween(input.ball, passTarget.target),
    nextOwner: receiver,
    nextPossession: input.possession,
    secondaryPlayerId: receiver.userPlayerId,
    wallPlayerIds: wall.wallPlayerIds,
    distanceToGoal,
    isGoal: false,
    // F16 / F17: he waits for a ball to his feet; short balls are ground passes.
    passTargetIntent: passTarget.intent,
    passStyle:
      distance(input.ball, passTarget.target) <= FREE_KICK_BALANCE.groundPassMaxUnits
        ? "short"
        : "long",
  };
}

/**
 * logic.md 25.13: shot, cross or short free kick. Weights by distance (F1–F6)
 * times the multipliers F7–F15, drawn with a deterministic random.
 */
function chooseFreeKickOption(input: {
  taker: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  nextTick: number;
  kind?: MatchRestart["kind"];
  distanceToGoal: number;
  wallCount: number;
  canShoot: boolean;
  minute?: number;
  lead?: number;
}): "shoot" | "cross" | "short" {
  const balance = FREE_KICK_BALANCE;
  const band = balance.choiceBands.find((item) => input.distanceToGoal <= item.maxMeters);
  if (!band || input.kind === "indirect_free_kick") return "short";
  const stats = input.taker.raw.stats;
  const isWide = Math.abs(input.ball.x - 50) * 0.68 > balance.wideOffsetMeters;
  const goalChance =
    balance.goalAt18m -
    Math.max(0, input.distanceToGoal - 18) * balance.goalDropPerMeter +
    (stats.finish - 75) / 600 -
    input.wallCount * 0.004;
  const shotSkill = (input.taker.raw.skills ?? []).some(
    (skill) => skill === EPlayerSkill.SHOOT_THUNDER || skill === EPlayerSkill.KAISER_SHOT,
  );
  const commitment = clamp(
    Number(
      input.attacking.find((player) => player.teamTactics)?.teamTactics?.freeKickCommitment ?? 0.5,
    ),
    0,
    1,
  );
  const outfield = (lineup: InternalLineupPlayer[]) =>
    lineup.filter(
      (player) => normalizeRole(player.role) !== "GK" && player.userPlayerId !== input.taker.userPlayerId,
    );
  const bestHeader = Math.max(0, ...outfield(input.attacking).map(getCornerAerialRating));
  const bestClearer = Math.max(0, ...outfield(input.defending).map(getCornerDefensiveAerialRating));
  const late = (input.minute ?? 0) >= 80;
  const lead = input.lead ?? 0;

  let shoot =
    input.canShoot && goalChance >= balance.minimumShotGoalChance
      ? band.shoot *
        (isWide ? 0.15 : 1) *
        (stats.finish >= 85 ? 1.6 : stats.finish < 65 ? 0.4 : 1) *
        (shotSkill ? 1.3 : 1)
      : 0;
  let cross =
    band.cross *
    (isWide ? 1.4 : 1) *
    (stats.loftedPass >= 80 ? 1.2 : stats.loftedPass < 60 ? 0.7 : 1) *
    (bestHeader - bestClearer >= 8 ? 1.3 : bestHeader - bestClearer <= -8 ? 0.7 : 1) *
    (commitment >= 0.7 ? 1.3 : commitment <= 0.3 ? 0.7 : 1);
  let short = band.short * (commitment >= 0.7 ? 0.8 : commitment <= 0.3 ? 1.3 : 1);
  if (late && lead < 0) {
    shoot *= 1.2;
    cross *= 1.3;
    short *= 0.6;
  } else if (late && lead > 0) {
    shoot *= 0.7;
    cross *= 0.8;
    short *= 1.5;
  }
  const roll =
    createDeterministicSkillRandom(input.nextTick * 37 + 11, input.taker.userPlayerId)() *
    (shoot + cross + short);
  if (roll < shoot) return "shoot";
  return roll < shoot + cross ? "cross" : "short";
}

export { KEEPER_CLAIM_BALANCE };

function mapUtilityShotType(
  style: AttackingShotStyle,
  hasThunderShot: boolean,
  hasKaiserShot: boolean,
): ShotType {
  if (style === "placed") return "PLACED_SHOT";
  if (style === "first_time") return "FIRST_TIME_SHOT";
  if (style === "header") return "HEADER_SHOT";
  if (style === "long_range" || style === "power") {
    if (hasKaiserShot) return "KAISER_SHOT";
    return hasThunderShot ? "POWER_SHOT" : "POWER_SHOT";
  }
  return "LOW_DRIVEN_SHOT";
}

function createPlayerMotion(input: {
  current: TrajectoryPoint;
  next: TrajectoryPoint;
  target: TrajectoryPoint;
  intent: PlayerMoveIntent;
}): PlayerMotion {
  const dx = input.target.x - input.current.x;
  const dy = input.target.y - input.current.y;
  const length = Math.hypot(dx, dy);

  return {
    fromX: clamp(input.current.x, 0, 100),
    fromY: clamp(input.current.y, 0, 100),
    toX: clamp(input.next.x, 0, 100),
    toY: clamp(input.next.y, 0, 100),
    intent: input.intent,
    directionX: length > 0 ? Number((dx / length).toFixed(4)) : 0,
    directionY: length > 0 ? Number((dy / length).toFixed(4)) : 0,
    targetX: clamp(input.target.x, 0, 100),
    targetY: clamp(input.target.y, 0, 100),
  };
}

/** Frames in which the ball is dead and the players take up their positions. */
/**
 * logic.md 25.34 BU1 / BU2: on the frame the team wins the ball its
 * midfielders offer short options at once instead of running to the attacking
 * shape; the carrier's first decision then replaces these intents.
 */
function getRecoverySupportIntents(input: {
  matchStep: MatchStep;
  possession: Side;
  ball: TrajectoryPoint;
  ballOwner: InternalLineupPlayer;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  tick: number;
  highlight: MatchSnapshot["highlight"];
  setPieceTargetsOverride?: Map<number, SetPiecePlayerTarget>;
  positionState: PositionState;
}): AttackingIntent[] {
  if (
    input.matchStep !== "play" ||
    isRestartSetupEvent(input.highlight.event) ||
    (input.setPieceTargetsOverride?.size ?? 0) > 0
  ) {
    return [];
  }
  const team = input.possession === "home" ? input.homeLineup : input.awayLineup;
  const opponents = input.possession === "home" ? input.awayLineup : input.homeLineup;
  const ownsBall = input.ballOwner.side === input.possession;
  const plans = planRecoverySupport({
    side: input.possession,
    ball: input.ball,
    carrierId: ownsBall ? input.ballOwner.userPlayerId : -1,
    carrierRole: ownsBall ? input.ballOwner.role : undefined,
    players: team
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => ({
        id: player.userPlayerId,
        role: player.role,
        position: getPlayerPosition(input.positionState, player),
        formationAnchor: player.anchors,
        awareness: getAttackAwarenessShare(player),
      })),
    opponents: opponents.map((player) => getPlayerPosition(input.positionState, player)),
    random: (playerId) => createDeterministicSkillRandom(input.tick * 71 + 13, playerId)(),
  });
  return plans.map(
    (plan): AttackingIntent => ({
      playerId: plan.playerId,
      runType: "SUPPORT",
      communication: "offer_support",
      target: plan.target,
      priority: plan.duty === "connector" ? 88 : plan.duty === "anchor" ? 84 : 70,
      expiresAtTick: input.tick + RECOVERY_SUPPORT_BALANCE.holdTicks,
      supportRole: plan.duty === "advanced" ? "ForwardOption" : "BallSupport",
      midfieldDuty: plan.duty,
      isUrgent: plan.urgent,
    }),
  );
}

function isRestartSetupEvent(event: EMatchEvent | null) {
  return (
    isOutOfPlayRestartEvent(event) ||
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.PENALTY
  );
}

function isOutOfPlayRestartEvent(event: EMatchEvent | null) {
  return (
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.GOAL_KICK
  );
}

function getOutOfPlayProbeBall(snapshot: MatchSnapshot): TrajectoryPoint {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  if (isOutOfPlayBall(current) || snapshot.ball.ownerPlayerId != null) return current;

  const event = snapshot.highlight?.event ?? null;
  const canRollOut =
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.BLOCK ||
    event === EMatchEvent.SKILL_USED ||
    event === EMatchEvent.TACKLE ||
    event === EMatchEvent.SLIDE_TACKLE ||
    event === EMatchEvent.INTERCEPTION ||
    event === EMatchEvent.SHOOT;
  if (!canRollOut) return current;

  const projected = advanceLooseBall(snapshot);
  return isOutOfPlayBall(projected) ? projected : current;
}

function resolveOutOfPlayEvent(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  positionState: PositionState;
}): {
  event: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  label: string;
  restartSide: Side;
  taker: InternalLineupPlayer;
  spot: TrajectoryPoint;
} | null {
  const ball = getOutOfPlayProbeBall(input.latestTick);
  const allLineups = { home: input.homeLineup, away: input.awayLineup };
  const allPlayers = [...input.homeLineup, ...input.awayLineup];
  const keeperTouchSide =
    input.latestTick.highlight?.event === EMatchEvent.GOALKEEPER_SAVE
      ? (input.latestTick.possession ??
        allPlayers.find(
          (player) =>
            (player.userPlayerId === input.latestTick.highlight?.actorPlayerId ||
              player.userPlayerId === input.latestTick.highlight?.secondaryPlayerId) &&
            normalizeRole(player.role) === "GK",
        )?.side ??
        null)
      : null;
  const lastTouchSide =
    input.latestTick.ball.lastTouchSide ??
    keeperTouchSide ??
    input.latestTick.highlight?.teamSide ??
    input.latestTick.possession ??
    "home";

  if (ball.y <= 4.2 || ball.y >= 95.8) {
    const defendingGoalSide: Side = ball.y <= 4.2 ? "away" : "home";
    const attackingSide: Side = defendingGoalSide === "home" ? "away" : "home";
    const isCorner = lastTouchSide === defendingGoalSide;
    const restartSide = isCorner ? attackingSide : defendingGoalSide;
    const spot = isCorner
      ? { x: ball.x < 50 ? 4 : 96, y: defendingGoalSide === "away" ? 4 : 96 }
      : { x: 50, y: defendingGoalSide === "away" ? 9 : 91 };
    const taker = isCorner
      ? // logic.md 8.2 AC6: the team's specialist crosser takes the corners.
        (allLineups[restartSide].find(
          (player) => player.role !== "GK" && player.raw.skills.includes(EPlayerSkill.ARC_CROSS),
        ) ??
        findNearestPlayer(
          allLineups[restartSide],
          spot,
          (player) => player.role !== "GK",
          input.positionState,
        ) ??
        allLineups[restartSide][0])
      : (allLineups[restartSide].find((player) => player.role === "GK") ??
        allLineups[restartSide][0]);

    return {
      event: isCorner ? EMatchEvent.CORNER_KICK : EMatchEvent.GOAL_KICK,
      label: isCorner
        ? `${restartSide === "home" ? "Home" : "Away"} duoc phat goc`
        : `${restartSide === "home" ? "Home" : "Away"} phat bong len`,
      restartSide,
      taker,
      spot,
    };
  }

  if (ball.x <= 4.2 || ball.x >= 95.8) {
    const restartSide: Side = lastTouchSide === "home" ? "away" : "home";
    const spot = { x: ball.x <= 4.2 ? 4 : 96, y: clamp(ball.y, 6, 94) };
    const taker =
      findNearestPlayer(
        allLineups[restartSide],
        spot,
        (player) => player.role !== "GK",
        input.positionState,
      ) ?? allLineups[restartSide][0];
    return {
      event: EMatchEvent.THROW_IN,
      label: `${restartSide === "home" ? "Home" : "Away"} duoc nem bien`,
      restartSide,
      taker,
      spot,
    };
  }

  return null;
}

function resolveOutOfPlayRestart(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): {
  event: EMatchEvent.PASS;
  deadBallEvent: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  label: string;
  possession: Side;
  taker: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  target: TrajectoryPoint;
  passStyle: PassStyle;
  variant: string;
  /** Crossed into the box: the next frame resolves the aerial duel. */
  isCornerCross: boolean;
  outcome?: MatchOutcomeCode;
} {
  const deadBallEvent =
    input.latestTick.highlight?.event === EMatchEvent.CORNER_KICK ||
    input.latestTick.highlight?.event === EMatchEvent.GOAL_KICK
      ? input.latestTick.highlight.event
      : EMatchEvent.THROW_IN;
  const possession = input.latestTick.possession ?? "home";
  const lineup = possession === "home" ? input.homeLineup : input.awayLineup;
  const opponentLineup = possession === "home" ? input.awayLineup : input.homeLineup;
  const taker =
    lineup.find((player) => player.userPlayerId === input.latestTick.highlight?.actorPlayerId) ??
    findNearestPlayer(
      lineup,
      input.latestTick.ball,
      (player) => deadBallEvent === EMatchEvent.GOAL_KICK || player.role !== "GK",
    ) ??
    lineup[0];
  const direction = attackDirection(possession);
  const spot = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const attackers = toRestartPlayers(lineup, input.previousPositionState);
  const defenders = toRestartPlayers(opponentLineup, input.previousPositionState);
  const random = createDeterministicSkillRandom(input.nextTick * 67 + 29, taker.userPlayerId);
  const findPlayer = (id: number) => lineup.find((player) => player.userPlayerId === id) ?? taker;

  if (deadBallEvent === EMatchEvent.CORNER_KICK) {
    const shortOption = assignCornerRoles({
      attacking: lineup,
      defending: opponentLineup,
      possession,
      ball: spot,
      takerId: taker.userPlayerId,
      positionState: input.previousPositionState,
    }).attackers.find((item) => item.short)?.player;
    const shortPosition = shortOption
      ? getPlayerPosition(input.previousPositionState, shortOption)
      : null;
    if (
      shortOption &&
      shortPosition &&
      distance(shortPosition, spot) <= 24 &&
      shouldPlayShortCorner({ option: shortPosition, defenders, random })
    ) {
      return {
        event: EMatchEvent.PASS,
        deadBallEvent,
        label: `${taker.shortName} choi bong ngan tu goc san cho ${shortOption.shortName}`,
        possession,
        taker,
        receiver: shortOption,
        target: shortPosition,
        passStyle: "short",
        variant: "short",
        isCornerCross: false,
      };
    }
    const boxTarget = getCornerDeliveryTarget({
      cornerSpot: input.latestTick.ball,
      possession,
      nextTick: input.nextTick,
    });
    const cornerRunnerCount = getSetPieceRunnerCount(lineup, "cornerCommitment");
    const eligibleReceiverIds = new Set(
      lineup
        .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
        .sort((left, right) => getCornerAerialRating(right) - getCornerAerialRating(left))
        .slice(0, cornerRunnerCount)
        .map((player) => player.userPlayerId),
    );
    const receiver =
      lineup
        .filter((player) => player.userPlayerId !== taker.userPlayerId && player.role !== "GK")
        .filter((player) => eligibleReceiverIds.has(player.userPlayerId))
        .map((player) => ({
          player,
          score:
            distance(getPlayerPosition(input.previousPositionState, player), boxTarget) -
            getCornerAerialRating(player) * 0.08,
        }))
        .sort((left, right) => left.score - right.score)[0]?.player ?? taker;

    return {
      event: EMatchEvent.PASS,
      deadBallEvent,
      label: `${taker.shortName} treo bong phat goc cho ${receiver.shortName}`,
      possession,
      taker,
      receiver,
      target: boxTarget,
      passStyle: "cross",
      variant: "cross",
      isCornerCross: true,
    };
  }

  if (deadBallEvent === EMatchEvent.GOAL_KICK) {
    const goalKick = chooseGoalKick({
      spot,
      direction,
      attackers,
      defenders,
      takerId: taker.userPlayerId,
      directness: lineup.find((player) => player.teamTactics)?.teamTactics?.directness ?? 0.5,
      random,
    });
    const receiver = goalKick ? findPlayer(goalKick.receiverId) : taker;
    const isLong = goalKick?.kind === "long";
    return {
      event: EMatchEvent.PASS,
      deadBallEvent,
      label: `${taker.shortName} ${
        isLong ? "phat bong dai len cho" : "phat bong ngan cho"
      } ${receiver.shortName}`,
      possession,
      taker,
      receiver,
      target: goalKick?.target ?? spot,
      passStyle: isLong ? "long" : "short",
      variant: goalKick?.kind ?? "short",
      isCornerCross: false,
      outcome: "T2",
    };
  }

  const throwIn = chooseThrowIn({
    spot,
    direction,
    attackers,
    defenders,
    takerId: taker.userPlayerId,
    random,
  });
  const receiver = throwIn ? findPlayer(throwIn.receiverId) : taker;
  const throwLabel =
    throwIn?.kind === "long"
      ? "nem bien xa vao vong cam cho"
      : throwIn?.kind === "line"
        ? "nem doc bien cho"
        : throwIn?.kind === "back"
          ? "nem bien ve cho"
          : "nem bien cho";
  return {
    event: EMatchEvent.PASS,
    deadBallEvent,
    label: `${taker.shortName} ${throwLabel} ${receiver.shortName}`,
    possession,
    taker,
    receiver,
    target: throwIn?.target ?? spot,
    passStyle: throwIn?.kind === "long" ? "cross" : "short",
    variant: throwIn?.kind ?? "short",
    isCornerCross: false,
    outcome: "T1",
  };
}

function isCornerDeliverySnapshot(snapshot: MatchSnapshot) {
  return (
    snapshot.highlight?.event === EMatchEvent.PASS &&
    snapshot.highlight.label.toLowerCase().includes("phat goc")
  );
}

function resolveCornerDeliveryResult(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): CornerDeliveryResult | null {
  if (!isCornerDeliverySnapshot(input.latestTick)) return null;

  const possession = input.latestTick.possession ?? input.latestTick.highlight.teamSide ?? "home";
  const attacking = possession === "home" ? input.homeLineup : input.awayLineup;
  const defending = possession === "home" ? input.awayLineup : input.homeLineup;
  const deliveryPoint = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const keeper = defending.find((player) => normalizeRole(player.role) === "GK") ?? defending[0];
  const intendedReceiver =
    attacking.find(
      (player) => player.userPlayerId === input.latestTick.highlight.secondaryPlayerId,
    ) ?? null;
  const attacker =
    intendedReceiver ??
    attacking
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          score: distance(position, deliveryPoint) * 6.5 - getCornerAerialRating(player) * 0.1,
        };
      })
      .sort((left, right) => left.score - right.score)[0]?.player ??
    attacking[0];
  const nearestDefender =
    defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          position,
          distanceToDelivery: distance(position, deliveryPoint),
        };
      })
      .sort((left, right) => left.distanceToDelivery - right.distanceToDelivery)[0] ?? null;
  const attackerPosition = getPlayerPosition(input.previousPositionState, attacker);
  const attackerScore =
    getCornerAerialRating(attacker) -
    distance(attackerPosition, deliveryPoint) * 5.5 +
    (intendedReceiver?.userPlayerId === attacker.userPlayerId ? 12 : 0) +
    // logic.md 8.2 AC6: an Arc Cross corner is whipped onto the runner.
    (input.latestTick.highlight?.skill === EPlayerSkill.ARC_CROSS
      ? ARC_CROSS_BALANCE.cornerDuelBonus
      : 0);
  const defenderScore = nearestDefender
    ? getCornerDefensiveAerialRating(nearestDefender.player) -
      nearestDefender.distanceToDelivery * 5.3 +
      5
    : 0;
  const duelRoll =
    ((input.nextTick * 29 +
      attacker.userPlayerId * 17 +
      (nearestDefender?.player.userPlayerId ?? 3)) %
      100) /
    100;

  const ownGoalY = possession === "home" ? 4 : 96;
  const keeperClaim = resolveKeeperAerialClaim({
    keeper,
    keeperPosition: getPlayerPosition(input.previousPositionState, keeper),
    landing: deliveryPoint,
    ownGoalY,
    crowd: 3,
    random: createDeterministicSkillRandom(input.nextTick * 53 + 5, keeper.userPlayerId),
  });
  if (keeperClaim) {
    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: keeperClaim.outcome,
      label: keeperClaim.caught
        ? `${keeper.shortName} lao ra bat bong bong`
        : `${keeper.shortName} dam bong ra xa`,
      actor: keeper,
      secondaryPlayerId: attacker.userPlayerId,
      possession: keeper.side,
      target: keeperClaim.target,
      ballPath: pathBetween(deliveryPoint, keeperClaim.target),
      nextOwner: keeper,
      isGoal: false,
      keeperAction: {
        playerId: keeper.userPlayerId,
        state: "KEEPER_CATCH",
        target: deliveryPoint,
        outcome: "catch",
      },
      forceAttachBall: keeperClaim.caught,
      forceLooseBall: !keeperClaim.caught,
      loose: { source: "clearance", side: keeper.side },
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: { cornerOutcome: keeperClaim.caught ? "keeper_claim" : "keeper_punch" },
    };
  }

  if (nearestDefender && defenderScore + duelRoll * 18 > attackerScore + 8) {
    // A3 / A4: headed away, behind or into touch; the second ball is open.
    const clearance = resolveClearanceTarget({
      from: deliveryPoint,
      ownGoalY,
      kind: "header",
      quality: getCornerDefensiveAerialRating(nearestDefender.player) / 110,
      pressure: 0.6,
      random: createDeterministicSkillRandom(
        input.nextTick * 43 + 7,
        nearestDefender.player.userPlayerId,
      ),
    });
    const clearTarget = clearance.target;

    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: clearance.result === "C13" ? "A4" : "A3",
      forceLooseBall: true,
      loose: { source: "clearance", side: nearestDefender.player.side },
      label: `${nearestDefender.player.shortName} danh dau pha bong tu phat goc`,
      actor: nearestDefender.player,
      secondaryPlayerId: attacker.userPlayerId,
      possession: nearestDefender.player.side,
      target: clearTarget,
      ballPath: pathBetween(deliveryPoint, clearTarget),
      nextOwner: nearestDefender.player,
      isGoal: false,
      keeperAction: null,
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: {
        cornerOutcome: "clearance",
        aerialWinnerPlayerId: nearestDefender.player.userPlayerId,
        aerialLoserPlayerId: attacker.userPlayerId,
      },
    };
  }

  const random = createDeterministicSkillRandom(input.nextTick, attacker.userPlayerId);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressureDistance = nearestDefender?.distanceToDelivery ?? 9;
  const pressure = {
    distance: pressureDistance,
    score: clamp((8 - pressureDistance) / 7, 0, 1),
  };
  const distanceToGoal = distanceToAttackingGoal(possession, deliveryPoint);
  const angleScore = evaluateShotAngle(deliveryPoint, possession);
  const shotType: ShotType = "FIRST_TIME_SHOT";
  const targetSelection = chooseShotTargetPlan({
    shooter: attacker,
    defending,
    possession,
    ball: deliveryPoint,
    previousPositionState: input.previousPositionState,
    keeperPosition,
    shotType,
    pressure,
    distanceToGoal,
    angleScore,
    random,
  });
  const attackerQuality =
    attacker.raw.stats.heading * 0.28 +
    attacker.raw.stats.jumping * 0.14 +
    attacker.raw.stats.balance * 0.28 +
    attacker.raw.stats.speed * 0.12 +
    attacker.raw.stats.acceleration * 0.08 +
    getCornerAerialRating(attacker) * 0.1;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const aerialEdge = clamp((attackerScore - defenderScore) / 90, -0.08, 0.16);
  const goalChance = clamp(
    targetSelection.metadata.expectedGoalValue +
      aerialEdge +
      clamp((attackerQuality - keeperQuality + 12) / 180, -0.04, 0.14) +
      (distanceToGoal <= 13 ? 0.08 : 0.02) -
      pressure.score * 0.07,
    targetSelection.metadata.isOnTarget ? 0.03 : 0,
    distanceToGoal <= 10 ? 0.5 : 0.36,
  );
  const goalRoll =
    ((input.nextTick * 37 + attacker.userPlayerId * 23 + keeper.userPlayerId * 11) % 100) / 100;
  const isGoal = targetSelection.metadata.isOnTarget && goalRoll < goalChance;
  const keeperDive = buildKeeperReactionAction({
    keeper,
    keeperPosition,
    shotTarget: targetSelection.metadata.finalTargetAfterError,
    possession,
    outcome: "dive",
  });

  if (isGoal) {
    return {
      event: EMatchEvent.GOAL,
      label: `${attacker.shortName} danh dau tu phat goc ghi ban`,
      actor: attacker,
      secondaryPlayerId: keeper.userPlayerId,
      possession,
      target: targetSelection.metadata.finalTargetAfterError,
      ballPath: buildShotBallPath({
        from: deliveryPoint,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        endTarget: targetSelection.metadata.finalTargetAfterError,
        possession,
        outcome: "goal",
        shotType,
        skill: null,
        random,
      }),
      nextOwner: attacker,
      isGoal: true,
      keeperAction: keeperDive,
      durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
      payload: {
        cornerOutcome: "header_goal",
        shotMetadata: {
          ...targetSelection.metadata,
          expectedGoalValue: goalChance,
          goalkeeperAction: "dive",
          goalkeeperTarget: keeperDive.target,
        },
      },
    };
  }

  const isKeeperSave = targetSelection.metadata.isOnTarget;
  const savePoint = {
    x: clamp(lerp(targetSelection.metadata.finalTargetAfterError.x, keeperPosition.x, 0.2), 36, 64),
    y: clamp((possession === "home" ? 4 : 96) - attackDirection(possession) * 4.6, 5, 95),
  };
  const catchChance = isKeeperSave
    ? calculateKeeperCatchChance({
        keeper,
        shooterQuality: attackerQuality,
        keeperQuality,
        saveDifficulty: targetSelection.metadata.saveDifficulty,
        shotType,
        shotSpeed: targetSelection.metadata.shotSpeed,
        finalTarget: targetSelection.metadata.finalTargetAfterError,
      })
    : 0;
  const catchRoll =
    ((input.nextTick * 47 + attacker.userPlayerId * 13 + keeper.userPlayerId * 19) % 100) / 100;
  const isCaught = isKeeperSave && catchRoll < catchChance;
  const parry =
    isKeeperSave && !isCaught
      ? resolveKeeperParry({
          shotTarget: targetSelection.metadata.finalTargetAfterError,
          savePoint,
          goalY: ownGoalY,
          handling: getKeeperHandling(keeper),
          random,
        })
      : null;
  const woodwork = isKeeperSave
    ? null
    : resolveWoodwork({
        aim: targetSelection.metadata.finalTargetAfterError,
        goalY: ownGoalY,
        random,
      });
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : keeperDive;
  // logic.md 25.19 M2: a header that misses goes behind too.
  const missEnd =
    isKeeperSave || woodwork
      ? null
      : carryMissBehindGoalLine(
          deliveryPoint,
          targetSelection.metadata.finalTargetAfterError,
          possession,
        );
  const target = isKeeperSave
    ? (parry?.target ?? savePoint)
    : (woodwork?.target ?? missEnd ?? targetSelection.metadata.finalTargetAfterError);

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    outcome: parry?.outcome ?? woodwork?.outcome,
    forceLooseBall: !isCaught,
    loose: { source: "shot", side: possession },
    label: isCaught
      ? `${keeper.shortName} bat gon cu danh dau tu phat goc`
      : isKeeperSave
        ? `${keeper.shortName} bay nguoi can pha cu danh dau${getParryLabel(parry?.outcome)}`
        : woodwork
          ? `${attacker.shortName} danh dau trung cot doc`
          : `${attacker.shortName} danh dau tu phat goc ra ngoai`,
    actor: isKeeperSave ? keeper : attacker,
    secondaryPlayerId: isKeeperSave ? attacker.userPlayerId : keeper.userPlayerId,
    possession: isKeeperSave ? keeper.side : possession,
    target,
    ballPath: buildShotBallPath({
      from: deliveryPoint,
      aimTarget: woodwork?.post ?? missEnd ?? targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : woodwork?.post,
      endTarget: target,
      possession,
      outcome: isKeeperSave || woodwork ? "save" : "miss",
      shotType,
      skill: null,
      random,
    }),
    nextOwner: isKeeperSave ? keeper : keeper,
    isGoal: false,
    keeperAction,
    forceAttachBall: isCaught,
    durationMsOverride: isCaught ? FRAME_DURATION_MS : CORNER_FINISH_FRAME_DURATION_MS,
    payload: {
      cornerOutcome: isCaught ? "keeper_catch" : isKeeperSave ? "keeper_save" : "header_miss",
      shooterPlayerId: attacker.userPlayerId,
      keeperPlayerId: keeper.userPlayerId,
      shotMetadata: {
        ...targetSelection.metadata,
        expectedGoalValue: goalChance,
        goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
        goalkeeperTarget: keeperAction.target,
      },
    },
  };
}

function getCornerDeliveryTarget(input: {
  cornerSpot: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}) {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const variant = input.nextTick % 4;
  const farPost = input.cornerSpot.x < 50 ? 57 : 43;
  const nearPost = input.cornerSpot.x < 50 ? 43 : 57;
  return {
    x: clamp(variant === 0 ? nearPost : variant === 1 ? farPost : 50 + (variant - 2) * 6, 39, 61),
    y: clamp(goalY - direction * (variant <= 1 ? 9.5 : 13.5), 7, 93),
  };
}

function buildCornerCrossPath(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): TrajectoryPoint[] {
  const direction = attackDirection(input.possession);
  const curveSide = input.from.x < 50 ? 1 : -1;
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const t = (index + 1) / FRAMES_PER_ACTION;
    const eased = t * t * (3 - 2 * t);
    const arc = Math.sin(Math.PI * t);
    return {
      x: clamp(lerp(input.from.x, input.to.x, eased) + curveSide * arc * 7.2, 0, 100),
      y: clamp(lerp(input.from.y, input.to.y, eased) - direction * arc * 5.6, 0, 100),
    };
  });
}

function getIntentForState(state: PlayerAIState): PlayerMoveIntent {
  switch (state) {
    case "PRESS_BALL":
      return "press";
    case "SUPPORT_ATTACK":
      return "support";
    case "PASS_SUPPORT":
      return "pass_support";
    case "ATTACK_SPACE":
    case "ATTACK_SPACE_BEHIND":
    case "RUN_ON_SHOULDER":
    case "DIAGONAL_RUN":
    case "THIRD_MAN_RUN":
    case "BACK_POST_RUN":
      return "attack_space";
    case "CHECK_BACK_ONSIDE":
    case "CURVED_RUN":
    case "DELAY_RUN":
    case "STAY_ONSIDE":
    case "DROP_SHORT":
      return "support";
    case "MARK_OPPONENT":
    case "MARK_MAN":
      return "mark";
    case "TRACK_RUNNER":
      return "track";
    case "RECEIVE_PASS":
    case "MOVE_TO_SPACE":
    case "DRIBBLE":
      return "run";
    case "OVERLAP":
      return "overlap";
    case "UNDERLAP":
      return "underlap";
    case "CUT_INSIDE":
      return "cut_inside";
    case "HOLD_WIDTH":
      return "hold_width";
    case "HOLD_DEPTH":
      return "hold_depth";
    case "HOLD_LINE":
      return "hold_line";
    case "COVER_SPACE":
    case "BLOCK_LANE":
      return "cover_space";
    case "INTERCEPT":
      return "chase";
    case "RETREAT":
    case "RECOVER_SHAPE":
      return "recover";
    case "RECOVER_DEFENSE":
      return "cover";
    case "TACKLE_APPROACH":
    case "TACKLE_COMMIT":
      return "press";
    case "TACKLE_RECOVERY":
      return "recover";
    case "KEEPER_DIVE":
    case "KEEPER_CATCH":
      return "chase";
    case "KEEPER_HOLD":
      return "anchor";
    case "IDLE":
    case "HOLD_POSITION":
    default:
      return "anchor";
  }
}

function buildSnapshot(input: {
  frameId: number;
  minute: number;
  second: number;
  tick: number;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  homeScore: number;
  awayScore: number;
  possession: Side;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  ballOwner: InternalLineupPlayer;
  ball: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  highlight: MatchSnapshot["highlight"];
  activeSkill: EPlayerSkill | null;
  passTargetIntent?: PassTargetIntent;
  focusId: number;
  pressId: number | null;
  forceLooseBall?: boolean;
  forceAttachBall?: boolean;
  durationMsOverride?: number;
  keeperAction?: KeeperReactionAction | null;
  setPieceTargetsOverride?: Map<number, SetPiecePlayerTarget>;
  restart?: MatchRestart | null;
  attackingDecision?: AttackingDecision;
  /** Last player to touch the ball; defaults to the owner's or the event's side. */
  lastTouchSide?: Side;
  loose?: LooseBallState | null;
  /** The owner runs to a loose ball and collects it during this frame. */
  collectsLooseBall?: boolean;
  passCredit?: PassCredit;
  /** Off for deliveries whose runs are set by a set-piece routine. */
  ballRace?: boolean;
  /** logic.md 25.21 AD13: defenders who read a lofted ball attack or cover the drop. */
  aerialChase?: Map<number, BallChaseOrder>;
  /** Players busy with the action itself (tackling, blocking): they do not chase. */
  committedIds?: number[];
  positionState: PositionState;
}): MatchSnapshot {
  const prevBall = input.positionState.ball;
  const ball = { x: clamp(input.ball.x, 0, 100), y: clamp(input.ball.y, 0, 100) };
  // T12: the kick after a set-up starts with the taker's run-up to the ball.
  const runUp = input.positionState.restartRunUp;
  const runUpFrom =
    runUp && input.matchStep === "play" && !isRestartSetupEvent(input.highlight.event)
      ? input.positionState.players.get(runUp.takerId)
      : undefined;
  const runUpMs = runUp && runUpFrom ? getRunUpMs(runUpFrom, runUp.spot) : 0;
  const durationMs =
    (input.durationMsOverride ?? getSnapshotFrameDuration(input.highlight.event, input.activeSkill)) +
    runUpMs;
  const actionDeltaSeconds = getMatchMovementDeltaSeconds({
    durationMs,
    isOpenPlay: input.matchStep === "play",
    baseTickSeconds: SIM_TICK_SECONDS,
    // logic.md 25.23 BF12: a ball in the air lets everybody run the whole flight.
    isBallFlight:
      input.highlight.event === EMatchEvent.PASS ||
      input.highlight.event === EMatchEvent.INTERCEPTION,
    isLoftedFlight: isLoftedFlightHighlight(input.highlight),
  });
  const ballVelocity = {
    x: (ball.x - prevBall.x) / actionDeltaSeconds,
    y: (ball.y - prevBall.y) / actionDeltaSeconds,
  };
  const previousPossession = input.positionState.possession ?? input.possession;
  const possessionTicks =
    previousPossession === input.possession
      ? Math.max(1, Number(input.positionState.possessionTicks ?? 0) + 1)
      : 1;
  const tacticalPhase = resolveSnapshotTacticalPhase({
    possession: input.possession,
    previousPossession,
    possessionTicks,
    ball,
    owner: input.ballOwner,
  });
  resetUsedSkillChargeForSnapshot(
    [...input.homeLineup, ...input.awayLineup],
    input.focusId,
    input.activeSkill,
  );
  const ownerId = input.ballOwner.userPlayerId;
  const ballIsControlled = !input.forceLooseBall && shouldAttachBallToOwner(input.highlight.event);
  const controlledOwnerId = input.forceAttachBall ? ownerId : ballIsControlled ? ownerId : null;
  const secondaryPlayer =
    input.highlight.secondaryPlayerId == null
      ? null
      : ([...input.homeLineup, ...input.awayLineup].find(
          (player) => player.userPlayerId === input.highlight.secondaryPlayerId,
        ) ?? null);
  const intendedReceiverId =
    input.highlight.event === EMatchEvent.PASS ||
    ((input.highlight.event === EMatchEvent.FREE_KICK ||
      input.highlight.event === EMatchEvent.THROW_IN ||
      input.highlight.event === EMatchEvent.CORNER_KICK ||
      input.highlight.event === EMatchEvent.GOAL_KICK) &&
      secondaryPlayer?.side === input.possession)
      ? (input.highlight.secondaryPlayerId ?? null)
      : null;
  const raceChase =
    input.ballRace !== false
      ? planSnapshotBallRace({
          matchStep: input.matchStep,
          event: input.highlight.event,
          controlledOwnerId,
          intendedReceiverId,
          passPending: Boolean(input.loose?.passPending),
          ball,
          ballPath: input.ballPath,
          actionDeltaSeconds,
          lineups: [input.homeLineup, input.awayLineup],
          positionState: input.positionState,
          keeperActionId: input.keeperAction?.playerId ?? null,
          committedIds: input.committedIds ?? [],
          shooterId: [
            EMatchEvent.SHOOT,
            EMatchEvent.BLOCK,
            EMatchEvent.GOALKEEPER_SAVE,
          ].includes(input.highlight.event as EMatchEvent)
            ? (input.highlight.actorPlayerId ?? null)
            : null,
        })
      : new Map<number, BallChaseOrder>();
  // AD13: the reader goes for the drop point the race plan does not know about.
  input.aerialChase?.forEach((order, playerId) => raceChase.set(playerId, order));
  const attackingLineup = input.possession === "home" ? input.homeLineup : input.awayLineup;
  const defendingLineup = input.possession === "home" ? input.awayLineup : input.homeLineup;
  const defensiveCarrier =
    controlledOwnerId == null
      ? null
      : (attackingLineup.find((player) => player.userPlayerId === controlledOwnerId) ?? null);
  const defensivePlan = resolveDefensiveUtilityPlan({
    attacking: attackingLineup,
    defending: defendingLineup,
    carrier: defensiveCarrier,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    isLoose: controlledOwnerId == null,
    possession: input.possession,
    previousPossession,
    possessionTicks,
    tick: input.tick,
    latestEvent: input.highlight.event,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    positionState: input.positionState,
  });
  const freeKickWallTargets =
    input.highlight.event === EMatchEvent.FREE_KICK
      ? getFreeKickWallTargets({
          defending: input.possession === "home" ? input.awayLineup : input.homeLineup,
          ball,
          possession: input.possession,
          positionState: input.positionState,
          wallPlayerIds: input.restart?.wallPlayerIds,
        })
      : new Map<number, TrajectoryPoint>();
  const setPieceTargets = withTakerRunUp(
    input.setPieceTargetsOverride ?? new Map<number, SetPiecePlayerTarget>(),
    input,
  );
  // While the ball is dead players run to their restart positions; nobody is
  // placed there (logic.md 25.1, rule 3).
  // T10: they must be in place before the pause at the end of the frame.
  const restartRun =
    input.matchStep === "play" && isRestartSetupEvent(input.highlight.event)
      ? {
          durationMs: Math.max(
            0,
            durationMs - getRestartHoldMs(input.highlight.event, input.restart, input.possession),
          ),
          takerId: input.highlight.actorPlayerId ?? ownerId,
        }
      : null;
  // Without a new carrier decision this frame (pass in flight, first touch,
  // contest…) the attacking team keeps the off-ball intentions it published
  // last frame until they expire, instead of switching to the separate
  // movement-module targets every other frame (plan.md Phase 7).
  const attackingIntentions =
    input.attackingDecision?.intentions ??
    (input.positionState.possession === input.possession
      ? (input.positionState.attackingIntents ?? []).filter(
          (intent) => Number(intent.expiresAtTick ?? 0) >= input.tick,
        )
      : getRecoverySupportIntents(input));
  const homePlayers = projectPlayers({
    lineup: input.homeLineup,
    teammateLineup: input.homeLineup,
    opponentLineup: input.awayLineup,
    possession: input.possession,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    passTargetIntent: input.passTargetIntent,
    focusId: input.focusId,
    pressId: input.pressId,
    freeKickWallTargets,
    setPieceTargets,
    restartRun,
    forceLooseBall: Boolean(input.forceLooseBall),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    attackingIntentions,
    defensivePlan,
    raceChase,
    collectsLooseBall: Boolean(input.collectsLooseBall),
    positionState: input.positionState,
  });
  const awayPlayers = projectPlayers({
    lineup: input.awayLineup,
    teammateLineup: input.awayLineup,
    opponentLineup: input.homeLineup,
    possession: input.possession,
    ball,
    ballVelocity,
    ballOwnerId: controlledOwnerId,
    intendedReceiverId,
    passTargetIntent: input.passTargetIntent,
    focusId: input.focusId,
    pressId: input.pressId,
    freeKickWallTargets,
    setPieceTargets,
    restartRun,
    forceLooseBall: Boolean(input.forceLooseBall),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    matchMinute: getDisplayMatchMinute(input.second),
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    attackingIntentions,
    defensivePlan,
    raceChase,
    collectsLooseBall: Boolean(input.collectsLooseBall),
    positionState: input.positionState,
  });

  const allRenderPlayers = [...homePlayers, ...awayPlayers];
  allRenderPlayers.forEach((player) => {
    player.hasBall = controlledOwnerId != null && player.userPlayerId === controlledOwnerId;
    if (input.activeSkill && player.userPlayerId === input.focusId) {
      player.activeSkill = input.activeSkill;
    }
  });
  const ownerRenderPlayer =
    controlledOwnerId == null
      ? null
      : allRenderPlayers.find((player) => player.userPlayerId === controlledOwnerId);
  const feetReceiverRenderPlayer =
    input.passTargetIntent === "feet" && intendedReceiverId != null
      ? allRenderPlayers.find((player) => player.userPlayerId === intendedReceiverId)
      : null;
  const finalBall = ownerRenderPlayer
    ? getBallCarryPosition(ownerRenderPlayer)
    : feetReceiverRenderPlayer
      ? { x: feetReceiverRenderPlayer.x, y: feetReceiverRenderPlayer.y }
      : placeGoalInNet(input.highlight.event, prevBall, ball);
  const matchStats = updateMatchSummary({
    previous: input.positionState.matchStats,
    durationMs,
    matchStep: input.matchStep,
    phase: input.phase,
    possession: input.possession,
    highlight: input.highlight,
    second: input.second,
    homeLineup: input.homeLineup,
    awayLineup: input.awayLineup,
    passCredit: input.passCredit,
  });
  const lastTouchSide =
    input.lastTouchSide ??
    (controlledOwnerId != null ? input.ballOwner.side : getDefaultLastTouchSide(input));

  return {
    frameId: input.frameId,
    tick: input.tick,
    durationMs,
    matchStep: input.matchStep,
    minute: getDisplayMatchMinute(input.second),
    second: input.second,
    displaySecond: getDisplayMatchClockSecond(input.second),
    clockLabel: getDisplayMatchClock(input.second),
    phase: input.phase,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    possession: input.possession,
    ball: {
      x: finalBall.x,
      y: finalBall.y,
      fromX: clamp(prevBall.x, 0, 100),
      fromY: clamp(prevBall.y, 0, 100),
      ownerPlayerId: controlledOwnerId,
      speed: getBallVisualSpeed(
        input.highlight.event,
        input.activeSkill,
        prevBall,
        finalBall,
        durationMs,
      ),
      trajectory: alignBallPathEndpoint(input.ballPath, finalBall),
      skillTrajectory: input.activeSkill,
      lastTouchSide,
      lastPasserId:
        input.highlight.event === EMatchEvent.PASS
          ? (input.highlight.actorPlayerId ?? null)
          : input.possession === previousPossession
            ? (input.positionState.lastPasserId ?? null)
            : null,
      lastPass:
        input.highlight.event === EMatchEvent.PASS
          ? {
              from: { x: clamp(prevBall.x, 0, 100), y: clamp(prevBall.y, 0, 100) },
              isReturn:
                intendedReceiverId != null &&
                input.possession === previousPossession &&
                intendedReceiverId === input.positionState.lastPasserId,
            }
          : input.possession === previousPossession
            ? (input.positionState.lastPass ?? null)
            : null,
      loose: controlledOwnerId == null ? (input.loose ?? null) : null,
    },
    homePlayers,
    awayPlayers,
    tactical: {
      phase: tacticalPhase,
      possessionTicks,
      attackingDecision: input.attackingDecision
        ? {
            actorPlayerId: input.attackingDecision.situation.carrier.id,
            kind: input.attackingDecision.selected.kind,
            passStyle: input.attackingDecision.selected.passStyle,
            shotStyle: input.attackingDecision.selected.shotStyle,
            receiverId: input.attackingDecision.selected.receiverId,
            utility: Number(input.attackingDecision.selected.finalScore.toFixed(3)),
            executionError: Number(input.attackingDecision.selected.executionError.toFixed(3)),
            actionMemory: input.attackingDecision.nextActionMemory,
            scores: input.attackingDecision.scoreLog,
            runTiming: input.attackingDecision.runTiming,
            attackingStructure: input.attackingDecision.attackingStructure,
            debugLog: input.attackingDecision.debugLog,
          }
        : undefined,
      defensiveDecision: {
        side: defensivePlan.side,
        phase: defensivePlan.phase,
        primaryPresserId: defensivePlan.primaryPresserId,
        secondaryPresserIds: defensivePlan.secondaryPresserIds,
        coverPlayerId: defensivePlan.coverPlayerId,
        pressTriggers: defensivePlan.pressTriggers,
        threats: defensivePlan.threats,
        assignments: defensivePlan.assignments,
      },
    },
    matchStats,
    restart: input.restart ?? null,
    highlight:
      input.matchStep === "play" && isRestartSetupEvent(input.highlight.event)
        ? {
            ...input.highlight,
            restartHoldMs: getRestartHoldMs(input.highlight.event, input.restart, input.possession),
          }
        : runUpMs > 0
          ? { ...input.highlight, runUpMs }
          : input.highlight,
  };
}

/** T10: the pause at the end of a set-up frame, by restart. */
function getRestartHoldMs(
  event: EMatchEvent | null,
  restart: MatchRestart | null | undefined,
  possession: Side,
): number {
  const hold = RESTART_BALANCE.holdMs;
  switch (event) {
    case EMatchEvent.THROW_IN:
      return hold.throw_in;
    case EMatchEvent.GOAL_KICK:
      return hold.goal_kick;
    case EMatchEvent.CORNER_KICK:
      return hold.corner;
    case EMatchEvent.PENALTY:
      return hold.penalty;
    case EMatchEvent.FREE_KICK:
      return restart ? hold[getFreeKickSetupKind(restart, possession)] : hold.free_kick;
    default:
      return 0;
  }
}

/** logic.md 25.19 M6: how far behind the line a goal comes to rest (the net is 2.4 deep). */
const GOAL_NET_DEPTH_UNITS = 1.4;

/** M6: a goal ends in the back of the net, between the posts, along the shot's line. */
function placeGoalInNet(
  event: EMatchEvent | null,
  from: TrajectoryPoint,
  ball: TrajectoryPoint,
): TrajectoryPoint {
  if (event !== EMatchEvent.GOAL) return ball;
  const top = ball.y < 50;
  const netY = top ? 4 - GOAL_NET_DEPTH_UNITS : 96 + GOAL_NET_DEPTH_UNITS;
  const insidePosts = (x: number) => clamp(x, 42.3, 57.7);
  if (top ? ball.y <= netY : ball.y >= netY) return { x: insidePosts(ball.x), y: ball.y };
  const deltaY = ball.y - from.y;
  const stretch =
    Math.abs(deltaY) > 0.01 && Math.sign(deltaY) === Math.sign(netY - from.y)
      ? (netY - from.y) / deltaY
      : 1;
  return { x: insidePosts(from.x + (ball.x - from.x) * stretch), y: netY };
}

/** logic.md 25.9 T12: set kicks taken with a run-up. */
const RUN_UP_EVENTS: ReadonlySet<EMatchEvent | null> = new Set([
  EMatchEvent.FREE_KICK,
  EMatchEvent.PENALTY,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
]);

/** T12: while the set kick is prepared the taker waits behind the ball, not on it. */
function withTakerRunUp(
  targets: Map<number, SetPiecePlayerTarget>,
  input: {
    matchStep: MatchStep;
    highlight: MatchSnapshot["highlight"];
    restart?: MatchRestart | null;
    possession: Side;
    ball: TrajectoryPoint;
    ballOwner: InternalLineupPlayer;
    homeLineup: InternalLineupPlayer[];
    awayLineup: InternalLineupPlayer[];
    tick: number;
  },
): Map<number, SetPiecePlayerTarget> {
  const event = input.highlight.event;
  if (
    input.matchStep !== "play" ||
    !RUN_UP_EVENTS.has(event) ||
    getRestartHoldMs(event, input.restart, input.possession) <= 0
  ) {
    return targets;
  }
  const takerId = input.highlight.actorPlayerId ?? input.ballOwner.userPlayerId;
  const taker = [...input.homeLineup, ...input.awayLineup].find(
    (player) => player.userPlayerId === takerId,
  );
  if (!taker) return targets;
  const spot = { x: input.ball.x, y: input.ball.y };
  const goal = { x: 50, y: input.possession === "home" ? 4 : 96 };
  const upfield = { x: spot.x, y: spot.y + attackDirection(input.possession) * 30 };
  const aim =
    event === EMatchEvent.GOAL_KICK ||
    (event === EMatchEvent.FREE_KICK &&
      input.restart &&
      getFreeKickSetupKind(input.restart, input.possession) === "midfield_free_kick")
      ? upfield
      : goal;
  const runUpSpot = getRunUpSpot({
    spot,
    aim,
    kickingPower: resolveKickingPower(taker.raw.stats),
    isPenalty: event === EMatchEvent.PENALTY,
    foot: inferPreferredFoot(taker),
    random: createDeterministicSkillRandom(input.tick * 59 + 3, takerId)(),
  });
  const withRunUp = new Map(targets);
  const current = targets.get(takerId);
  withRunUp.set(takerId, {
    ...(current ?? { intent: "anchor" as PlayerMoveIntent, aiState: "HOLD_POSITION" as PlayerAIState }),
    target: runUpSpot,
  });
  return withRunUp;
}

/** Who touched the ball last when the frame does not say so itself. */
function getDefaultLastTouchSide(input: {
  highlight: MatchSnapshot["highlight"];
  possession: Side;
}): Side {
  const eventSide = input.highlight.teamSide ?? input.possession;
  // Shots are credited to the attackers, but the save or block is a defender's touch.
  return input.highlight.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.highlight.event === EMatchEvent.BLOCK
    ? oppositeSide(eventSide)
    : eventSide;
}

/** Beyond this distance (pitch units) the receiver runs onto the pass. */
const RUN_ONTO_PASS_DISTANCE = 4;

function getSnapshotFrameDuration(event: EMatchEvent | null, activeSkill: EPlayerSkill | null) {
  if (activeSkill === EPlayerSkill.SHOOT_THUNDER || activeSkill === EPlayerSkill.KAISER_SHOT) {
    return SKILL_SHOT_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.EAGLE_EYE) return SKILL_PASS_FRAME_DURATION_MS;
  if (activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    return LIGHTNING_DRIBBLE_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.DRIBBLE_MAGIC) {
    return SKILL_DRIBBLE_FRAME_DURATION_MS;
  }
  if (activeSkill === EPlayerSkill.TANK_TACKLE) return SKILL_TACKLE_FRAME_DURATION_MS;

  if (
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.GOALKEEPER_SAVE
  ) {
    return SHOT_FRAME_DURATION_MS;
  }

  if (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE) {
    return TACKLE_FRAME_DURATION_MS;
  }

  if (activeSkill) return SKILL_FRAME_DURATION_MS;

  if (event === EMatchEvent.PASS) return PASS_FRAME_DURATION_MS;

  if (
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.GOAL_KICK ||
    event === EMatchEvent.GOAL_RESET ||
    event === EMatchEvent.OFFSIDE ||
    event === EMatchEvent.FOUL ||
    event === EMatchEvent.PENALTY
  ) {
    return DEAD_BALL_FRAME_DURATION_MS;
  }

  return FRAME_DURATION_MS;
}

function resolveSnapshotTacticalPhase(input: {
  possession: Side;
  previousPossession: Side;
  possessionTicks: number;
  ball: TrajectoryPoint;
  owner: InternalLineupPlayer;
}): TacticalPhase {
  if (input.possessionTicks <= TRANSITION_PHASE_TICKS) {
    return "TRANSITION_WON_BALL";
  }

  const direction = attackDirection(input.possession);
  const ownerRole = normalizeRole(input.owner.role);
  const ballAdvance = direction < 0 ? 50 - input.ball.y : input.ball.y - 50;
  if (ballAdvance >= 6 && ownerRole !== "GK" && ownerRole !== "CB") {
    return "IN_POSSESSION_ATTACK";
  }

  return "IN_POSSESSION_BUILDUP";
}

function projectPlayers(input: {
  lineup: InternalLineupPlayer[];
  teammateLineup: InternalLineupPlayer[];
  opponentLineup: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  ballVelocity: TrajectoryPoint;
  ballOwnerId: number | null;
  intendedReceiverId: number | null;
  passTargetIntent?: PassTargetIntent;
  focusId: number;
  pressId: number | null;
  freeKickWallTargets: Map<number, TrajectoryPoint>;
  setPieceTargets: Map<number, SetPiecePlayerTarget>;
  /** Set while a restart is being prepared. */
  restartRun: { durationMs: number; takerId: number } | null;
  forceLooseBall: boolean;
  highlightEvent: EMatchEvent | null;
  activeSkill: EPlayerSkill | null;
  keeperAction: KeeperReactionAction | null;
  matchStep: MatchStep;
  tick: number;
  previousPossession: Side;
  possessionTicks: number;
  tacticalPhase: TacticalPhase;
  actionDeltaSeconds: number;
  matchMinute: number;
  homeScore: number;
  awayScore: number;
  attackingIntentions: AttackingIntent[];
  defensivePlan: DefensivePlan;
  raceChase: Map<number, BallChaseOrder>;
  collectsLooseBall: boolean;
  positionState: PositionState;
}): MatchRenderPlayer[] {
  const createMovementPlayer = (player: InternalLineupPlayer): MovementPlayer => {
    const prev = input.positionState.players.get(player.userPlayerId);
    const hasBall = player.userPlayerId === input.ballOwnerId;
    return {
      id: player.userPlayerId,
      teamId: player.teamId,
      side: player.side,
      role: player.role,
      position: {
        x: prev?.x ?? player.x ?? player.anchors.x,
        y: prev?.y ?? player.y ?? player.anchors.y,
      },
      velocity: { x: prev?.vx ?? 0, y: prev?.vy ?? 0 },
      targetPosition: {
        x: prev?.targetX ?? player.anchors.x,
        y: prev?.targetY ?? player.anchors.y,
      },
      homePosition: player.anchors,
      state: prev?.aiState ?? "HOLD_POSITION",
      stamina: player.stamina,
      hasBall,
      aiProfile: player.raw.aiProfile,
      // logic.md 5.10 PB10 (absent without a style).
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
      receivingPass: input.intendedReceiverId === player.userPlayerId,
      stats: {
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
        stamina: player.raw.stats.stamina,
        dribbling: player.raw.stats.dribbling,
      },
    };
  };

  const teammateMovement = input.teammateLineup.map(createMovementPlayer);
  const opponentMovement = input.opponentLineup.map(createMovementPlayer);
  const ballOrigin = {
    x: clamp(input.ball.x - input.ballVelocity.x * input.actionDeltaSeconds, 0, 100),
    y: clamp(input.ball.y - input.ballVelocity.y * input.actionDeltaSeconds, 0, 100),
  };
  const hasLooseBall =
    input.ballOwnerId == null &&
    (input.forceLooseBall ||
      input.highlightEvent === EMatchEvent.BLOCK ||
      input.highlightEvent === EMatchEvent.SKILL_USED ||
      input.highlightEvent === EMatchEvent.TACKLE ||
      input.highlightEvent === EMatchEvent.SLIDE_TACKLE);
  const gameState = {
    tick: input.tick,
    deltaTime: input.actionDeltaSeconds,
    possession: input.possession,
    previousPossession: input.previousPossession,
    possessionTicks: input.possessionTicks,
    homePlayers: input.lineup[0]?.side === "home" ? teammateMovement : opponentMovement,
    awayPlayers: input.lineup[0]?.side === "away" ? teammateMovement : opponentMovement,
    homeTactics: getMovementTeamTactics(
      input.lineup[0]?.side === "home" ? input.teammateLineup : input.opponentLineup,
    ),
    awayTactics: getMovementTeamTactics(
      input.lineup[0]?.side === "away" ? input.teammateLineup : input.opponentLineup,
    ),
    ball: {
      position: input.ball,
      velocity: input.ballVelocity,
      ownerPlayerId: input.ballOwnerId,
      intendedReceiverId: input.intendedReceiverId,
      targetPosition: input.intendedReceiverId != null ? input.ball : null,
      isLoose: hasLooseBall,
    },
  };

  return input.lineup.map((player, index) => {
    const movementPlayer = teammateMovement.find((item) => item.id === player.userPlayerId)!;
    const prev = input.positionState.players.get(player.userPlayerId) ?? {
      x: player.anchors.x,
      y: player.anchors.y,
      vx: 0,
      vy: 0,
      targetX: player.anchors.x,
      targetY: player.anchors.y,
      aiState: "HOLD_POSITION" as PlayerAIState,
    };
    const hasBall = player.userPlayerId === input.ballOwnerId;
    const isIntendedReceiver = input.intendedReceiverId === player.userPlayerId;
    const receivesToFeet = isIntendedReceiver && input.passTargetIntent === "feet";
    // K11 / 25.4: a ball played ahead of him is attacked at full speed. Aiming
    // for the nearest point of its path made him jog while the marker sprinted.
    const ballAhead = { x: input.ball.x - prev.x, y: input.ball.y - prev.y };
    const ballAheadDistance = Math.hypot(ballAhead.x, ballAhead.y);
    const runsOntoPass =
      isIntendedReceiver &&
      !hasLooseBall &&
      !receivesToFeet &&
      ballAheadDistance > RUN_ONTO_PASS_DISTANCE;
    const keeperAction =
      input.keeperAction?.playerId === player.userPlayerId ? input.keeperAction : null;
    const chaseOrder = input.raceChase.get(player.userPlayerId) ?? null;
    const collectsBall = hasBall && input.collectsLooseBall;
    const setPieceTarget =
      chaseOrder || collectsBall ? null : (input.setPieceTargets.get(player.userPlayerId) ?? null);
    const attackingIntent =
      input.attackingIntentions.find((item) => item.playerId === player.userPlayerId) ?? null;
    const runTiming = attackingIntent?.runTiming ?? null;
    const defensiveAssignment =
      input.defensivePlan.side === player.side
        ? (input.defensivePlan.assignments.find(
            (item) => item.defenderId === player.userPlayerId,
          ) ?? null)
        : null;
    const isPress = input.pressId != null && player.userPlayerId === input.pressId;
    const onAttack = player.side === input.possession;
    const flow = resolveMatchFlow({
      side: player.side,
      minute: input.matchMinute,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      possessionTicks: onAttack ? input.possessionTicks : undefined,
      ball: input.ball,
      playerDeficit: input.opponentLineup.length - input.teammateLineup.length,
    });
    const movementDeltaSeconds = input.actionDeltaSeconds;
    movementPlayer.stamina = updateMatchStamina({
      current: player.stamina,
      natural: player.raw.stats.stamina,
      intensity: "rest",
      elapsedSeconds: 0,
      halfTimeRecovery:
        input.matchStep === "second_half_start" &&
        input.highlightEvent === EMatchEvent.SECOND_HALF_START,
    });
    const passInFlight =
      input.intendedReceiverId != null && input.intendedReceiverId !== input.ballOwnerId;
    let target = player.anchors;
    let intent: PlayerMoveIntent = "anchor";
    let aiState: PlayerAIState = "HOLD_POSITION";
    // logic.md 25.26 V1: intent and run-timing targets get the offside check too.
    let checksOnside = false;

    if (input.matchStep === "first_half_start" || input.matchStep === "second_half_start") {
      target = hasBall ? { x: input.ball.x, y: input.ball.y } : { x: player.x, y: player.y };
      intent = hasBall ? "kickoff" : "anchor";
      aiState = hasBall ? "DRIBBLE" : "HOLD_POSITION";
    } else if (input.matchStep === "goal_celebration") {
      const role = normalizeRole(player.role);
      if (onAttack && role !== "GK") {
        const direction = attackDirection(player.side);
        const celebrationX = input.ball.x <= 50 ? 10 : 90;
        const celebrationY = player.side === "home" ? 8 : 92;
        const isScorer = player.userPlayerId === input.focusId;
        const groupOffset = (index % 5) - 2;
        target = isScorer
          ? { x: celebrationX, y: celebrationY }
          : {
              x: clamp(celebrationX + groupOffset * 3.2, 6, 94),
              y: clamp(celebrationY - direction * (4 + Math.floor(index / 5) * 2.4), 6, 94),
            };
        intent = "run";
        aiState = isScorer ? "ATTACK_SPACE" : "SUPPORT_ATTACK";
      } else {
        target = { x: prev.x, y: prev.y };
        intent = "anchor";
        aiState = role === "GK" ? "HOLD_DEPTH" : "HOLD_POSITION";
      }
    } else if (input.matchStep === "half_time") {
      if (input.highlightEvent === EMatchEvent.HALF_TIME_TUNNEL) {
        target = getTunnelTargetForPlayer(player, index);
        intent = "recover";
        aiState = "RECOVER_SHAPE";
      } else {
        target = { x: prev.x, y: prev.y };
        intent = "anchor";
        aiState = "HOLD_POSITION";
      }
    } else if (input.matchStep === "full_time") {
      target = { x: 47 + (index % 4) * 2, y: 50 + Math.floor(index / 4) * 1.5 };
      aiState = "IDLE";
    } else if (
      !keeperAction &&
      !setPieceTarget &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      player.tackleState?.phase === "recovery"
    ) {
      target = { x: prev.x, y: prev.y };
      intent = "recover";
      aiState = "TACKLE_RECOVERY";
    } else if (
      !keeperAction &&
      !setPieceTarget &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      !chaseOrder &&
      !collectsBall &&
      player.tackleState?.phase === "approach" &&
      player.tackleState.approachTarget
    ) {
      target = player.tackleState.approachTarget;
      intent = "press";
      aiState = "TACKLE_APPROACH";
    } else if (collectsBall) {
      // logic.md 25.25 F1: his own team's ball is taken in stride: he runs on
      // through the first touch instead of braking on the spot (arrival slows
      // a player down within a few metres of his target).
      const touchSpeed = Math.hypot(input.ballVelocity.x, input.ballVelocity.y);
      const inStride = player.side === input.previousPossession && touchSpeed > 0.5;
      const lead = inStride
        ? Math.min(RECEIVE_TOUCH_BALANCE.strideLeadUnits, touchSpeed * 0.5)
        : 0;
      target = inStride
        ? {
            x: clamp(input.ball.x + (input.ballVelocity.x / touchSpeed) * lead, 3, 97),
            y: clamp(input.ball.y + (input.ballVelocity.y / touchSpeed) * lead, 3, 97),
          }
        : { x: input.ball.x, y: input.ball.y };
      intent = "chase";
      aiState = "PRESS_BALL";
    } else if (chaseOrder) {
      target = chaseOrder.target;
      intent = "chase";
      aiState = chaseOrder.aiState ?? "PRESS_BALL";
    } else if (keeperAction) {
      target = keeperAction.target;
      intent = keeperAction.outcome === "catch" ? "chase" : "press";
      aiState = keeperAction.state;
    } else if (setPieceTarget) {
      target = setPieceTarget.target;
      intent = setPieceTarget.intent;
      aiState = setPieceTarget.aiState;
      checksOnside =
        Boolean(setPieceTarget.openPlay) && !input.restartRun && !setPieceTarget.afterRelease;
    } else if (hasBall) {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = "run";
      aiState = tactical.state;
    } else if (isIntendedReceiver && !hasLooseBall) {
      // logic.md 8.3 EE9: the Eagle Eye ball drops onto his spot: he goes
      // there to hit it first time instead of meeting it on its way.
      const awaitsEagleEyeDrop = input.activeSkill === EPlayerSkill.EAGLE_EYE;
      target = receivesToFeet
        ? { x: prev.x, y: prev.y }
        : awaitsEagleEyeDrop
          ? { x: input.ball.x, y: input.ball.y }
          : runsOntoPass
          ? {
              x: clamp(
                input.ball.x + (ballAhead.x / ballAheadDistance) * RACE_CHASE_BALANCE.runThrough,
                4,
                96,
              ),
              y: clamp(
                input.ball.y + (ballAhead.y / ballAheadDistance) * RACE_CHASE_BALANCE.runThrough,
                4,
                96,
              ),
            }
          : predictBallIntercept(
            movementPlayer,
            {
              ...gameState.ball,
              position: ballOrigin,
              targetPosition: input.ball,
            },
            PLAYER_MOVEMENT_TEMPO_MULTIPLIER,
          );
      intent = receivesToFeet ? "anchor" : "run";
      aiState = "RECEIVE_PASS";
    } else if (input.freeKickWallTargets.has(player.userPlayerId)) {
      target = input.freeKickWallTargets.get(player.userPlayerId)!;
      intent = "cover";
      aiState = "HOLD_POSITION";
    } else if (!onAttack && defensiveAssignment) {
      target = defensiveAssignment.target;
      aiState = toPlayerAiState(defensiveAssignment, player.role);
      intent = getIntentForState(aiState);
    } else if (
      onAttack &&
      attackingIntent?.supportRole === "RestDefense" &&
      attackingIntent.runType === "HOLD_POSITION" &&
      normalizeRole(player.role) !== "GK"
    ) {
      // The intent can be a few ticks old while the ball moves on: the back
      // line keeps following the live ball, and it holds a line (an "aborted
      // run" label would brake every step up the pitch).
      // logic.md 25.24 K7–K11: the line follows the ball and the tactic, lower
      // against quicker forwards, and stays out of its own box (K9).
      const restDirection = attackDirection(player.side);
      target = {
        x: attackingIntent.target.x,
        // X5: the marker and the spare man stand a little deeper than the line.
        y: keepRestDefenderOutOfBox(
          getRestDefenseLineY(
            {
              ball: input.ball,
              isTransition: input.possessionTicks <= TRANSITION_PHASE_TICKS,
              defensiveLine: player.defensiveTactics?.defensiveLine,
              paceGap: getRestPaceGap({
                centreBacks: input.teammateLineup
                  .filter((teammate) => normalizeRole(teammate.role) === "CB")
                  .map((teammate) => teammate.raw.stats),
                forwards: input.opponentLineup
                  .filter((opponent) => ["ST", "W"].includes(normalizeRole(opponent.role)))
                  .map((opponent) => opponent.raw.stats),
              }),
            },
            player.anchors.y,
            restDirection,
          ) -
            restDirection * Number(attackingIntent.lineOffset ?? 0),
          input.ball.y,
          restDirection,
        ),
      };
      aiState = "HOLD_LINE";
      intent = getIntentForState(aiState);
    } else if (onAttack && runTiming) {
      target = runTiming.target;
      aiState = toRunTimingPlayerState(runTiming.state, runTiming.runType);
      intent = getIntentForState(aiState);
      checksOnside = true;
    } else if (isPress && !hasLooseBall) {
      if (normalizeRole(player.role) === "GK") {
        // logic.md 5.10 PB6 G6: how far he comes out depends on his style (12 without).
        const rushOut = getKeeperStyleRushOut(getActiveStyleOf(player));
        target = {
          x: clamp(input.ball.x, 35, 65),
          y: clamp(
            input.ball.y,
            player.side === "home" ? 96 - rushOut : 6,
            player.side === "home" ? 96 : 4 + rushOut,
          ),
        };
        intent = "press";
        aiState = "PRESS_BALL";
      } else {
        const tactical = getTacticalTarget(movementPlayer, gameState);
        target = tactical.targetPosition;
        intent = "press";
        aiState = "PRESS_BALL";
      }
    } else if (onAttack) {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = getIntentForState(tactical.state);
      aiState = tactical.state;
      if (
        !hasLooseBall &&
        aiState !== "PRESS_BALL" &&
        normalizeRole(player.role) !== "CB" &&
        normalizeRole(player.role) !== "GK"
      ) {
        const offsideAware = getOffsideAwareTarget({
          player,
          playerPosition: { x: prev.x, y: prev.y },
          desiredTarget: target,
          possession: input.possession,
          ball: input.ball,
          defending: input.opponentLineup,
          previousPositionState: input.positionState,
          isIntendedReceiver: input.intendedReceiverId === player.userPlayerId,
          tick: input.tick,
        });
        target = offsideAware.target;
        aiState = offsideAware.aiState;
        intent = getIntentForState(aiState);
      }
    } else {
      const tactical = getTacticalTarget(movementPlayer, gameState);
      target = tactical.targetPosition;
      intent = getIntentForState(tactical.state);
      aiState = tactical.state;
    }
    // plan.md 2.6: the attacking width moves a winger or full back holding the
    // shape out to the touchline or into the half space. Runs are left alone.
    if (
      onAttack &&
      input.matchStep === "play" &&
      !hasBall &&
      !hasLooseBall &&
      !isIntendedReceiver &&
      !chaseOrder &&
      !collectsBall &&
      !keeperAction &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      (!setPieceTarget ||
        (setPieceTarget.openPlay && !setPieceTarget.afterRelease && !input.restartRun)) &&
      !runTiming?.attacksBox &&
      ATTACKING_WIDTH_STATES.has(aiState) &&
      !isInPenaltyArea(target, player.side)
    ) {
      target = applyAttackingWidth(target, player.role, player.teamTactics?.width);
      // logic.md 7.7 PS8: the coach's style moves the same players (none without a style).
      const playStyle = player.teamTactics?.playStyle;
      if (playStyle) {
        const direction = attackDirection(player.side);
        const forwardLineY = input.teammateLineup.reduce(
          (best, mate) => (direction < 0 ? Math.min(best, mate.y) : Math.max(best, mate.y)),
          direction < 0 ? 100 : 0,
        );
        target = applyPlayStyleShape({
          style: playStyle,
          target,
          role: toMatchRole(player.role),
          side: player.side,
          ball: input.ball,
          attackAwareness: player.raw.stats.attackAwareness,
          forwardLineY,
        });
      }
      // logic.md 5.10 PB4: the player's own style moves him too (none without one).
      if (player.playStyle) {
        target = applyPlayerStyleShape({
          active: getActiveStyleOf(player),
          target,
          role: toMatchRole(player.role),
          side: player.side,
          ball: input.ball,
        });
      }
    }
    // logic.md 5.10 PB6 11.3: the keeper's style moves his spot off the line
    // while his team has the ball (none without a style).
    if (
      player.playStyle &&
      onAttack &&
      input.matchStep === "play" &&
      normalizeRole(player.role) === "GK" &&
      aiState === "HOLD_DEPTH" &&
      !hasBall &&
      !keeperAction &&
      !chaseOrder &&
      !collectsBall
    ) {
      const shift = getKeeperStyleHoldShift(
        getActiveStyleOf(player),
        player.defensiveTactics?.defensiveLine,
      );
      if (shift) {
        target = { x: target.x, y: clamp(target.y + attackDirection(player.side) * shift, 3, 97) };
      }
    }
    if (
      checksOnside &&
      onAttack &&
      input.matchStep === "play" &&
      !hasBall &&
      !hasLooseBall &&
      !isIntendedReceiver &&
      aiState !== "PRESS_BALL"
    ) {
      const onside = applyOnsideDiscipline({
        player,
        position: { x: prev.x, y: prev.y },
        target,
        aiState,
        possession: input.possession,
        ball: input.ball,
        defending: input.opponentLineup,
        positionState: input.positionState,
        tick: input.tick,
      });
      if (onside.aiState !== aiState) intent = getIntentForState(onside.aiState);
      target = onside.target;
      aiState = onside.aiState;
    }

    movementPlayer.position = { x: prev.x, y: prev.y };
    movementPlayer.velocity = receivesToFeet ? { x: 0, y: 0 } : { x: prev.vx, y: prev.vy };
    movementPlayer.targetPosition = target;
    movementPlayer.state = aiState;
    const movementUrgency =
      input.matchStep === "play" &&
      !hasBall &&
      // Pass, carry and shot frames hand the team's intents over as targets;
      // they used to skip the urgency, so the connector jogged (N44).
      (!setPieceTarget || (setPieceTarget.openPlay && !input.restartRun)) &&
      !keeperAction &&
      !chaseOrder
        ? getMovementUrgency({
            side: player.side,
            role: player.role,
            onAttack,
            position: { x: prev.x, y: prev.y },
            target,
            ball: input.ball,
            isUrgentSupport:
              onAttack && Boolean(setPieceTarget?.urgent ?? attackingIntent?.isUrgent),
          })
        : null;
    movementPlayer.movementUrgency = movementUrgency;
    // logic.md 25.36 MS1–MS2b: sprint bursts for players with a reason to run,
    // a drive for a supporter whose spot is out of jogging reach.
    const paceStamina = Number(movementPlayer.stamina ?? 70);
    const involvement =
      input.matchStep === "play" &&
      !hasBall &&
      !keeperAction &&
      !(setPieceTarget && input.restartRun) &&
      normalizeRole(player.role) !== "GK"
        ? getInvolvedPace({
            onAttack,
            aiState,
            ballMeters: pitchDistanceMeters({ x: prev.x, y: prev.y }, input.ball),
            isIntendedReceiver,
            isPress,
            runType: attackingIntent?.runType ?? null,
            runTimingState: attackingIntent?.timingState ?? attackingIntent?.runTiming?.state ?? null,
            sprintingBack: !onAttack && movementUrgency === "sprint",
            ballPastHim: (input.ball.y - prev.y) * -attackDirection(player.side) > 2,
            stamina: paceStamina,
            workRate: getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8),
            random: createDeterministicSkillRandom(input.tick * 71 + 5, player.userPlayerId),
            burst: prev.sprintBurst ?? null,
            seconds: movementDeltaSeconds,
            targetMeters: pitchDistanceMeters({ x: prev.x, y: prev.y }, target),
            // Pitch units → metres at ~0.85 m per unit (x 0.68, y 1.05).
            jogReachMeters:
              MOVEMENT.jogSpeed *
              PLAYER_MOVEMENT_TEMPO_MULTIPLIER *
              clamp(player.raw.stats.speed / 100, 0.78, 1.12) *
              clamp(paceStamina / 100, 0.72, 1.05) *
              movementDeltaSeconds *
              0.85,
          })
        : null;
    movementPlayer.involvedPace = involvement?.pace ?? null;
    const nextSprintBurst = involvement?.burst ?? null;
    const isCheckingBackOnside = aiState === "CHECK_BACK_ONSIDE" || aiState === "DROP_SHORT";
    if (isCheckingBackOnside && movementPlayer.velocity.y * attackDirection(player.side) > 0) {
      movementPlayer.velocity = {
        x: movementPlayer.velocity.x * 0.55,
        y: movementPlayer.velocity.y * 0.08,
      };
    }
    const isImmediateTurnoverRecovery =
      input.previousPossession !== input.possession && player.side !== input.possession;
    if (isImmediateTurnoverRecovery) {
      // Reaction delay: the forward run stops dead, a player already heading
      // back keeps his momentum.
      const runningForward = movementPlayer.velocity.y * attackDirection(player.side) > 0;
      movementPlayer.velocity = {
        x: movementPlayer.velocity.x * 0.4,
        y: movementPlayer.velocity.y * (runningForward ? 0.12 : 0.85),
      };
    }
    const forceLifecycleTarget =
      input.highlightEvent === EMatchEvent.HALF_TIME_TUNNEL ||
      input.highlightEvent === EMatchEvent.SECOND_HALF_START;
    if (forceLifecycleTarget) {
      movementPlayer.position = target;
      movementPlayer.velocity = { x: 0, y: 0 };
    } else if (setPieceTarget && input.restartRun) {
      const run = getRestartRunStep({
        from: { x: prev.x, y: prev.y },
        target: setPieceTarget.target,
        durationMs: input.restartRun.durationMs,
        isTaker: player.userPlayerId === input.restartRun.takerId,
      });
      movementPlayer.position = run.position;
      movementPlayer.velocity = run.velocity;
    }
    if (!forceLifecycleTarget && !(setPieceTarget && input.restartRun)) {
      const isBallPressure = isPress || aiState === "PRESS_BALL";
      const isLooseBallChase = hasLooseBall && aiState === "PRESS_BALL";
      const movementSpeedMultiplier =
        PLAYER_MOVEMENT_TEMPO_MULTIPLIER *
        (input.matchStep === "play" ? flow.movementTempo : 1) *
        (hasBall && input.activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1.5 : 1) *
        (isCheckingBackOnside ? 1.3 : 1) *
        (input.matchStep === "goal_celebration" && onAttack ? 2.8 : 1) *
        (chaseOrder || collectsBall || runsOntoPass
          ? RACE_CHASE_BALANCE.sprintMultiplier * (chaseOrder?.speedScale ?? 1)
          : getMovementDeltaScale({
              isIntendedReceiver,
              isKeeperAction: Boolean(keeperAction),
              isLooseBallChase,
              isPress: isBallPressure,
              onAttack,
              // A defender chasing a runner does not slow down for the pass (X6).
              passInFlight:
                passInFlight && movementUrgency !== "sprint" && aiState !== "TRACK_RUNNER",
              isUrgentSupport:
                onAttack &&
                movementUrgency === "sprint" &&
                Boolean(setPieceTarget?.urgent ?? attackingIntent?.isUrgent),
            }));
      updatePlayerMovement(movementPlayer, movementDeltaSeconds, movementSpeedMultiplier);
    }
    if (setPieceTarget?.exact && !input.restartRun) {
      // DS4: the skill carries him all the way; keep a believable run-on speed.
      const seconds = Math.max(0.05, movementDeltaSeconds);
      const step = {
        x: (setPieceTarget.target.x - prev.x) / seconds,
        y: (setPieceTarget.target.y - prev.y) / seconds,
      };
      const stepSpeed = Math.hypot(step.x, step.y);
      const runOnSpeed = Math.min(stepSpeed, MOVEMENT.sprintSpeed);
      movementPlayer.position = { x: setPieceTarget.target.x, y: setPieceTarget.target.y };
      movementPlayer.velocity =
        stepSpeed > 0.01
          ? { x: (step.x / stepSpeed) * runOnSpeed, y: (step.y / stepSpeed) * runOnSpeed }
          : { x: 0, y: 0 };
    }
    if (keeperAction?.exact && !input.restartRun) {
      // logic.md 25.37 LB5: the dive ends with his hands at the ball; he lands there.
      movementPlayer.position = { x: keeperAction.target.x, y: keeperAction.target.y };
      movementPlayer.velocity = { x: 0, y: 0 };
    }

    const movedDistance = distance({ x: prev.x, y: prev.y }, movementPlayer.position);
    const movementIntensity = getMatchMovementIntensity(intent, movedDistance);
    const nextStamina = updateMatchStamina({
      current: movementPlayer.stamina,
      natural: player.raw.stats.stamina,
      intensity: movementIntensity,
      elapsedSeconds: movementDeltaSeconds,
      // logic.md 5.10 PB2: Box-to-Box (and Hole Player, Dummy Runner) burn more.
      fatigueLoad: flow.fatigueLoad * getPlayerStyleStaminaScale(getActiveStyleOf(player)),
    });

    const movement = createPlayerMotion({
      current: { x: prev.x, y: prev.y },
      next: movementPlayer.position,
      target: movementPlayer.targetPosition,
      intent,
    });

    return {
      userPlayerId: player.userPlayerId,
      playerId: player.playerId,
      teamId: player.teamId,
      side: player.side,
      role: player.role,
      displayRole: player.displayRole,
      name: player.name,
      shortName: player.shortName,
      slug: player.slug,
      aiProfile: player.raw.aiProfile,
      stats: player.raw.stats,
      feet: player.raw.feet,
      // logic.md 5.10 PB1: carried frame to frame (absent without a style).
      ...(player.playStyle
        ? { playStyle: player.playStyle, playStyleStrength: player.playStyleStrength }
        : {}),
      teamTactics: player.teamTactics,
      defensiveTactics: player.defensiveTactics,
      skills: player.raw.skills,
      skillSlugs: player.skillSlugs,
      skillCharges: normalizeSkillCharges(player.raw.skills, player.skillCharges),
      x: clamp(movementPlayer.position.x, 0, 100),
      y: clamp(movementPlayer.position.y, 0, 100),
      homeX: player.anchors.x,
      homeY: player.anchors.y,
      vx: Number(movementPlayer.velocity.x.toFixed(4)),
      vy: Number(movementPlayer.velocity.y.toFixed(4)),
      targetX: clamp(movementPlayer.targetPosition.x, 0, 100),
      targetY: clamp(movementPlayer.targetPosition.y, 0, 100),
      aiState,
      stamina: nextStamina,
      sprintBurst: nextSprintBurst,
      card: player.card ?? null,
      tackleState: player.tackleState,
      activeSkill: null,
      hasBall: false,
      offside: buildOffsideDebug({
        player,
        playerPosition: movementPlayer.position,
        possession: input.possession,
        ball: input.ball,
        defending: input.opponentLineup,
        previousPositionState: input.positionState,
        runTimingState: aiState,
        isIntendedReceiver: input.intendedReceiverId === player.userPlayerId,
        runTiming,
      }),
      attackingIntent,
      runTiming,
      defensiveAssignment,
      move: movement,
    };
  });
}

const MOVEMENT_URGENCY_BALANCE = Object.freeze({
  /** Out-of-position players jog rather than stroll back into shape. */
  jogDistance: 4,
  /** Recovery sprint: this far from the goal-side target… */
  sprintRetreatDistance: 4.5,
  /** …while the ball is level with the player or past him (units of cover left). */
  sprintCoverMargin: 9,
});

/**
 * Gait floor for players without the ball (plan.md Phase 7). Defenders who are
 * level with the ball or already beaten sprint towards their goal; anybody far
 * from his slot at least jogs.
 */
/**
 * plan.md 2.6: states in which a winger or full back keeps his lane (holding
 * the shape, waiting onside, running down his flank), so the attacking width
 * applies. Runs inside the channels (diagonal, third man, box) keep their line.
 */
const ATTACKING_WIDTH_STATES = new Set<PlayerAIState>([
  "HOLD_POSITION",
  "MOVE_TO_SPACE",
  "SUPPORT_ATTACK",
  "PASS_SUPPORT",
  "HOLD_WIDTH",
  "OVERLAP",
  "HOLD_DEPTH",
  "RECOVER_SHAPE",
  "DELAY_RUN",
  "STAY_ONSIDE",
  "CURVED_RUN",
  "DROP_SHORT",
  "CHECK_BACK_ONSIDE",
]);

function getMovementUrgency(input: {
  side: Side;
  role: string;
  onAttack: boolean;
  position: TrajectoryPoint;
  target: TrajectoryPoint;
  ball: TrajectoryPoint;
  isUrgentSupport?: boolean;
}): "jog" | "sprint" | null {
  if (normalizeRole(input.role) === "GK") return null;
  const balance = MOVEMENT_URGENCY_BALANCE;
  // N20 / N21: the carrier needs him now.
  if (input.isUrgentSupport && distance(input.position, input.target) >= 5) return "sprint";
  const towardOwnGoal = -attackDirection(input.side);
  const retreat = (input.target.y - input.position.y) * towardOwnGoal;
  const coverBehindBall = (input.position.y - input.ball.y) * towardOwnGoal;
  if (
    !input.onAttack &&
    retreat >= balance.sprintRetreatDistance &&
    coverBehindBall <= balance.sprintCoverMargin
  ) {
    return "sprint";
  }
  return distance(input.position, input.target) >= balance.jogDistance ? "jog" : null;
}

/** logic.md 25.36: who is in the play and how hard he runs. */
export const INVOLVED_PACE_BALANCE = Object.freeze({
  /** MS2b: attackers this close to the ball support the play… */
  attackSupportMeters: 25,
  /** …defenders this close are in it (support pace only, never a sprint burst). */
  defendNearMeters: 12,
  /**
   * MS2b: a supporter drives only when his spot is more than this many frames
   * of jogging away (≈ 1.8 s): he must hurry to be there in time.
   */
  supportReachShare: 5,
  /** MS1: a second presser (not the designated one) sprints only this close to the ball. */
  pressBurstMeters: 15,
  /** MS1: a planned box run is a reason to sprint only with the ball this close. */
  boxRunBallMeters: 35,
  /** MS2: chance to start a burst = base + work × willingness + stamina term, within [min, max]. */
  sprintBase: 0.14,
  sprintWorkRate: 0.12,
  sprintStamina: 0.08,
  staminaPivot: 55,
  staminaSpan: 45,
  minSprint: 0.08,
  maxSprint: 0.3,
  /** MS2: a burst lasts base + vigour × span seconds of movement (≈ 1.7–3.5 s on screen), ± jitter. */
  burstBaseSeconds: 1.2,
  burstVigourSeconds: 1.3,
  burstJitterSeconds: 0.25,
  /** MS2: recovery after a full burst: base − vigour × span seconds. */
  recoveryBaseSeconds: 7,
  recoveryVigourSeconds: 2.5,
  /** Vigour from stamina: 0 at this stamina, 1 at 100. */
  vigourStaminaFloor: 40,
});

const INVOLVED_ATTACK_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "ATTACK_SPACE_BEHIND",
  "RUN_ON_SHOULDER",
  "CURVED_RUN",
  "DIAGONAL_RUN",
  "THIRD_MAN_RUN",
  "BACK_POST_RUN",
  "OVERLAP",
  "UNDERLAP",
  "RECEIVE_PASS",
]);
const INVOLVED_ATTACK_RUNS: ReadonlySet<string> = new Set([
  "RECEIVE",
  "ONE_TWO_RETURN",
  "THIRD_MAN_RUN",
  "OVERLAP",
  "UNDERLAP",
  "BOX_RUN",
]);
/** MS1: closing the carrier down or going for the ball (TRACK_RUNNER drives instead, MS2b). */
const INVOLVED_DEFEND_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "TACKLE_APPROACH",
  "TACKLE_COMMIT",
  "INTERCEPT",
]);
/** MS1: a run the timing has released (not one being prepared or held). */
const RELEASED_RUN_TIMING: ReadonlySet<string> = new Set(["TriggerRun", "CurveRun", "ReceivePass"]);
/** MS1: getting back once the ball has gone past him. */
const INVOLVED_RECOVERY_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "RECOVER_DEFENSE",
  "RECOVER_SHAPE",
  "RETREAT",
]);

/**
 * logic.md 25.36 MS1–MS2b: only a player with a reason to run (receiver,
 * purposeful run, presser, tracker, beaten defender) sprints, and in bursts:
 * a burst of ~2–4 s, then a recovery before the next one. A supporter near the
 * ball drives (85 % of a sprint) only when his spot is out of jogging reach.
 * Everybody else returns null and keeps his usual gait (MS4).
 */
export function getInvolvedPace(input: {
  onAttack: boolean;
  aiState: PlayerAIState;
  ballMeters: number;
  isIntendedReceiver: boolean;
  isPress: boolean;
  runType: string | null;
  sprintingBack: boolean;
  /** The ball is nearer his own goal than he is: he has been passed. */
  ballPastHim?: boolean;
  stamina: number;
  /** defensiveWorkRate tendency, 0.45–1.8. */
  workRate: number;
  random: () => number;
  /** MS2: his burst / recovery from the last frame. */
  burst?: SprintBurst | null;
  /** Seconds of movement in this frame. */
  seconds?: number;
  /** MS2b: metres to his target, and what he covers jogging this frame. */
  targetMeters?: number;
  jogReachMeters?: number;
  /** MS1: the run-timing state of his run, when he has one. */
  runTimingState?: string | null;
}): { pace: "sprint" | "drive" | null; burst: SprintBurst | null } {
  const balance = INVOLVED_PACE_BALANCE;
  const seconds = Math.max(0, input.seconds ?? 0.45);
  // MS1: a run counts once it is released; a run being prepared or held does not.
  const releasedRun =
    INVOLVED_ATTACK_STATES.has(input.aiState) &&
    (input.runTimingState == null || RELEASED_RUN_TIMING.has(input.runTimingState));
  const plannedRun =
    input.runType != null &&
    INVOLVED_ATTACK_RUNS.has(input.runType) &&
    (input.runType !== "BOX_RUN" || input.ballMeters <= balance.boxRunBallMeters);
  const hasReason = input.onAttack
    ? input.isIntendedReceiver || releasedRun || plannedRun
    : input.isPress ||
      INVOLVED_DEFEND_STATES.has(input.aiState) ||
      (input.aiState === "PRESS_BALL" && input.ballMeters <= balance.pressBurstMeters) ||
      // A defender sprinting back already runs flat out by his urgency; only a
      // beaten one (ball past him) gets a burst on top.
      (Boolean(input.ballPastHim) &&
        (input.sprintingBack || INVOLVED_RECOVERY_STATES.has(input.aiState)));
  // MS2b: near the ball, or tracking a runner, he may drive to keep up.
  const supports =
    input.aiState === "TRACK_RUNNER" ||
    input.ballMeters <= (input.onAttack ? balance.attackSupportMeters : balance.defendNearMeters);
  const willingness = clamp((input.workRate - 0.45) / (1.8 - 0.45), 0, 1);
  const vigour =
    0.5 * willingness +
    0.5 * clamp((input.stamina - balance.vigourStaminaFloor) / (100 - balance.vigourStaminaFloor), 0, 1);
  const recoveryFor = (share: number) =>
    (balance.recoveryBaseSeconds - balance.recoveryVigourSeconds * vigour) * clamp(share, 0, 1);
  const previous = input.burst ?? null;

  // Recovering: no burst and no drive until it is over.
  if (previous && previous.recover > 0) {
    const recover = previous.recover - seconds;
    return { pace: null, burst: recover > 0 ? { used: 0, limit: 0, recover } : null };
  }
  // A burst running on.
  if (previous && previous.used > 0) {
    if (!hasReason) {
      // The reason to run went away: recover in proportion to what he ran.
      const recover = recoveryFor(previous.used / Math.max(0.1, previous.limit));
      return { pace: null, burst: recover > 0 ? { used: 0, limit: 0, recover } : null };
    }
    const used = previous.used + seconds;
    return {
      pace: "sprint",
      burst: used >= previous.limit ? { used: 0, limit: 0, recover: recoveryFor(1) } : { ...previous, used },
    };
  }
  // A reason to run: start a burst with a chance from willingness and stamina.
  if (hasReason) {
    const startChance = clamp(
      balance.sprintBase +
        balance.sprintWorkRate * willingness +
        (balance.sprintStamina * (input.stamina - balance.staminaPivot)) / balance.staminaSpan,
      balance.minSprint,
      balance.maxSprint,
    );
    if (input.random() < startChance) {
      const limit =
        balance.burstBaseSeconds +
        balance.burstVigourSeconds * vigour +
        (input.random() - 0.5) * 2 * balance.burstJitterSeconds;
      return { pace: "sprint", burst: { used: seconds, limit, recover: 0 } };
    }
  }
  // MS2b: a supporter only drives when his spot is out of jogging reach
  // (a player with a reason who did not burst just keeps his gait).
  if (
    !hasReason &&
    supports &&
    input.targetMeters != null &&
    input.jogReachMeters != null &&
    input.targetMeters > input.jogReachMeters * balance.supportReachShare
  ) {
    return { pace: "drive", burst: null };
  }
  return { pace: null, burst: null };
}

function getMovementDeltaScale(input: {
  isIntendedReceiver: boolean;
  isKeeperAction: boolean;
  isLooseBallChase: boolean;
  isPress: boolean;
  onAttack: boolean;
  passInFlight: boolean;
  isUrgentSupport?: boolean;
}) {
  if (input.isKeeperAction) return 1.15;
  if (input.isLooseBallChase) return LOOSE_BALL_CHASE_MULTIPLIER;
  if (input.isIntendedReceiver) return 1.08;
  if (input.passInFlight && !input.onAttack) return input.isPress ? 0.58 : 0.72;
  if (input.isPress) return 0.78;
  return input.isUrgentSupport ? URGENT_SUPPORT_MULTIPLIER : 1;
}

function createInitialPositionState(
  home: InternalLineupPlayer[],
  away: InternalLineupPlayer[],
  possession: Side = "home",
  matchStats?: MatchSummary,
): PositionState {
  const players = new Map<
    number,
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      targetX: number;
      targetY: number;
      aiState: PlayerAIState;
    }
  >();
  [...home, ...away].forEach((player) =>
    players.set(player.userPlayerId, {
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      targetX: player.anchors.x,
      targetY: player.anchors.y,
      aiState: "HOLD_POSITION",
    }),
  );
  return {
    players,
    ball: { x: 50, y: 50 },
    possession,
    possessionTicks: 0,
    tacticalPhase: "IN_POSSESSION_BUILDUP",
    matchStats: cloneMatchSummary(matchStats),
  };
}

function getTunnelBallSpot(): TrajectoryPoint {
  return { x: 96, y: 50 };
}

function getTunnelTargetForPlayer(player: InternalLineupPlayer, index: number): TrajectoryPoint {
  const row = Math.floor(index / 4);
  const lane = (index % 4) - 1.5;
  const teamOffset = player.side === "home" ? -2.8 : 2.8;

  return {
    x: clamp(94.5 - row * 0.7, 90, 97.5),
    y: clamp(50 + teamOffset + lane * 1.85, 41, 59),
  };
}

function extractPositionState(snapshot: MatchSnapshot): PositionState {
  const players = new Map<
    number,
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      targetX: number;
      targetY: number;
      aiState: PlayerAIState;
      sprintBurst?: SprintBurst | null;
    }
  >();
  [...snapshot.homePlayers, ...snapshot.awayPlayers].forEach((player) =>
    players.set(player.userPlayerId, {
      x: player.x,
      y: player.y,
      vx: player.vx ?? 0,
      vy: player.vy ?? 0,
      targetX: player.targetX ?? player.x,
      targetY: player.targetY ?? player.y,
      aiState: player.aiState ?? "HOLD_POSITION",
      // logic.md 25.36 MS2: a burst or its recovery carries over.
      sprintBurst: player.sprintBurst ?? null,
    }),
  );
  const runUpTakerId = snapshot.ball.ownerPlayerId ?? snapshot.highlight?.actorPlayerId ?? null;
  return {
    players,
    restartRunUp:
      snapshot.matchStep === "play" &&
      Number(snapshot.highlight?.restartHoldMs ?? 0) > 0 &&
      RUN_UP_EVENTS.has(snapshot.highlight?.event ?? null) &&
      runUpTakerId != null
        ? { takerId: runUpTakerId, spot: { x: snapshot.ball.x, y: snapshot.ball.y } }
        : null,
    lastPasserId: snapshot.ball.lastPasserId ?? null,
    lastPass: snapshot.ball.lastPass ?? null,
    attackingIntents: [...snapshot.homePlayers, ...snapshot.awayPlayers]
      .map((player) => player.attackingIntent)
      .filter((intent): intent is AttackingIntent => Boolean(intent)),
    ball: { x: snapshot.ball.x, y: snapshot.ball.y },
    possession: snapshot.possession,
    possessionTicks: Number(snapshot.tactical?.possessionTicks ?? 1),
    tacticalPhase: snapshot.tactical?.phase,
    matchStats: cloneMatchSummary(snapshot.matchStats),
  };
}
