/**
 * Player projection: where every player moves each frame (movement intents, urgency, involved pace).
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import {
  ENGAGEMENT_BALANCE,
  getPlayerEngagementShare,
  scaleByEngagement,
} from "./match-engagement.util";
import { toMatchRole } from "./match-roles.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { resolveDefenseAwareness } from "src/modules/player/player-stats.util";
import { applyPlayStyleShape } from "./match-play-style.util";
import {
  applyPlayerStyleShape,
  getKeeperStyleHoldShift,
  getKeeperStyleRushOut,
  getPlayerStyleStaminaScale,
} from "./match-player-style.util";
import {
  getCarriedInstructionFields,
  getInstructionShapeTarget,
  getManMarkChase,
  getPlayerInstructionStaminaScale,
} from "./match-player-instruction.util";
import { EMatchEvent } from "./enums";
import { TrajectoryPoint } from "./match-skills.util";
import {
  getTacticalTarget,
  InvolvedPace,
  MOVEMENT,
  Player as MovementPlayer,
  PlayerAIState,
  TacticalPhase,
  predictBallIntercept,
  updatePlayerMovement,
} from "./match-movement.util";
import {
  getRestDefenseLineY,
  getRestPaceGap,
  keepRestDefenderOutOfBox,
} from "./match-attacking-structure.util";
import { getRestartRunStep } from "./match-restart.util";
import type { AttackingIntent } from "./match-attacking-ai.util";
import type {
  AttackingRunDecision,
  RunTimingState as AttackingRunTimingState,
} from "./match-attacking-runs.util";
import { BOX_SPLIT_BALANCE, isCrossComing } from "./match-box-split.util";
import { applyAttackingWidth, isInPenaltyArea } from "./match-tactics-shape.util";
import type { DefensiveAssignment, DefensivePlan } from "./match-defensive-ai.util";
import { getMatchMovementIntensity, resolveMatchFlow, updateMatchStamina } from "./match-flow.util";
import type {
  Side,
  MatchStep,
  PassTargetIntent,
  PlayerMoveIntent,
  PlayerMotion,
  KeeperReactionAction,
  SetPiecePlayerTarget,
  MatchRenderPlayer,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import {
  TRANSITION_PHASE_TICKS,
  PLAYER_MOVEMENT_TEMPO_MULTIPLIER,
  LOOSE_BALL_CHASE_MULTIPLIER,
  URGENT_SUPPORT_MULTIPLIER,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  distance,
  pitchDistanceMeters,
  normalizeRole,
  attackDirection,
  clamp,
} from "./match-geometry.util";
import {
  getActiveStyleOf,
  getClampedPlayerAiTendency,
  normalizeSkillCharges,
} from "./match-player.util";
import { getMovementTeamTactics } from "./match-lineup.util";
import { type BallChaseOrder, RACE_CHASE_BALANCE } from "./match-ball.util";
import {
  getOffsideAwareTarget,
  applyOnsideDiscipline,
  buildOffsideDebug,
} from "./match-offside.util";
import { RECEIVE_TOUCH_BALANCE } from "./match-loose-ball.util";
import {
  assignRestPressPartners,
  getRestPressShare,
  getRestPressTarget,
} from "./match-rest-press.util";
import { getKeeperRunMps } from "./match-keeper-claim.util";
import { findDropRunners, getOffBallPaceLimit } from "./match-off-ball-pace.util";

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

export function toRunTimingPlayerState(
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

export function getIntentForState(state: PlayerAIState): PlayerMoveIntent {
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

/** Beyond this distance (pitch units) the receiver runs onto the pass. */
const RUN_ONTO_PASS_DISTANCE = 4;

