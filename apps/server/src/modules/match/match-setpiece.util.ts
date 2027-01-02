/**
 * Set-piece actions: penalties, free kicks, corner deliveries and out-of-play restarts.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { getPlayerSetPieceTaking } from "./match-engagement.util";
import { getJumpReach } from "./match-jump-reach.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import { ARC_CROSS_BALANCE, TrajectoryPoint } from "./match-skills.util";
import {
  buildReboundPath,
  type MatchOutcomeCode,
  resolveBlockedShot,
  resolveClearanceTarget,
  resolveKeeperParry,
  resolveWoodwork,
} from "./match-rebound.util";
import { chooseGoalKick, chooseThrowIn, shouldPlayShortCorner } from "./match-restart.util";
import {
  getFlickChance,
  getFlickReachChance,
  getFlickTarget,
  getRoutineDuelPoints,
  getRoutineRoll,
  ROUTINE_BALANCE,
  type CornerRoutine,
  type SetPieceRoutine,
} from "./match-setpiece-routine.util";
import { resolveAttackAwareness } from "src/modules/player/player-stats.util";
import {
  getCornerDefenceFirstChance,
  getCornerHeaderGoalChance,
  getCornerSpillChance,
} from "./match-corner-duel.util";
import {
  findHeaderMate,
  getHeaderPassChance,
  getJumpGap,
  isCornerDeliverySnapshot,
} from "./match-aerial-meet.util";
import type {
  Side,
  PassStyle,
  PassTargetIntent,
  ShotType,
  KeeperReactionAction,
  BallTouch,
  LooseBallState,
  MatchShotView,
  MatchRestart,
  CornerDeliveryResult,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import {
  FRAME_DURATION_MS,
  CORNER_FINISH_FRAME_DURATION_MS,
  QUICK_FREE_KICK_MIN_GOAL_DISTANCE_METERS,
  QUICK_FREE_KICK_MAX_TAKER_DISTANCE_METERS,
  FRAMES_PER_ACTION,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  oppositeSide,
  getPlayerPosition,
  findNearestPlayer,
  distance,
  pitchDistanceMeters,
  distanceToAttackingGoal,
  normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";
import { getLoftedFlightSeconds, metersBetween } from "./match-ball-flight.util";
import {
  getTouchPath,
  planAwayAtDrop,
  planAwayOnDelivery,
  planKnockDown,
} from "./match-clearance-flight.util";
import { isOutOfPlayBall, advanceLooseBall, pathBetween } from "./match-ball.util";
import {
  resolveKeeperAerialClaim,
  getKeeperHandling,
  getParryLabel,
  calculateKeeperCatchChance,
  buildKeeperReactionAction,
} from "./match-keeper.util";
import {
  FREE_KICK_BALANCE,
  selectFreeKickWall,
  getCornerAerialRating,
  getCornerDefensiveAerialRating,
  toRestartPlayers,
  assignCornerRoles,
  defenderReadsRoutine,
  isMarkerBlocked,
  getSetPieceRunnerCount,
} from "./match-setpiece-setup.util";
import {
  chooseShotTarget,
  chooseShotTargetPlan,
  buildShotBallPath,
  carryMissBehindGoalLine,
  evaluateShotAngle,
  isOverTheBar,
} from "./match-shot.util";
import { evaluateTacticalAdvantage, getDebugPassTarget } from "./match-pass.util";
import { getKnockDownSpot } from "./match-pass-flight.util";
import { penaltySpotOf } from "./match-pitch.util";

export function getPenaltySpot(possession: Side): TrajectoryPoint {
  return penaltySpotOf(possession);
}

export function choosePenaltyTaker(lineup: InternalLineupPlayer[]) {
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

/** logic.md 25.67 FK3: how well he strikes a direct free kick (0–100). */
export function getFreeKickShotQuality(taker: InternalLineupPlayer) {
  return getPlayerSetPieceTaking(taker) * 0.65 + taker.raw.stats.finish * 0.35;
}

