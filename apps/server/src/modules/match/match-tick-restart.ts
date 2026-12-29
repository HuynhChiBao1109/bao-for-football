/**
 * generateNextMatchTick steps for dead balls and restarts: kickoff, half / full time,
 * goal, offside, free kick, penalty, foul, corner, keeper hold and out of play (plan.md Phase 4.2).
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import { getSkillLabel } from "./match-skills.util";
import { getMatchActionDurationMs, getMatchPassPresentation } from "./match-flow.util";
import type { Side, AerialOut, MatchRestart, MatchNextTickResult } from "./match-types";
import {
  MATCH_CLOCK_SECONDS,
  KEEPER_HOLD_FRAME_DURATION_MS,
  PENALTY_KICK_FRAME_DURATION_MS,
  HALF_TIME_WHISTLE_DURATION_MS,
  HALF_TIME_TUNNEL_DURATION_MS,
  SECOND_HALF_KICKOFF_DURATION_MS,
  GOAL_CELEBRATION_DURATION_MS,
  KICKOFF_WHISTLE_DURATION_MS,
  FRAMES_PER_ACTION,
} from "./match-constants";
import {
  getFoulSpot,
  isPenaltyFoul,
  findNearestPlayer,
  distance,
  distanceToAttackingGoal,
  normalizeRole,
  clamp,
} from "./match-geometry.util";
import { consumeSkillCharge, getChargedSkill } from "./match-player.util";
import {
  resetLineupsToOwnHalf,
  applyHomeKickoffPair,
  applyAwayKickoffPair,
} from "./match-lineup.util";
import { createHighlight } from "./match-stats.util";
import { pathBetween, fixedBallPath, getLoftedDefenceChase } from "./match-ball.util";
import { getKeeperHoldTargets } from "./match-keeper.util";
import {
  selectFreeKickWall,
  getFreeKickCrossTargets,
  getFreeKickSetupTargetsForRestart,
  getFreeKickSetupKind,
  getCornerKickAttackTargets,
  getPenaltyKickSetupTargets,
  getRestartDurationMs,
  getOutOfPlaySetupTargets,
  getRestartPlayTargets,
  planFreeKickRoutine,
  planOutOfPlayRoutine,
} from "./match-setpiece-setup.util";
import {
  getPassBreakFrame,
  getPassFlightScale,
  getPassBreakTiming,
  resolveDebugPassInterception,
} from "./match-pass-flight.util";
import {
  getPenaltySpot,
  choosePenaltyTaker,
  chooseFreeKickTaker,
  findNearestOutfieldPlayer,
  shouldTakeQuickFreeKick,
  resolvePenaltyKickAction,
  resolveFreeKickAction,
  isOutOfPlayRestartEvent,
  resolveOutOfPlayEvent,
  resolveOutOfPlayRestart,
  resolveCornerDeliveryResult,
  buildCornerCrossPath,
} from "./match-setpiece.util";
import {
  buildSnapshot,
  createInitialPositionState,
  getTunnelBallSpot,
} from "./match-snapshot.util";
import type { TickInputState, TickClockState } from "./match-tick-context";

/** Tick 0: the first-half kickoff. */
export function resolveFirstKickoffTick(tick: TickInputState): MatchNextTickResult | undefined {
  const { latestTick, homeLineup, frameId, awayLineup, previousPositionState, input } = tick;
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
  return undefined;
}

/** Half-time whistle, tunnel, second-half kickoff and full time. */
export function resolveLifecycleTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    lifecycleAction,
    second,
    homeLineup,
    awayLineup,
    latestTick,
    fallbackHomeKickoff,
    previousPositionState,
    frameId,
    minute,
    nextTickValue,
  } = tick;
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
  return undefined;
}

/** The frame after a goal: celebration. */
export function resolveGoalCelebrationTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    frameId,
    minute,
    second,
    nextTickValue,
    previousPositionState,
  } = tick;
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
  return undefined;
}

/** After the celebration: both teams reset for the kickoff. */
export function resolveGoalResetTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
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
  return undefined;
}

/** Free kick after an offside call. */
export function resolveOffsideRestartTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
  if (latestTick.highlight?.event === EMatchEvent.OFFSIDE) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    // logic.md 25.39 OF4: taken where the offside player touched the ball, kept
    // off the lines.
    const spot = { x: clamp(latestTick.ball.x, 6, 94), y: clamp(latestTick.ball.y, 6, 94) };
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
    const setPieceRoutine = planFreeKickRoutine({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
      seed: tick.actionTick,
    });
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
      routine: setPieceRoutine,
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
    if (setPieceRoutine) snapshot.setPieceRoutine = setPieceRoutine;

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
  return undefined;
}

/** The free kick is taken. */
export function resolveFreeKickTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    actionTick,
    minute,
    frameId,
    second,
    nextTickValue,
  } = tick;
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
    // logic.md 25.49 BC3.
    const freeKickRoutine =
      latestTick.setPieceRoutine?.restart === "free_kick" ? latestTick.setPieceRoutine : null;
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
      routine: freeKickRoutine,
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
      shot: freeKick.shot,
      forceAttachBall: freeKick.forceAttachBall,
      forceLooseBall: freeKick.forceLooseBall,
      loose: freeKick.loose,
      ballTouch: freeKick.ballTouch,
      // logic.md 25.13 F16: the receiver of a short free kick waits for the ball.
      passTargetIntent: freeKick.passTargetIntent,
      setPieceTargetsOverride:
        freeKick.crossTarget && freeKickRoutine
          ? getFreeKickCrossTargets({
              attacking: attackingLineup,
              defending: defendingLineup,
              possession: freeKickSide,
              restart,
              target: freeKick.crossTarget,
              routine: freeKickRoutine,
              winnerId: freeKick.nextOwner.userPlayerId,
              positionState: previousPositionState,
            })
          : undefined,
      durationMsOverride:
        freeKick.durationMs ??
        (freeKick.decision === "shoot"
          ? getMatchActionDurationMs({ kind: "shot", distance: freeKick.distanceToGoal })
          : getMatchActionDurationMs({
              kind: "pass",
              distance: distance(restart.spot, freeKick.target),
              // F17: crosses hang in the air; a short ball is a ground pass.
              style: freeKick.passStyle ?? "cross",
            })),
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
  return undefined;
}