export function projectPlayers(input: {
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
  /** logic.md 25.60 NP3: a lofted ball is in the air in this frame. */
  isLoftedFlight?: boolean;
  highlightEvent: EMatchEvent | null;
  activeSkill: EPlayerSkill | null;
  keeperAction: KeeperReactionAction | null;
  matchStep: MatchStep;
  tick: number;
  previousPossession: Side;
  possessionTicks: number;
  tacticalPhase: TacticalPhase;
  actionDeltaSeconds: number;
  /** How long the frame is shown; the players move for `actionDeltaSeconds` of it. */
  frameSeconds: number;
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

  // logic.md 25.59 RP1: who stands ready to press whom should the ball be lost now.
  const restPressPartners =
    input.matchStep === "play" &&
    !input.restartRun &&
    input.lineup[0]?.side === input.possession
      ? assignRestPressPartners({
          ball: input.ball,
          holders: teammateMovement.filter(
            (item) => !item.hasBall && item.id !== input.intendedReceiverId,
          ),
          opponents: opponentMovement,
        })
      : null;

  // logic.md 25.60 NP3.
  const dropRunners =
    input.isLoftedFlight && input.matchStep === "play"
      ? findDropRunners({
          drop: input.ball,
          players: teammateMovement.filter((item) => normalizeRole(item.role) !== "GK"),
          committedIds: [...input.raceChase.keys(), input.intendedReceiverId, input.pressId],
        })
      : null;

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
      aiState =
        attackingIntent?.moveState ??
        toRunTimingPlayerState(runTiming.state, runTiming.runType);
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
      // logic.md 7.8 IT "đội hình": the coach's instructions move him too (none
      // without any); a push up the pitch is read against the offside line.
      if (player.instructions) {
        const instructed = getInstructionShapeTarget(player, target, input.ball);
        target = instructed.target;
        checksOnside = checksOnside || instructed.pushedUp;
      }
    }
    // logic.md 25.59 RP2: he holds his spot nearer to the man he would have to press.
    const restPressOpponent = restPressPartners?.get(player.userPlayerId);
    if (
      restPressOpponent &&
      !hasLooseBall &&
      !chaseOrder &&
      !keeperAction &&
      !input.freeKickWallTargets.has(player.userPlayerId) &&
      (!setPieceTarget || (setPieceTarget.openPlay && !setPieceTarget.afterRelease)) &&
      REST_PRESS_STATES.has(aiState) &&
      player.instructions?.defensiveSupport !== "stay_forward" &&
      !isInPenaltyArea(target, player.side)
    ) {
      target = getRestPressTarget({
        target,
        opponent: restPressOpponent,
        // logic.md 25.66 DE3.
        share: scaleByEngagement(
          ENGAGEMENT_BALANCE.restShare,
          getPlayerEngagementShare(player),
        ) * getRestPressShare({
          counterPress: player.defensiveTactics?.counterPress ?? 0.5,
          awareness: (resolveDefenseAwareness(player.raw.stats) - 40) / 60,
          work: (getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8) - 0.45) / 1.35,
        }),
      });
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
    // logic.md 25.36 MS1–MS2b: a fast run for players with a reason to run and
    // for a supporter whose spot is far out of jogging reach.
    const paceStamina = Number(movementPlayer.stamina ?? 70);
    const inOpenPlay =
      input.matchStep === "play" &&
      !hasBall &&
      !keeperAction &&
      !(setPieceTarget && input.restartRun) &&
      normalizeRole(player.role) !== "GK";
    const involvement = inOpenPlay
        ? getInvolvedPace({
            onAttack,
            aiState,
            ballMeters: pitchDistanceMeters({ x: prev.x, y: prev.y }, input.ball),
            isIntendedReceiver,
            // logic.md 25.45 DM1, DM3, DM5: he goes at once for his part in a pair.
            isPress: isPress || Boolean(defensiveAssignment?.urgent),
            // logic.md 7.8 MM5: keeping up with the man he marks by order (null without one).
            markChase: getManMarkChase(player, {
              assignment: defensiveAssignment,
              moveTarget: target,
              opponents: input.opponentLineup,
              ball: input.ball,
            }),
            runType: attackingIntent?.runType ?? null,
            runTimingState: attackingIntent?.timingState ?? attackingIntent?.runTiming?.state ?? null,
            sprintingBack: !onAttack && movementUrgency === "sprint",
            ballPastHim: (input.ball.y - prev.y) * -attackDirection(player.side) > 2,
            stamina: paceStamina,
            workRate: getClampedPlayerAiTendency(player, "defensiveWorkRate", 1, 0.45, 1.8),
            random: createDeterministicSkillRandom(input.tick * 71 + 5, player.userPlayerId),
            running: Boolean(prev.fastRun),
            // logic.md 25.34 WS4: the connector of a forward on the flank.
            // logic.md 25.44 MP3: his part in a movement play.
            playRun:
              onAttack && attackingIntent?.moveState
                ? { read: clamp((Number(player.raw.stats.attackAwareness ?? 70) - 55) / 40, 0, 1) }
                : // logic.md 25.58 AF8: a cross may come: he hurries to his place in the box.
                  onAttack &&
                    runTiming?.attacksBox &&
                    isCrossComing(input.ball, attackDirection(player.side) < 0 ? 4 : 96) &&
                    distance(prev, target) >= BOX_SPLIT_BALANCE.hurryUnits
                  ? { read: clamp((Number(player.raw.stats.attackAwareness ?? 70) - 55) / 40, 0, 1) }
                  : null,
            wideSupport:
              onAttack &&
              Boolean(attackingIntent?.isUrgent) &&
              // 25.58 AF5: and the holding midfielder who comes across.
              (attackingIntent?.midfieldDuty === "connector" ||
                attackingIntent?.midfieldDuty === "anchor") &&
              Math.abs(input.ball.x - 50) >= INVOLVED_PACE_BALANCE.wideSupportBallOffset
                ? { read: clamp((Number(player.raw.stats.attackAwareness ?? 70) - 55) / 40, 0, 1) }
                : null,
            // logic.md 30 BL16: the play has gone past him and his spot is further up.
            keepUp:
              onAttack && !hasLooseBall
                ? getKeepUpWithPlay({
                    role: player.role,
                    direction: attackDirection(player.side),
                    position: { x: prev.x, y: prev.y },
                    target,
                    ball: input.ball,
                    running: Boolean(prev.fastRun),
                    attackAwareness: player.raw.stats.attackAwareness,
                  })
                : null,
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
    // logic.md 25.60 NP3: while a lofted ball is in the air only the men who can
    // matter where it drops run for it; the others keep the shape.
    const pace =
      dropRunners && !dropRunners.has(player.userPlayerId) ? null : (involvement?.pace ?? null);
    movementPlayer.involvedPace = pace;
    // NP1, NP2: nobody is faster than his own sprint; a run is below it, and
    // without a reason to run he jogs.
    // logic.md 25.65 TM2: a keeper coming out for a loose ball has a pace of his own.
    const keeperComesOut =
      input.matchStep === "play" &&
      normalizeRole(player.role) === "GK" &&
      !hasBall &&
      !keeperAction &&
      (Boolean(chaseOrder) || collectsBall);
    const paceLimit = keeperComesOut
      ? getKeeperRunMps(player.raw.stats.speed)
      : inOpenPlay
        ? getOffBallPaceLimit({
            speed: player.raw.stats.speed,
            races: Boolean(chaseOrder) || runsOntoPass,
            runs: pace != null,
          })
        : null;
    movementPlayer.paceLimitMps =
      paceLimit == null
        ? null
        : // NP1: what is seen: he covers his metres over the whole frame.
          paceLimit * (input.frameSeconds / Math.max(0.05, input.actionDeltaSeconds));
    // MS2c: nobody outruns the fast run in open play; a race for the ball
    // (25.21) keeps its own sprint.
    movementPlayer.fastRunLimit = inOpenPlay && !chaseOrder && !runsOntoPass;
    // logic.md 25.59 RP4: the presser on his way in, and the one who meets a receiver.
    movementPlayer.closesDown =
      inOpenPlay &&
      !onAttack &&
      aiState === "PRESS_BALL" &&
      (chaseOrder ? input.intendedReceiverId != null : Boolean(defensiveAssignment?.urgent));
    const nextFastRun = pace != null && (involvement?.running ?? false);
    // logic.md 25.41 CB1: an order to take the ball somewhere (carry, take-on,
    // riding a tackle): he runs with it.
    movementPlayer.carrying =
      input.matchStep === "play" && hasBall && setPieceTarget?.aiState === "DRIBBLE";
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
        // logic.md 7.10 HH4: a shout makes the side run harder while it lasts (absent otherwise).
        (input.matchStep === "play" ? flow.movementTempo * (player.shoutTempo ?? 1) : 1) *
        (hasBall && input.activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE ? 1.5 : 1) *
        (isCheckingBackOnside ? 1.3 : 1) *
        (input.matchStep === "goal_celebration" && onAttack ? 2.8 : 1) *
        (chaseOrder || collectsBall || runsOntoPass
          ? RACE_CHASE_BALANCE.sprintMultiplier * (chaseOrder?.speedScale ?? 1)
          : getMovementDeltaScale({
              isIntendedReceiver,
              isKeeperAction: Boolean(keeperAction),
              isLooseBallChase,
              // logic.md 25.45: a man running for his part in a pair does not ease off.
              isPress: isBallPressure && !defensiveAssignment?.urgent,
              onAttack,
              // A defender chasing a runner does not slow down for the pass (X6).
              passInFlight:
                passInFlight &&
                movementUrgency !== "sprint" &&
                aiState !== "TRACK_RUNNER" &&
                !defensiveAssignment?.urgent,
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
        stepSpeed > 0.01 && !setPieceTarget.stop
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
      // logic.md 7.8 IT "thể lực": the coach's instructions cost or save stamina
      // in the phase they work in (× 1 without any, and at a dead ball).
      fatigueLoad:
        flow.fatigueLoad *
        getPlayerStyleStaminaScale(getActiveStyleOf(player)) *
        getPlayerInstructionStaminaScale(player, {
          liveBall: input.matchStep === "play" && !input.restartRun,
          outOfPossession: !onAttack,
          assignment: defensiveAssignment,
        }),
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
      // logic.md 7.8 IA: the coach's instructions too (no key without any).
      ...getCarriedInstructionFields(player),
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
      ...(nextFastRun ? { fastRun: true } : {}),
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

/** logic.md 25.59 RP2: he holds a spot for the next pass, so it may be nearer to an opponent. */
const REST_PRESS_STATES: ReadonlySet<PlayerAIState> = new Set<PlayerAIState>([
  "HOLD_POSITION",
  "SUPPORT_ATTACK",
  "PASS_SUPPORT",
  "MOVE_TO_SPACE",
  "HOLD_WIDTH",
  "HOLD_LINE",
  "HOLD_DEPTH",
  "RECOVER_SHAPE",
  "DROP_SHORT",
  "DELAY_RUN",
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
  /** …defenders this close are in it. */
  defendNearMeters: 12,
  /**
   * MS2b: a supporter runs fast only when his spot is more than this many
   * frames of jogging away (≈ 1.8 s): he must hurry to be there in time.
   */
  supportReachShare: 5,
  /** MS1: a second presser (not the designated one) has a reason to run only this close to the ball. */
  pressBurstMeters: 15,
  /** MS1: a planned box run is a reason to run only with the ball this close. */
  boxRunBallMeters: 35,
  /**
   * MS2: with a reason to run he starts his fast run when his spot is further
   * than this many frames of jogging: base − vigour × span (eager and fresh
   * players set off for less).
   */
  needReachShare: 1.6,
  needReachVigour: 0.6,
  /** MS2: he keeps it up until his spot is this close (frames of jogging). */
  arriveReachShare: 0.8,
  /** MS2: chance per frame to set off = base + work × willingness + stamina term, within [min, max]. */
  reactBase: 0.3,
  reactWorkRate: 0.25,
  reactStamina: 0.15,
  staminaPivot: 55,
  staminaSpan: 45,
  minReact: 0.2,
  maxReact: 0.95,
  /**
   * MS2: a player who is not directly on the ball (a planned run, a second
   * presser, a beaten defender getting back) needs a spot this much further
   * away and sets off with this share of the chance.
   */
  secondaryNeedScale: 1.5,
  secondaryReactShare: 0.3,
  /** Vigour from stamina: 0 at this stamina, 1 at 100. */
  vigourStaminaFloor: 40,
  /**
   * logic.md 30 BL16 (keeping up with the play): an attacker the ball has gone
   * past by this many units, with the ball this deep (units from his own goal
   * line), whose spot is this much further up than he is, has a reason to run.
   * Measured on 30 matches: forwards on a held run jogged at 3.2 m/s beside a
   * carrier at 4.9 m/s, and 84 % of final-third decisions had nobody in the box.
   */
  keepUpBallAheadUnits: 2,
  keepUpBallDepth: 50,
  keepUpSpotAheadUnits: 5,
  /** BL16: he keeps the run up while his spot is still this far ahead of him. */
  keepUpHoldSpotUnits: 2.5,
  /** BL16: reading that the play has gone: added to the chance to set off, × Q(attack awareness). */
  keepUpAwareness: 0.25,
  /**
   * logic.md 25.34 WS4: the connector of a forward on the flank (ball this far
   * from the middle) sets off at once: chance per frame = base + willingness
   * + reading (attack awareness). Measured: he was 20 m away when the winger
   * received, only half of them running, and the winger has it for 2–3 frames.
   */
  wideSupportBallOffset: 20,
  wideSupportReact: 0.75,
  wideSupportWorkRate: 0.1,
  wideSupportAwareness: 0.15,
  /** BL16: share of the chance to set off (1 = like a player directly on the ball). */
  keepUpReactShare: 1,
  /** logic.md 25.58 AF3: chance per frame that the man a pass is meant for runs to meet it. */
  receiverReact: 0.85,
  receiverReactWorkRate: 0.1,
});

/**
 * logic.md 30 BL16: is he behind the play with his spot further up? Returns
 * his reading of it (0–1 from attack awareness) or null. Centre-backs and the
 * keeper stay out of it (rest defence, 25.24).
 */
export function getKeepUpWithPlay(input: {
  role: string;
  direction: -1 | 1;
  position: TrajectoryPoint;
  target: TrajectoryPoint;
  ball: TrajectoryPoint;
  running: boolean;
  attackAwareness?: number | null;
}): { read: number } | null {
  const balance = INVOLVED_PACE_BALANCE;
  const role = normalizeRole(input.role);
  if (role === "GK" || role === "CB") return null;
  const ballDepth = input.direction < 0 ? 96 - input.ball.y : input.ball.y - 4;
  if (ballDepth < balance.keepUpBallDepth) return null;
  const spotAhead = (input.target.y - input.position.y) * input.direction;
  const ballAhead = (input.ball.y - input.position.y) * input.direction;
  const behindThePlay = input.running
    ? spotAhead >= balance.keepUpHoldSpotUnits
    : ballAhead >= balance.keepUpBallAheadUnits && spotAhead >= balance.keepUpSpotAheadUnits;
  if (!behindThePlay) return null;
  return { read: clamp((Number(input.attackAwareness ?? 70) - 55) / 40, 0, 1) };
}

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
 * logic.md 25.36 MS1–MS2b: a player with a reason to run (receiver,
 * purposeful run, presser, beaten defender) whose spot is out of jogging reach
 * sets off on a fast run (80 % of a sprint) and keeps it up until he is there;
 * there are no sprint bursts. A supporter near the ball runs fast only when
 * his spot is far out of jogging reach. Everybody else returns null and keeps
 * his usual gait (MS4).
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
  /** MS2: he was on a fast run in the last frame. */
  running?: boolean;
  /** Metres to his target, and what he covers jogging this frame. */
  targetMeters?: number;
  jogReachMeters?: number;
  /** MS1: the run-timing state of his run, when he has one. */
  runTimingState?: string | null;
  /** logic.md 7.8 MM5: he keeps up with the man he marks by order ("primary" = in the play). */
  markChase?: "primary" | "secondary" | null;
  /** logic.md 30 BL16: behind the play with his spot further up (`getKeepUpWithPlay`). */
  keepUp?: { read: number } | null;
  /** logic.md 25.34 WS4: he is the connector of a forward on the flank and still far from his spot. */
  wideSupport?: { read: number } | null;
  /** logic.md 25.44 MP3: decoy or runner of a movement play. */
  playRun?: { read: number } | null;
}): { pace: InvolvedPace | null; running: boolean } {
  const balance = INVOLVED_PACE_BALANCE;
  const keepsUp = input.onAttack && input.keepUp != null;
  // MP3: a player in a movement play sets off at once, like the connector of WS4.
  const wideSupport = input.onAttack ? (input.wideSupport ?? input.playRun ?? null) : null;
  // MS1: a run counts once it is released; a run being prepared or held does not.
  const releasedRun =
    INVOLVED_ATTACK_STATES.has(input.aiState) &&
    (input.runTimingState == null || RELEASED_RUN_TIMING.has(input.runTimingState));
  const plannedRun =
    input.runType != null &&
    INVOLVED_ATTACK_RUNS.has(input.runType) &&
    (input.runType !== "BOX_RUN" || input.ballMeters <= balance.boxRunBallMeters);
  const hasReason = input.onAttack
    ? input.isIntendedReceiver || releasedRun || plannedRun || keepsUp || wideSupport != null
    : input.isPress ||
      input.markChase != null ||
      INVOLVED_DEFEND_STATES.has(input.aiState) ||
      (input.aiState === "PRESS_BALL" && input.ballMeters <= balance.pressBurstMeters) ||
      // A defender getting back has a reason once he is beaten (ball past him).
      (Boolean(input.ballPastHim) &&
        (input.sprintingBack || INVOLVED_RECOVERY_STATES.has(input.aiState)));
  // MS2b: near the ball, or tracking a runner, he may run fast to keep up.
  const supports =
    input.aiState === "TRACK_RUNNER" ||
    input.ballMeters <= (input.onAttack ? balance.attackSupportMeters : balance.defendNearMeters);
  const willingness = clamp((input.workRate - 0.45) / (1.8 - 0.45), 0, 1);
  const vigour =
    0.5 * willingness +
    0.5 * clamp((input.stamina - balance.vigourStaminaFloor) / (100 - balance.vigourStaminaFloor), 0, 1);
  // MS2: directly on the ball (receiver, released run, the presser, a tackle
  // or an interception) or a secondary reason (planned run, second presser,
  // getting back).
  const onTheBall = input.onAttack
    ? input.isIntendedReceiver || releasedRun
    : input.isPress ||
      input.markChase === "primary" ||
      INVOLVED_DEFEND_STATES.has(input.aiState);
  // How far his spot is, in frames of jogging (unknown = far).
  const reach =
    input.targetMeters != null && input.jogReachMeters != null
      ? input.targetMeters / Math.max(0.01, input.jogReachMeters)
      : null;

  if (hasReason) {
    // MS2: on his run he keeps it up until he is nearly there.
    if (input.running) {
      return reach != null && reach <= balance.arriveReachShare
        ? { pace: null, running: false }
        : { pace: "fast", running: true };
    }
    // A spot within jogging reach needs no fast run: his usual gait gets him there.
    // BL16: keeping up with the play is as urgent as being on the ball, and
    // an aware forward reads sooner that the play has gone.
    const keepUpOnly = keepsUp && !onTheBall;
    const needShare =
      (balance.needReachShare - balance.needReachVigour * vigour) *
      (onTheBall || keepUpOnly ? 1 : balance.secondaryNeedScale);
    if (reach != null && reach <= needShare) return { pace: null, running: false };
    // He sets off with a chance from willingness and stamina; otherwise he
    // keeps his gait and thinks again in the next frame.
    const wideReactChance = wideSupport
      ? clamp(
          balance.wideSupportReact +
            balance.wideSupportWorkRate * willingness +
            balance.wideSupportAwareness * wideSupport.read,
          balance.minReact,
          balance.maxReact,
        )
      : 0;
    const usualReactChance =
      clamp(
        balance.reactBase +
          balance.reactWorkRate * willingness +
          (balance.reactStamina * (input.stamina - balance.staminaPivot)) / balance.staminaSpan +
          (keepUpOnly ? balance.keepUpAwareness * (input.keepUp?.read ?? 0) : 0),
        balance.minReact,
        balance.maxReact,
      ) *
      (onTheBall
        ? 1
        : keepUpOnly
          ? balance.keepUpReactShare
          : balance.secondaryReactShare);
    // logic.md 25.58 AF3: the ball is played to him: nearly everybody goes to meet it.
    const receiverReactChance =
      input.onAttack && input.isIntendedReceiver
        ? balance.receiverReact + balance.receiverReactWorkRate * willingness
        : 0;
    return input.random() < Math.max(wideReactChance, usualReactChance, receiverReactChance)
      ? { pace: "fast", running: true }
      : { pace: null, running: false };
  }
  // MS2b: a supporter only runs fast when his spot is far out of jogging reach.
  if (supports && reach != null && reach > balance.supportReachShare) {
    return { pace: "fast", running: false };
  }
  return { pace: null, running: false };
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

function getTunnelTargetForPlayer(player: InternalLineupPlayer, index: number): TrajectoryPoint {
  const row = Math.floor(index / 4);
  const lane = (index % 4) - 1.5;
  const teamOffset = player.side === "home" ? -2.8 : 2.8;

  return {
    x: clamp(94.5 - row * 0.7, 90, 97.5),
    y: clamp(50 + teamOffset + lane * 1.85, 41, 59),
  };
}
