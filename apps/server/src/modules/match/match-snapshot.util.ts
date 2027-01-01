/**
 * Snapshot building: frame duration, run-ups, goal-net placement and position state.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { planRecoverySupport, RECOVERY_SUPPORT_BALANCE } from "./match-midfield.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { resolveKickingPower } from "src/modules/player/player-stats.util";
import { EMatchEvent } from "./enums";
import { isLoftedPassStyle } from "./match-pass-interception.util";
import { TrajectoryPoint } from "./match-skills.util";
import { PlayerAIState, TacticalPhase, SIM_TICK_SECONDS } from "./match-movement.util";
import { getRunUpMs, getRunUpSpot, RESTART_BALANCE } from "./match-restart.util";
import type { AttackingDecision, AttackingIntent } from "./match-attacking-ai.util";
import { getMatchMovementDeltaSeconds } from "./match-flow.util";
import type {
  Side,
  MatchStep,
  PassTargetIntent,
  PlayerMoveIntent,
  KeeperReactionAction,
  LooseBallState,
  BallTouch,
  MatchShotView,
  PassCredit,
  SetPiecePlayerTarget,
  MatchRestart,
  MatchSummary,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import {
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
  TRANSITION_PHASE_TICKS,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  oppositeSide,
  getPlayerPosition,
  normalizeRole,
  attackDirection,
  clamp,
} from "./match-geometry.util";
import { inferPreferredFoot, resetUsedSkillChargeForSnapshot } from "./match-player.util";
import {
  getDisplayMatchMinute,
  getDisplayMatchClockSecond,
  getDisplayMatchClock,
} from "./match-clock.util";
import { cloneMatchSummary, updateMatchSummary } from "./match-stats.util";
import {
  shouldAttachBallToOwner,
  getBallCarryPosition,
  type BallChaseOrder,
  planSnapshotBallRace,
  alignBallPathEndpoint,
  getBallVisualSpeed,
} from "./match-ball.util";
import { getAttackAwarenessShare } from "./match-offside.util";
import { getFreeKickWallTargets, getFreeKickSetupKind } from "./match-setpiece-setup.util";
import { isRestartSetupEvent } from "./match-setpiece.util";
import { projectPlayers } from "./match-projection.util";
import {
  getGoalReasonLabel,
  getWrongWayRoll,
  resolveBeatenKeeper,
} from "./match-shot-height.util";
import { resolveDefensiveUtilityPlan } from "./match-decision.util";

/**
 * logic.md 25.23 BF15: a frame whose ball is in the air as a lofted ball: a
 * lofted pass, cross or goal kick, a clearance (C1–C13), or a lofted ball met
 * in the air and coming off a player (A3, A4, A6, AD5, AD7), also from the
 * duel where it drops (a TACKLE frame, logic.md 25.51 CB2).
 */