export function chooseFreeKickTaker(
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
          ? // logic.md 25.67 FK2: the set-piece man first.
            getPlayerSetPieceTaking(player) * 0.6 +
            player.raw.stats.finish * 0.22 +
            player.raw.stats.vision * 0.1 +
            player.raw.stats.balance * 0.08
          : getPlayerSetPieceTaking(player) * 0.6 +
            player.raw.stats.loftedPass * 0.2 +
            player.raw.stats.lowPass * 0.1 +
            player.raw.stats.vision * 0.1;
        // Technique dominates: the specialist walks over even from 25 m away.
        const proximity = clamp(18 - pitchDistanceMeters(playerPosition, spot), -10, 18);

        return { player, score: technique + proximity * 0.2 };
      })
      .sort((left, right) => right.score - left.score)[0]?.player ?? lineup[0]
  );
}

/** logic.md 25.67 FK5: the best deliverer, not a man who is needed in the box. */
export function chooseCornerTaker(lineup: InternalLineupPlayer[]): InternalLineupPlayer | null {
  const balance = CORNER_TAKER_BALANCE;
  return (
    lineup
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const role = normalizeRole(player.role);
        return {
          player,
          score:
            getPlayerSetPieceTaking(player) * 0.65 +
            player.raw.stats.loftedPass * 0.35 -
            (role === "CB" ? balance.centreBack : role === "ST" ? balance.striker : 0),
        };
      })
      .sort(
        (left, right) =>
          right.score - left.score || left.player.userPlayerId - right.player.userPlayerId,
      )[0]?.player ?? null
  );
}

export const CORNER_TAKER_BALANCE = Object.freeze({
  /** FK5: points a man who should be heading the ball loses. */
  centreBack: 25,
  striker: 10,
  /** FK6: duel points of the header per point of set piece taking from the middle. */
  duelPerPoint: 0.12,
  middle: 65,
});