/** The penalty is taken. */
export function resolvePenaltyTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    actionTick,
    frameId,
    minute,
    second,
    nextTickValue,
    previousPositionState,
  } = tick;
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
      shot: penalty.shot,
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
  return undefined;
}

/** Free-kick (or penalty) setup after a foul. */
export function resolveFoulTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
  if (latestTick.highlight?.event === EMatchEvent.FOUL) {
    const freeKickSide = latestTick.possession ?? "home";
    const attackingLineup = freeKickSide === "home" ? homeLineup : awayLineup;
    const defendingLineup = freeKickSide === "home" ? awayLineup : homeLineup;
    // logic.md 25.52 LT5: called back, it is taken where the foul was, never "quick".
    const spot = getFoulSpot(latestTick);
    const isCalledBack = latestTick.advantage?.status === "called_back";
    const taker =
      attackingLineup.find(
        (player) => player.userPlayerId === latestTick.highlight?.actorPlayerId,
      ) ??
      findNearestPlayer(attackingLineup, spot, (player) => player.role !== "GK") ??
      attackingLineup[0];

    if (isPenaltyFoul(freeKickSide, spot)) {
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

    const quickTaker =
      findNearestOutfieldPlayer(attackingLineup, spot, previousPositionState) ?? taker;
    const quick =
      !isCalledBack &&
      shouldTakeQuickFreeKick({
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
    const setPieceRoutine = planFreeKickRoutine({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
      seed: tick.actionTick,
    });
    const setupTargets = getFreeKickSetupTargetsForRestart({
      attacking: attackingLineup,
      defending: defendingLineup,
      possession: freeKickSide,
      restart,
      positionState: previousPositionState,
      routine: setPieceRoutine,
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
      // Called back, the ball is brought back from where play had got to.
      ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, spot),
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
    if (setPieceRoutine) snapshot.setPieceRoutine = setPieceRoutine;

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
  return undefined;
}

/** Throw-in, goal kick or corner is taken. */
export function resolveOutOfPlayRestartTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    actionTick,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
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
      // logic.md 25.51 CB11: a corner hangs like a long or lofted pass.
      style: restart.isCornerCross ? "long" : restart.passStyle,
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
          passDurationMs: presentation.durationMs,
          positionState: previousPositionState,
        })
      : null;
    const cornerRoutine = restart.routine?.restart === "corner" ? restart.routine : null;
    const setPieceTargetsOverride = restart.isCornerCross || cornerRoutine
      ? getCornerKickAttackTargets({
          attacking,
          defending,
          possession: restart.possession,
          ball: restartSpot,
          target: restart.target,
          takerId: restart.taker.userPlayerId,
          receiverId: restart.receiver.userPlayerId,
          positionState: previousPositionState,
          routine: cornerRoutine,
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
            routine: restart.routine,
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
        restartBreakTiming?.durationMs ?? presentation.durationMs,
      positionState: previousPositionState,
    });
    // The header that follows may still be part of the routine (BC2).
    if (restart.isCornerCross && restart.routine) snapshot.setPieceRoutine = restart.routine;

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
  return undefined;
}

/** The corner delivery lands: header, claim or clearance. */
export function resolveCornerDeliveryTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    actionTick,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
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
      shot: cornerDelivery.shot,
      forceLooseBall: cornerDelivery.forceLooseBall,
      loose: cornerDelivery.loose,
      ballTouch: cornerDelivery.ballTouch,
      forceAttachBall: cornerDelivery.forceAttachBall,
      // The corner was counted when it was taken: cut out, it only did not arrive.
      ...(cornerDelivery.event === EMatchEvent.INTERCEPTION
        ? { passCredit: { side: cornerAttackingSide, attempted: 0, completed: -1 } }
        : {}),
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
  return undefined;
}

/** The keeper holds the ball after a save or a claim. */
export function resolveKeeperCollectedTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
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
  return undefined;
}

/** The ball has left the pitch: set up the restart. */
export function resolveOutOfPlayTick(tick: TickClockState): MatchNextTickResult | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
  const outOfPlay = resolveOutOfPlayEvent({
    latestTick,
    homeLineup,
    awayLineup,
    positionState: previousPositionState,
  });
  if (outOfPlay) {
    const setup = {
      event: outOfPlay.event,
      attacking: outOfPlay.restartSide === "home" ? homeLineup : awayLineup,
      defending: outOfPlay.restartSide === "home" ? awayLineup : homeLineup,
      possession: outOfPlay.restartSide,
      spot: outOfPlay.spot,
      takerId: outOfPlay.taker.userPlayerId,
      positionState: previousPositionState,
    };
    // logic.md 25.49 BC1 / BC4: the side agrees on a routine before it takes its places.
    const setPieceRoutine = planOutOfPlayRoutine({ ...setup, seed: tick.actionTick });
    const setupTargets = getOutOfPlaySetupTargets({ ...setup, routine: setPieceRoutine });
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
    if (setPieceRoutine) snapshot.setPieceRoutine = setPieceRoutine;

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
  return undefined;
}