function isLoftedFlightHighlight(highlight: MatchSnapshot["highlight"]): boolean {
  const outcome = String(highlight.outcome ?? "");
  if (highlight.event === EMatchEvent.PASS) {
    const style = highlight.passStyle;
    return (style != null && isLoftedPassStyle(style)) || /^C\d/.test(outcome);
  }
  return (
    (highlight.event === EMatchEvent.INTERCEPTION && /^(A[346]|AD[57])$/.test(outcome)) ||
    (highlight.event === EMatchEvent.TACKLE && /^(A[34]|AD5)$/.test(outcome))
  );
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

export function buildSnapshot(input: {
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
  /** logic.md 25.40 GK2 / GK4: the shot of this frame as it is drawn. */
  shot?: MatchShotView | null;
  setPieceTargetsOverride?: Map<number, SetPiecePlayerTarget>;
  restart?: MatchRestart | null;
  attackingDecision?: AttackingDecision;
  /** Last player to touch the ball; defaults to the owner's or the event's side. */
  lastTouchSide?: Side;
  loose?: LooseBallState | null;
  /** The owner runs to a loose ball and collects it during this frame. */
  collectsLooseBall?: boolean;
  passCredit?: PassCredit;
  /** logic.md 22.2 TK5: the actor went past a man in this frame. */
  beatsMan?: boolean;
  /** Off for deliveries whose runs are set by a set-piece routine. */
  ballRace?: boolean;
  /** logic.md 25.21 AD13: defenders who read a lofted ball attack or cover the drop. */
  aerialChase?: Map<number, BallChaseOrder>;
  /** Players busy with the action itself (tackling, blocking): they do not chase. */
  committedIds?: number[];
  /** logic.md 25.51 CB6: who meets the ball on its way in this frame, where and when. */
  ballTouch?: BallTouch | null;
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
  // logic.md 25.51 CB7: he has been to the ball in this frame: he chases no more.
  const touchSpot = input.ballTouch?.spot;
  if (input.ballTouch && touchSpot) raceChase.delete(input.ballTouch.playerId);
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
    matchMinute: getDisplayMatchMinute(input.second, input.phase),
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
    input.ballTouch && touchSpot
      ? new Map<number, SetPiecePlayerTarget>([
          ...(input.setPieceTargetsOverride ?? []),
          [
            input.ballTouch.playerId,
            {
              target: touchSpot,
              intent: "press",
              aiState: input.ballTouch.aiState ?? "PRESS_BALL",
              exact: true,
            },
          ],
        ])
      : (input.setPieceTargetsOverride ?? new Map<number, SetPiecePlayerTarget>()),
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
    isLoftedFlight: isLoftedFlightHighlight(input.highlight),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    frameSeconds: durationMs / 1000,
    matchMinute: getDisplayMatchMinute(input.second, input.phase),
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
    isLoftedFlight: isLoftedFlightHighlight(input.highlight),
    highlightEvent: input.highlight.event,
    activeSkill: input.activeSkill,
    keeperAction: input.keeperAction ?? null,
    matchStep: input.matchStep,
    tick: input.tick,
    previousPossession,
    possessionTicks,
    tacticalPhase,
    actionDeltaSeconds,
    frameSeconds: durationMs / 1000,
    matchMinute: getDisplayMatchMinute(input.second, input.phase),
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
  const ballTrajectory = alignBallPathEndpoint(input.ballPath, finalBall);
  // logic.md 25.40 GK4: a goal beats the keeper's reach where it can be seen.
  // Drawing only (GK1): his stamina and everything decided this frame stay as they were.
  const beatenKeeperId =
    input.highlight.event === EMatchEvent.GOAL ? (input.shot?.keeperId ?? null) : null;
  const beatenKeeper =
    beatenKeeperId == null
      ? undefined
      : allRenderPlayers.find((player) => player.userPlayerId === beatenKeeperId);
  const keeperStand =
    beatenKeeperId == null ? undefined : input.positionState.players.get(beatenKeeperId);
  // GK7: finishing against reflexes, and a roll that is no draw of the engine.
  const wrongWaySeed = beatenKeeperId == null ? undefined : input.shot?.wrongWay;
  const wrongWayShooter = wrongWaySeed
    ? [...input.homeLineup, ...input.awayLineup].find(
        (player) => player.userPlayerId === wrongWaySeed.shooterId,
      )
    : undefined;
  const wrongWayKeeper = wrongWayShooter
    ? [...input.homeLineup, ...input.awayLineup].find(
        (player) => player.userPlayerId === beatenKeeperId,
      )
    : undefined;
  const beatenKeeperView =
    input.shot && beatenKeeper && keeperStand
      ? resolveBeatenKeeper({
          height: input.shot.height,
          path: [prevBall, ...ballTrajectory],
          stand: { x: keeperStand.x, y: keeperStand.y },
          dived:
            input.keeperAction?.playerId === beatenKeeperId
              ? { x: beatenKeeper.x, y: beatenKeeper.y }
              : null,
          diveTarget: input.shot.diveTarget,
          wrongWay:
            wrongWaySeed && wrongWayShooter && wrongWayKeeper
              ? {
                  finishing: wrongWayShooter.raw.stats.finish,
                  reflexes: wrongWayKeeper.raw.stats.gkReflex,
                  roll: getWrongWayRoll(
                    wrongWaySeed.seedTick,
                    input.frameId,
                    wrongWaySeed.shooterId,
                  ),
                  sideRoll: getWrongWayRoll(
                    wrongWaySeed.seedTick,
                    input.frameId,
                    wrongWaySeed.shooterId,
                    1,
                  ),
                }
              : null,
        })
      : null;
  // GK5 / GK7: a penalty he guessed the wrong way. The engine drew that dive already.
  const goalReason =
    beatenKeeperView?.reason ??
    (input.highlight.event === EMatchEvent.GOAL && input.shot?.wrongGuess ? "wrong_way" : null);
  if (beatenKeeper && beatenKeeperView?.spot) {
    const spot = {
      x: clamp(beatenKeeperView.spot.x, 0, 100),
      y: clamp(beatenKeeperView.spot.y, 0, 100),
    };
    beatenKeeper.x = spot.x;
    beatenKeeper.y = spot.y;
    beatenKeeper.vx = 0;
    beatenKeeper.vy = 0;
    beatenKeeper.targetX = spot.x;
    beatenKeeper.targetY = spot.y;
    beatenKeeper.aiState = "KEEPER_DIVE";
    if (beatenKeeper.move) {
      beatenKeeper.move = {
        ...beatenKeeper.move,
        toX: spot.x,
        toY: spot.y,
        targetX: spot.x,
        targetY: spot.y,
      };
    }
  }
  const shotHighlight = input.shot
    ? {
        ...input.highlight,
        shotHeight: beatenKeeperView?.height ?? input.shot.height,
        ...(goalReason
          ? {
              goalReason,
              label: `${input.highlight.label}, ${getGoalReasonLabel(goalReason)}`,
            }
          : {}),
      }
    : input.highlight;
  // logic.md 25.51 CB6: the touch waits for the run-up of a set kick.
  const touchHighlight = input.ballTouch
    ? {
        contact: {
          x: Number(clamp(input.ballTouch.point.x, 0, 100).toFixed(3)),
          y: Number(clamp(input.ballTouch.point.y, 0, 100).toFixed(3)),
          atMs: Math.round(clamp(input.ballTouch.atMs + runUpMs, 0, durationMs - 1)),
        },
      }
    : {};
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
    beatsMan: input.beatsMan,
  });
  const lastTouchSide =
    input.lastTouchSide ??
    (controlledOwnerId != null ? input.ballOwner.side : getDefaultLastTouchSide(input));

  return {
    frameId: input.frameId,
    tick: input.tick,
    durationMs,
    matchStep: input.matchStep,
    minute: getDisplayMatchMinute(input.second, input.phase),
    second: input.second,
    displaySecond: getDisplayMatchClockSecond(input.second),
    clockLabel: getDisplayMatchClock(input.second, input.phase),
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
      trajectory: ballTrajectory,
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
          ? { ...shotHighlight, ...touchHighlight, runUpMs }
          : { ...shotHighlight, ...touchHighlight },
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

export function createInitialPositionState(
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

export function getTunnelBallSpot(): TrajectoryPoint {
  return { x: 96, y: 50 };
}

export function extractPositionState(snapshot: MatchSnapshot): PositionState {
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
      fastRun?: boolean;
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
      // logic.md 25.36 MS2: a fast run carries over.
      ...(player.fastRun ? { fastRun: true } : {}),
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
      .filter((intent): intent is AttackingIntent => Boolean(intent))
      // A key that is there but undefined would overwrite when intents are merged,
      // and is gone once the frame has been stored as JSON: both must play alike.
      .map(
        (intent) =>
          Object.fromEntries(
            Object.entries(intent).filter(([, value]) => value !== undefined),
          ) as AttackingIntent,
      ),
    teamMemory: snapshot.teamMemory,
    ball: { x: snapshot.ball.x, y: snapshot.ball.y },
    possession: snapshot.possession,
    possessionTicks: Number(snapshot.tactical?.possessionTicks ?? 1),
    tacticalPhase: snapshot.tactical?.phase,
    matchStats: cloneMatchSummary(snapshot.matchStats),
  };
}