export function findNearestOutfieldPlayer(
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

export function shouldTakeQuickFreeKick(input: {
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

export function resolvePenaltyKickAction(input: {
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
  /** logic.md 25.40 GK5: how the kick is drawn. */
  shot: MatchShotView;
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
        shot: { height: "mid" },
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
      shot: { height: "mid" },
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
      shot: { height: "mid" },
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
    // GK5: a wrong guess is beaten on the other side at mid height; the dive
    // is the engine's and the goal says so (GK7). A right guess has to be
    // beaten where it shows (GK4): wide of his dive in the corner, over his
    // hands nearer the middle. A penalty keeps his own guess: no `wrongWay`.
    shot: {
      height: "mid",
      ...(Math.sign(targetX - 50) === guessedSide
        ? { keeperId: keeper.userPlayerId }
        : { wrongGuess: true }),
    },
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

export function resolveFreeKickAction(input: {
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
  /** logic.md 25.49 BC3: what the side agreed on in case it is crossed. */
  routine?: CornerRoutine | null;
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
  /** logic.md 25.40 GK5: how a direct free kick is drawn. */
  shot?: MatchShotView;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  loose?: LooseBallState;
  /** logic.md 25.51 CB1, CB6: a delivery headed away has its own time and touch. */
  ballTouch?: BallTouch;
  durationMs?: number;
  /** logic.md 25.13 F16: the pass's intent (to feet, through, lead). */
  passTargetIntent?: PassTargetIntent;
  /** F17: "short" (ground) or "long" (lofted), for its pace and drawing. */
  passStyle?: "short" | "long";
  /** BC3: crossed into the box as agreed: the others make their runs. */
  crossTarget?: TrajectoryPoint;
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
        // logic.md 25.67 FK3.
        (getFreeKickShotQuality(input.taker) - balance.shotQualityMiddle) / 600 +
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
      // GK5: a curled free kick is a high ball, a driven one comes at mid height.
      // The engine plays no dive on a free-kick goal; the frame shows one (GK4)
      // without touching his effort, so nothing after it changes (GK1).
      shot: {
        height: shouldCurveFreeKick ? "high" : "mid",
        ...(isGoal
          ? {
              keeperId: keeper.userPlayerId,
              diveTarget: buildKeeperReactionAction({
                keeper,
                keeperPosition,
                shotTarget: goalTarget,
                possession: input.possession,
                outcome: "dive",
              }).target,
              // GK7: a driven free kick that goes in is a shot like any other.
              wrongWay: { shooterId: input.taker.userPlayerId, seedTick: input.nextTick },
            }
          : {}),
      },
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
    const routine =
      input.routine &&
      input.attacking.some((player) => player.userPlayerId === input.routine?.mainId)
        ? input.routine
        : null;
    const deliveryTarget = routine?.target ?? {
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
            distance(getPlayerPosition(input.previousPositionState, player), deliveryTarget) * 0.6 +
            // BC3: it is his ball.
            (player.userPlayerId === routine?.mainId ? 14 : 0),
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
      // logic.md 25.67 FK4.
      (getPlayerSetPieceTaking(input.taker) * 0.55 +
        input.taker.raw.stats.loftedPass * 0.25 +
        input.taker.raw.stats.vision * 0.2) /
      100;
    const winChance = clamp(
      FREE_KICK_BALANCE.deliveryWinBase +
        (getCornerAerialRating(header) - getCornerDefensiveAerialRating(clearer)) / 160 +
        (deliveryQuality - 0.75) * 0.4 -
        Math.max(0, distanceToGoal - FREE_KICK_BALANCE.crossAccurateMeters) *
          FREE_KICK_BALANCE.crossAccuracyDropPerMeter +
        // BC5: the man who goes for it read the routine, or did not.
        (routine
          ? defenderReadsRoutine(routine, clearer, input.taker.raw.stats.vision)
            ? ROUTINE_BALANCE.freeKickRead
            : ROUTINE_BALANCE.freeKickFooled
          : 0),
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
    const away = clearance
      ? planAwayOnDelivery({
          by: clearer,
          contact: deliveryTarget,
          incomingSeconds: getLoftedFlightSeconds(
            metersBetween(input.ball, deliveryTarget),
            "cross",
          ),
          target: landing,
          positions: input.previousPositionState,
        })
      : null;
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
            ...(away ? { contactShare: away.ballTouch.atMs / away.durationMs } : {}),
          })
        : pathBetween(input.ball, landing),
      nextOwner: won ? header : clearer,
      nextPossession: won ? input.possession : input.possession === "home" ? "away" : "home",
      secondaryPlayerId: won ? header.userPlayerId : clearer.userPlayerId,
      ...(routine ? { crossTarget: deliveryTarget } : {}),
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
            loose: {
              source: "clearance" as const,
              side: oppositeSide(input.possession),
              ...(away ? { rollSpeed: away.rollSpeed } : {}),
            },
            ...(away ? { ballTouch: away.ballTouch, durationMs: away.durationMs } : {}),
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
  const shotQuality = getFreeKickShotQuality(input.taker);
  const delivery = (getPlayerSetPieceTaking(input.taker) + stats.loftedPass) / 2;
  const isWide = Math.abs(input.ball.x - 50) * 0.68 > balance.wideOffsetMeters;
  const goalChance =
    balance.goalAt18m -
    Math.max(0, input.distanceToGoal - 18) * balance.goalDropPerMeter +
    (shotQuality - balance.shotQualityMiddle) / 600 -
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
        (shotQuality >= balance.shotQualityGood
          ? 1.6
          : shotQuality < balance.shotQualityPoor
            ? 0.4
            : 1) *
        (shotSkill ? 1.3 : 1)
      : 0;
  let cross =
    band.cross *
    (isWide ? 1.4 : 1) *
    (delivery >= 80 ? 1.2 : delivery < 60 ? 0.7 : 1) *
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

export function isRestartSetupEvent(event: EMatchEvent | null) {
  return (
    isOutOfPlayRestartEvent(event) ||
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.PENALTY
  );
}

export function isOutOfPlayRestartEvent(event: EMatchEvent | null) {
  return (
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.GOAL_KICK
  );
}

function getOutOfPlayProbeBall(snapshot: MatchSnapshot): TrajectoryPoint {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  if (isOutOfPlayBall(current) || snapshot.ball.ownerPlayerId != null) return current;
  // logic.md 25.51 CB5: a cleared ball is seen rolling over the line first.
  if (snapshot.ball.loose?.source === "clearance") return current;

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

export function resolveOutOfPlayEvent(input: {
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
        chooseCornerTaker(allLineups[restartSide]) ??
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

export function resolveOutOfPlayRestart(input: {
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
  /** logic.md 25.49: the routine being played. */
  routine?: SetPieceRoutine | null;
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
  const agreed = input.latestTick.setPieceRoutine ?? null;
  const cornerRoutine =
    agreed?.restart === "corner" && lineup.some((player) => player.userPlayerId === agreed.mainId)
      ? agreed
      : null;

  if (deadBallEvent === EMatchEvent.CORNER_KICK) {
    const shortOption = assignCornerRoles({
      attacking: lineup,
      defending: opponentLineup,
      possession,
      ball: spot,
      takerId: taker.userPlayerId,
      positionState: input.previousPositionState,
      routine: cornerRoutine,
    }).attackers.find((item) => item.short)?.player;
    const shortPosition = shortOption
      ? getPlayerPosition(input.previousPositionState, shortOption)
      : null;
    if (
      shortOption &&
      shortPosition &&
      distance(shortPosition, spot) <= 24 &&
      // BC1: only when they agreed on it (a match saved before routines rolls as it did).
      (!cornerRoutine || cornerRoutine.kind === "short") &&
      shouldPlayShortCorner({
        option: shortPosition,
        defenders,
        random,
        ...(cornerRoutine ? { chance: ROUTINE_BALANCE.shortPlayed } : {}),
      })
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
    if (cornerRoutine?.kind === "edge") {
      const shooter = findPlayer(cornerRoutine.mainId);
      return {
        event: EMatchEvent.PASS,
        deadBallEvent,
        label: `${taker.shortName} da goc tra ve tuyen hai cho ${shooter.shortName}`,
        possession,
        taker,
        receiver: shooter,
        target: cornerRoutine.target,
        passStyle: "long",
        variant: "edge",
        isCornerCross: false,
        routine: cornerRoutine,
      };
    }
    if (cornerRoutine) {
      const header = findPlayer(cornerRoutine.mainId);
      return {
        event: EMatchEvent.PASS,
        deadBallEvent,
        label: `${taker.shortName} treo bong phat goc cho ${header.shortName}`,
        possession,
        taker,
        receiver: header,
        target: cornerRoutine.target,
        passStyle: "cross",
        variant: cornerRoutine.kind,
        isCornerCross: true,
        routine: cornerRoutine,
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

  const throwRoutine = agreed?.restart === "throw_in" ? agreed : null;
  // BC4: the thrower sees the run, or not, from his own reading of the game.
  const seesRun =
    throwRoutine != null &&
    getRoutineRoll(throwRoutine.seed, taker.userPlayerId, 3) <
      0.4 + 0.55 * clamp((taker.raw.stats.vision - 45) / 50, 0, 1);
  const throwIn = chooseThrowIn({
    spot,
    direction,
    attackers,
    defenders,
    takerId: taker.userPlayerId,
    random,
    checksLane: throwRoutine != null,
    run:
      throwRoutine && seesRun
        ? {
            playerId: throwRoutine.runnerId,
            space: throwRoutine.space,
            bonus: throwRoutine.markerFollows ? ROUTINE_BALANCE.throwBonus : 0,
          }
        : null,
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
    routine: throwRoutine,
  };
}

export function resolveCornerDeliveryResult(input: {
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
          // logic.md 25.57: those who went up for it are judged by where they came from.
          distanceToDelivery:
            getJumpGap(input.latestTick, player.userPlayerId) ?? distance(position, deliveryPoint),
        };
      })
      .sort((left, right) => left.distanceToDelivery - right.distanceToDelivery)[0] ?? null;
  const attackerGap =
    getJumpGap(input.latestTick, attacker.userPlayerId) ??
    distance(getPlayerPosition(input.previousPositionState, attacker), deliveryPoint);
  const isInTheAir = (player: InternalLineupPlayer) =>
    getJumpGap(input.latestTick, player.userPlayerId) != null;
  // logic.md 25.67 FK6: a better ball is easier to meet.
  const cornerTaker = [...input.homeLineup, ...input.awayLineup].find(
    (player) => player.userPlayerId === input.latestTick.highlight?.actorPlayerId,
  );
  const attackerScore =
    getCornerAerialRating(attacker) -
    attackerGap * 5.5 +
    (cornerTaker
      ? (getPlayerSetPieceTaking(cornerTaker) - CORNER_TAKER_BALANCE.middle) *
        CORNER_TAKER_BALANCE.duelPerPoint
      : 0) +
    (intendedReceiver?.userPlayerId === attacker.userPlayerId ? 12 : 0) +
    // logic.md 8.2 AC6: an Arc Cross corner is whipped onto the runner.
    (input.latestTick.highlight?.skill === EPlayerSkill.ARC_CROSS
      ? ARC_CROSS_BALANCE.cornerDuelBonus
      : 0);
  const baseDefenderScore = nearestDefender
    ? getCornerDefensiveAerialRating(nearestDefender.player) -
      nearestDefender.distanceToDelivery * 5.3 +
      5
    : 0;
  const defenderScore =
    baseDefenderScore +
    getDuelRoutinePoints({
      ...input,
      defending,
      attacking,
      nearestDefender: nearestDefender?.player ?? null,
    });
  const duelRoll =
    ((input.nextTick * 29 +
      attacker.userPlayerId * 17 +
      (nearestDefender?.player.userPlayerId ?? 3)) %
      100) /
    100;

  const ownGoalY = possession === "home" ? 4 : 96;
  const intentRandom = createDeterministicSkillRandom(
    input.nextTick * 59 + 11,
    attacker.userPlayerId,
  );
  const keeperClaim = resolveKeeperAerialClaim({
    keeper,
    keeperPosition: getPlayerPosition(input.previousPositionState, keeper),
    landing: deliveryPoint,
    ownGoalY,
    crowd: 3,
    random: createDeterministicSkillRandom(input.nextTick * 53 + 5, keeper.userPlayerId),
  });
  if (keeperClaim) {
    const punch = keeperClaim.caught
      ? null
      : planAwayAtDrop({
          by: keeper,
          ball: deliveryPoint,
          target: keeperClaim.target,
          positions: input.previousPositionState,
          isPunch: true,
        });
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
      ballPath: punch
        ? getTouchPath(deliveryPoint, punch, keeperClaim.target)
        : pathBetween(deliveryPoint, keeperClaim.target),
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
      loose: {
        source: "clearance",
        side: keeper.side,
        ...(punch ? { rollSpeed: punch.rollSpeed } : {}),
      },
      ...(punch ? { ballTouch: punch.ballTouch } : {}),
      durationMsOverride: punch?.durationMs ?? CORNER_FINISH_FRAME_DURATION_MS,
      payload: { cornerOutcome: keeperClaim.caught ? "keeper_claim" : "keeper_punch" },
    };
  }

  // logic.md 25.57 TC7: both get a head to it and neither wins it: it drops in the box.
  if (
    nearestDefender &&
    isInTheAir(attacker) &&
    isInTheAir(nearestDefender.player) &&
    intentRandom() < getCornerSpillChance({ attackerScore, defenderScore })
  ) {
    const by = intentRandom() < 0.5 ? attacker : nearestDefender.player;
    const other = by === attacker ? nearestDefender.player : attacker;
    const target = getKnockDownSpot(deliveryPoint, intentRandom);
    const drop = planKnockDown({
      by,
      ball: deliveryPoint,
      target,
      positions: input.previousPositionState,
      isUnderIt: true,
    });
    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: "AD7",
      label: `${attacker.shortName} va ${nearestDefender.player.shortName} tranh chap tren khong, bong roi ra`,
      actor: by,
      secondaryPlayerId: other.userPlayerId,
      possession: by.side,
      target,
      ballPath: getTouchPath(deliveryPoint, drop, target),
      nextOwner: by,
      isGoal: false,
      keeperAction: null,
      forceLooseBall: true,
      loose: { source: "touch", side: by.side },
      ballTouch: drop.ballTouch,
      durationMsOverride: drop.durationMs,
      payload: { cornerOutcome: "knock_down" },
    };
  }

  // logic.md 30 BL7: who heads it first is a chance from the two duel scores.
  if (
    nearestDefender &&
    duelRoll < getCornerDefenceFirstChance({ attackerScore, defenderScore })
  ) {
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
    const away = planAwayAtDrop({
      by: nearestDefender.player,
      ball: deliveryPoint,
      target: clearTarget,
      positions: input.previousPositionState,
      isUnderIt: isInTheAir(nearestDefender.player),
    });

    return {
      event: EMatchEvent.INTERCEPTION,
      outcome: clearance.result === "C13" ? "A4" : "A3",
      forceLooseBall: true,
      loose: {
        source: "clearance",
        side: nearestDefender.player.side,
        rollSpeed: away.rollSpeed,
      },
      ballTouch: away.ballTouch,
      label: `${nearestDefender.player.shortName} danh dau pha bong tu phat goc`,
      actor: nearestDefender.player,
      secondaryPlayerId: attacker.userPlayerId,
      possession: nearestDefender.player.side,
      target: clearTarget,
      ballPath: getTouchPath(deliveryPoint, away, clearTarget),
      nextOwner: nearestDefender.player,
      isGoal: false,
      keeperAction: null,
      durationMsOverride: away.durationMs,
      payload: {
        cornerOutcome: "clearance",
        aerialWinnerPlayerId: nearestDefender.player.userPlayerId,
        aerialLoserPlayerId: attacker.userPlayerId,
      },
    };
  }

  // logic.md 25.49 BC2: the near-post man may head it on for the man behind him.
  const flick = resolveCornerFlick({ ...input, attacking, defending, attacker, keeper, deliveryPoint });
  if (flick) return flick;
  // logic.md 25.57 TC7: from far out or a narrow angle he may find a free man instead.
  const headedOn = resolveCornerHeaderPass({
    ...input,
    attacking,
    defending,
    attacker,
    deliveryPoint,
    random: intentRandom,
  });
  if (headedOn) return headedOn;

  const random = createDeterministicSkillRandom(input.nextTick, attacker.userPlayerId);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressureDistance = nearestDefender?.distanceToDelivery ?? 9;
  const pressure = {
    distance: pressureDistance,
    score: clamp((8 - pressureDistance) / 7, 0, 1),
  };
  const distanceToGoal = distanceToAttackingGoal(possession, deliveryPoint);
  const angleScore = evaluateShotAngle(deliveryPoint, possession);
  // logic.md 25.56 ST5: a corner is finished with the head.
  const shotType: ShotType = "HEADER_SHOT";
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
    getJumpReach(attacker.raw.stats) * 0.14 +
    attacker.raw.stats.balance * 0.28 +
    attacker.raw.stats.speed * 0.12 +
    attacker.raw.stats.acceleration * 0.08 +
    getCornerAerialRating(attacker) * 0.1;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const aerialEdge = clamp((attackerScore - defenderScore) / 90, -0.08, 0.16);
  // logic.md 30 BL7: a header on target is worth a share of the same shot.
  const goalChance = targetSelection.metadata.isOnTarget
    ? getCornerHeaderGoalChance({
        onTargetShotChance: targetSelection.metadata.expectedGoalValue,
        aerialEdge,
        qualityEdge: clamp((attackerQuality - keeperQuality + 12) / 180, -0.04, 0.14),
        pressure: pressure.score,
      })
    : 0;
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
      shot: {
        height: targetSelection.height,
        keeperId: keeper.userPlayerId,
        wrongWay: { shooterId: attacker.userPlayerId, seedTick: input.nextTick },
      },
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
          shotType,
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
    shot: {
      height:
        missEnd != null && isOverTheBar(targetSelection.metadata.finalTargetAfterError)
          ? "over"
          : targetSelection.height,
    },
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

/** logic.md 25.49 BC5: did the defender who goes up for the corner see it coming? */
function getDuelRoutinePoints(input: {
  latestTick: MatchSnapshot;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  nearestDefender: InternalLineupPlayer | null;
}) {
  const routine = input.latestTick.setPieceRoutine;
  const defender = input.nearestDefender;
  if (routine?.restart !== "corner" || !defender) return 0;
  const taker = input.attacking.find(
    (player) => player.userPlayerId === input.latestTick.highlight.actorPlayerId,
  );
  const isRead = defenderReadsRoutine(routine, defender, taker?.raw.stats.vision ?? 60);
  return getRoutineDuelPoints({
    isRead,
    isBlocked:
      routine.kind === "block" && isMarkerBlocked(routine, defender, input.attacking, isRead),
  });
}

/**
 * logic.md 25.49 BC2: the flick from the near post. Null when he goes for goal
 * himself. The second man gets there or the ball drops loose at the far post.
 */
function resolveCornerFlick(input: {
  latestTick: MatchSnapshot;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  attacker: InternalLineupPlayer;
  keeper: InternalLineupPlayer;
  deliveryPoint: TrajectoryPoint;
  previousPositionState: PositionState;
  nextTick: number;
}): CornerDeliveryResult | null {
  const routine = input.latestTick.setPieceRoutine;
  if (routine?.restart !== "corner" || routine.kind !== "near_post") return null;
  const second = input.attacking.find((player) => player.userPlayerId === routine.secondId);
  if (!second || input.attacker.userPlayerId !== routine.mainId) return null;
  const headsItOn =
    getRoutineRoll(routine.seed, input.attacker.userPlayerId, 4) <
    getFlickChance(resolveAttackAwareness(input.attacker.raw.stats));
  if (!headsItOn) return null;
  const target = getFlickTarget(routine, input.deliveryPoint);
  const defender = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => ({
      player,
      gap: distance(getPlayerPosition(input.previousPositionState, player), target),
    }))
    .sort((left, right) => left.gap - right.gap)[0];
  const secondGap = distance(getPlayerPosition(input.previousPositionState, second), target);
  const getsThere =
    getRoutineRoll(routine.seed, second.userPlayerId, 5) <
    getFlickReachChance({
      secondAerial: getCornerAerialRating(second) - secondGap * 1.5,
      defenderAerial: defender
        ? getCornerDefensiveAerialRating(defender.player) - defender.gap * 1.5
        : 0,
    });
  return {
    event: EMatchEvent.PASS,
    label: `${input.attacker.shortName} danh dau noi bong ve cot xa cho ${second.shortName}`,
    actor: input.attacker,
    secondaryPlayerId: second.userPlayerId,
    possession: input.attacker.side,
    target,
    ballPath: pathBetween(input.deliveryPoint, target),
    nextOwner: second,
    isGoal: false,
    keeperAction: null,
    ...(getsThere
      ? {}
      : { forceLooseBall: true, loose: { source: "touch" as const, side: input.attacker.side } }),
    durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
    payload: { cornerOutcome: getsThere ? "flick_on" : "flick_loose" },
  };
}

/**
 * logic.md 25.57 TC7: he wins the corner and heads it on to a team-mate nobody
 * is on. Null when he goes for goal himself.
 */
function resolveCornerHeaderPass(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  attacker: InternalLineupPlayer;
  deliveryPoint: TrajectoryPoint;
  previousPositionState: PositionState;
  random: () => number;
}): CornerDeliveryResult | null {
  const { attacker, deliveryPoint } = input;
  const side = attacker.side;
  const at = (player: InternalLineupPlayer) =>
    getPlayerPosition(input.previousPositionState, player);
  const isOutfield = (player: InternalLineupPlayer) => normalizeRole(player.role) !== "GK";
  const goal = { x: 50, y: side === "home" ? 4 : 96 };
  const passes =
    input.random() <
    getHeaderPassChance({
      goalMeters: metersBetween(deliveryPoint, goal),
      angleScore: evaluateShotAngle(deliveryPoint, side),
      attackAwareness: resolveAttackAwareness(attacker.raw.stats),
    });
  if (!passes) return null;
  const opponents = input.defending.filter(isOutfield);
  const mate = findHeaderMate({
    from: deliveryPoint,
    mates: input.attacking
      .filter((player) => isOutfield(player) && player.userPlayerId !== attacker.userPlayerId)
      .map((player) => ({ id: player.userPlayerId, position: at(player), player })),
    opponents: opponents.map(at),
    offsideFrom: input.defending.map(at),
    goal,
  });
  if (!mate) return null;
  const nearest = opponents
    .map((player) => ({ player, gap: distance(at(player), mate.position) }))
    .sort((left, right) => left.gap - right.gap)[0];
  const getsThere =
    input.random() <
    getFlickReachChance({
      secondAerial: getCornerAerialRating(mate.player),
      defenderAerial: nearest
        ? getCornerDefensiveAerialRating(nearest.player) - nearest.gap * 1.5
        : 0,
    });
  return {
    event: EMatchEvent.PASS,
    label: `${attacker.shortName} danh dau chuyen cho ${mate.player.shortName}`,
    actor: attacker,
    secondaryPlayerId: mate.id,
    possession: side,
    target: mate.position,
    ballPath: pathBetween(deliveryPoint, mate.position),
    nextOwner: mate.player,
    isGoal: false,
    keeperAction: null,
    ...(getsThere ? {} : { forceLooseBall: true, loose: { source: "touch" as const, side } }),
    durationMsOverride: CORNER_FINISH_FRAME_DURATION_MS,
    payload: { cornerOutcome: getsThere ? "header_pass" : "header_pass_loose" },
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

export function buildCornerCrossPath(input: {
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
