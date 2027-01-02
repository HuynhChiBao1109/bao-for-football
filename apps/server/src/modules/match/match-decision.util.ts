/**
 * Utility-AI glue: attacking / defensive decisions, possession tempo, run and combination targets.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { getPlayerAggression, getPlayerEngagementShare } from "./match-engagement.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
} from "src/modules/player/player-stats.util";
import { getKickedClearanceSpeed } from "./match-ball-flight.util";
import { getPlayerStylePressScale } from "./match-player-style.util";
import {
  getDefenderInstructionFields,
  getInstructionAggression,
} from "./match-player-instruction.util";
import { EMatchEvent } from "./enums";
import type { MatchHistoryFrame } from "./match-history.util";
import { TrajectoryPoint } from "./match-skills.util";
import { PlayerAIState } from "./match-movement.util";
import { evaluateClearance, type ClearanceDecision } from "./match-build-up.util";
import { resolveClearanceTarget } from "./match-rebound.util";
import {
  type AttackingActionMemory,
  type AttackingAiPlayer,
  type AttackingDecision,
  type AttackingIntent,
  type AttackingPassStyle,
  type AttackingTactics,
  runAttackingUtilityAi,
} from "./match-attacking-ai.util";
import { getPlayRead, type MovementPlay } from "./match-movement-play.util";
import { getDefensiveFlankLean, type MatchTeamMemory } from "./match-team-memory.util";
import type { PositionRotation } from "./match-rotation.util";
import type { TeamIdea } from "./match-team-read.util";
import { assignDeliveryBoxRuns } from "./match-tactics-shape.util";
import {
  type DefensiveAiPlayer,
  type DefensiveAttacker,
  type DefensivePlan,
  type DefensiveState,
  type DefensiveTactics,
  getLineAwareness,
  runDefensiveUtilityAi,
} from "./match-defensive-ai.util";
import {
  applyMatchAttackingFlow,
  applyMatchDefensiveFlow,
  resolveMatchFlow,
} from "./match-flow.util";
import type {
  Side,
  PossessionTempoKind,
  PassStyle,
  MatchCombination,
  PlayerMoveIntent,
  SetPiecePlayerTarget,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  oppositeSide,
  getPlayerPosition,
  findNearestPlayer,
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
  getChargedSkill,
} from "./match-player.util";
import { getSimulationTeamDefensiveTacticsFromPlayers } from "./match-lineup.util";
import { settleBallNearOwner } from "./match-ball.util";
import { evaluateOffside, getOffsideLine } from "./match-offside.util";
import { getEagleEyeTarget, getPassStyleLabel } from "./match-pass.util";
import { toRunTimingPlayerState, getIntentForState } from "./match-projection.util";

/** 25.7: turns "get rid of it" into a kick (C1, C2, C3, C5, C6). */
export function resolveClearanceAction(input: {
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

export function resolveAttackingUtilityDecision(input: {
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
  headsAtGoal?: boolean;
  activeCombination?: MatchCombination | null;
  actionMemory?: AttackingActionMemory | null;
  previousPasserId?: number | null;
  previousConnectorId?: number | null;
  /** logic.md 26.10 PM6: the previous passer's run to a new angle. */
  previousPasserMove?: AttackingIntent | null;
  /** logic.md 25.44: the movement play of the previous frame. */
  activePlay?: MovementPlay | null;
  /** logic.md 25.47: the two players who have swapped jobs. */
  activeRotation?: PositionRotation | null;
  /** logic.md 25.46: the full back running with the winger. */
  wideRunnerId?: number | null;
  /** logic.md 25.48: the team's idea of the last frames. */
  activeIdea?: TeamIdea | null;
  teamMemory?: MatchTeamMemory | null;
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
        engagement: getPlayerEngagementShare(player),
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
        // logic.md 25.44 / 25.46: how readily he runs without the ball.
        offBallRunBias: getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.4, 2),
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
      headsAtGoal: input.headsAtGoal ?? false,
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
      activePlay: input.activePlay ?? null,
      activeRotation: input.activeRotation ?? null,
      wideRunnerId: input.wideRunnerId ?? null,
      activeIdea: input.activeIdea ?? null,
      teamMemory: input.teamMemory ?? null,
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

export function resolveDefensiveUtilityPlan(input: {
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
      // logic.md 7.8: the coach's instructions (no key without any).
      ...getDefenderInstructionFields(player),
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
        // logic.md 25.66 DE5: his own stat now (was tackle).
        aggression:
          getPlayerAggression(player) * 0.48 +
          workRate * 0.32 +
          getClampedPlayerAiTendency(player, "riskTaking", 0.5, 0, 1) * 20 +
          // logic.md 7.8 IT: `hard` + 8, `careful` − 8 (+ 0 without the instruction).
          getInstructionAggression(player.instructions),
        stamina,
        teamwork: vision * 0.34 + player.raw.stats.lowPass * 0.24 + stamina * 0.2 + workRate * 0.22,
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
        // DE3.
        engagement: getPlayerEngagementShare(player),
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
  const defenders = input.defending.map(toDefender);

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
      defenders,
      // logic.md 25.50 TA3.
      flankLean: getDefensiveFlankLean(
        input.positionState.teamMemory,
        defendingSide,
        getPlayRead(getLineAwareness(defenders) * 100),
      ),
      attackers: input.attacking.map(toAttacker),
      tactics,
      latestEvent: input.latestEvent == null ? null : String(input.latestEvent),
      // logic.md 25.44 MP4: the decoy run they saw last frame (a beat to react).
      decoyRun: getVisibleDecoyRun(input),
    },
    createDeterministicSkillRandom(input.tick + 211, input.defending[0]?.teamId ?? 1),
  );
}

/** logic.md 25.44: the movement play both of whose players are on the pitch, from the last frame. */
export function getMovementPlayOf(
  positionState: PositionState,
  attacking: InternalLineupPlayer[],
): MovementPlay | null {
  const play = positionState.attackingIntents?.find((intent) => intent.play)?.play;
  if (!play) return null;
  const isOnPitch = (playerId: number) =>
    attacking.some((player) => player.userPlayerId === playerId);
  return isOnPitch(play.decoyId) && isOnPitch(play.runnerId) ? play : null;
}

function getVisibleDecoyRun(input: {
  attacking: InternalLineupPlayer[];
  positionState: PositionState;
  possession: Side;
}) {
  if (input.positionState.possession !== input.possession) return null;
  const play = getMovementPlayOf(input.positionState, input.attacking);
  const decoy = play && input.attacking.find((player) => player.userPlayerId === play.decoyId);
  return play && decoy
    ? { play, decoyAwareness: resolveAttackAwareness(decoy.raw.stats) }
    : null;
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

export function toPossessionTempoDecision(input: {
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
        : intention.moveState
        ? intention.moveState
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

/**
 * plan.md 2.6: once a cross or cut-back is played, the attackers chosen by the
 * players-in-box tactic sprint to box spots; offside was judged at the pass.
 */
export function getDeliveryBoxRunTargets(input: {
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
        // logic.md 7.8 IT: `into_box` / `edge` (undefined without instructions).
        instructions: player.instructions,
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

export function mergeAttackingTargets(
  intentions: AttackingIntent[],
  priorityTargets?: Map<number, SetPiecePlayerTarget>,
  excludedPlayerIds: number[] = [],
): Map<number, SetPiecePlayerTarget> {
  const targets = getAttackingIntentTargets(intentions);
  priorityTargets?.forEach((target, playerId) => targets.set(playerId, target));
  excludedPlayerIds.forEach((playerId) => targets.delete(playerId));
  return targets;
}

export function getCarrierActionTargets(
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

export function serializeAttackingDecision(decision: AttackingDecision) {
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

export function getActiveMatchCombination(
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

export function getCombinationReceiverPriority(combination: MatchCombination): number[] {
  const priority =
    combination.kind === "triangle"
      ? [combination.thirdRunnerPlayerId, combination.initiatorPlayerId]
      : [combination.initiatorPlayerId, combination.thirdRunnerPlayerId];

  return priority.filter(
    (playerId): playerId is number => playerId != null && playerId !== combination.wallPlayerId,
  );
}

export function getCombinationRunTargets(input: {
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

export function countConsecutivePossessionTicks(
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
