/**
 * Set-piece and restart shapes: free-kick walls, corner roles, restart targets and durations.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { toMatchRole } from "./match-roles.util";
import { EMatchEvent } from "./enums";
import { TrajectoryPoint } from "./match-skills.util";
import {
  assignNearestSlots,
  getRestartSetupDurationMs,
  planGoalKick,
  planMidfieldFreeKick,
  planPenalty,
  planThrowIn,
  RESTART_BALANCE,
  type RestartAssignment,
  type RestartKind,
  type RestartPlayer,
  type RestartRole,
} from "./match-restart.util";
import type {
  Side,
  SetPiecePlayerTarget,
  MatchRestart,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS, PITCH_COORDINATE_MAX } from "./match-constants";
import {
  getPlayerPosition,
  distance,
  distanceToAttackingGoal,
  normalizeRole,
  attackDirection,
  ownGoalY,
  isSameFlank,
  lerp,
  clamp,
} from "./match-geometry.util";

export const FREE_KICK_BALANCE = Object.freeze({
  goalAt18m: 0.11,
  goalDropPerMeter: 0.0042,
  /** Of the saved ones, how many the keeper holds. */
  catchShare: 0.4,
  /** Of the direct free kicks that do not score. */
  wallShare: 0.3,
  saveShare: 0.38,
  /** Free kicks this close (metres to goal) are crossed into the box when not shot. */
  deliveryRangeMeters: 45,
  deliveryWinBase: 0.36,
  /** logic.md 25.13 F1–F5: shot / cross / short pass weights (%) by distance, central spot. */
  choiceBands: [
    { maxMeters: 22, shoot: 75, cross: 10, short: 15 },
    { maxMeters: 27, shoot: 55, cross: 25, short: 20 },
    { maxMeters: 32, shoot: 22, cross: 45, short: 33 },
    { maxMeters: 36, shoot: 8, cross: 50, short: 42 },
    { maxMeters: 45, shoot: 0, cross: 55, short: 45 },
  ],
  /** F7: beyond this lateral offset (metres) the spot counts as wide. */
  wideOffsetMeters: 15,
  /** "Is a shot reasonable": below this estimated goal chance nobody shoots. */
  minimumShotGoalChance: 0.035,
  /** Cross accuracy drops beyond this distance, per metre. */
  crossAccurateMeters: 35,
  crossAccuracyDropPerMeter: 0.01,
  /** Cross targets: near post, penalty spot, far post (depth from the goal line, units). */
  crossSpots: [
    { weight: 40, nearOffset: 6, depth: 7 },
    { weight: 35, nearOffset: 0, depth: 11 },
    { weight: 25, nearOffset: -7, depth: 8 },
  ],
  /** The team-mate offering a short free kick stands this far from the ball (units). */
  shortOptionUnits: 11,
  /** F18: short-option score = clamp((freedom − min) / span, 0, 1) − gap / scale (units). */
  shortFreedomMin: 2,
  shortFreedomSpan: 6,
  shortGapScale: 30,
  /** F17: a free-kick pass up to this length (units) is a ground pass. */
  groundPassMaxUnits: 25,
});

export function selectFreeKickWall(input: {
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.ball);
  const wallCount =
    distanceToGoal <= 18
      ? 5
      : distanceToGoal <= 24
        ? 4
        : distanceToGoal <= 31
          ? 3
          : distanceToGoal <= 38
            ? 2
            : 0;

  if (wallCount <= 0) return { wallPlayerIds: [] };

  const wallPlayerIds = input.defending
    .filter((player) => player.role !== "GK")
    .map((player) => ({
      player,
      distance: distance(
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors,
        input.ball,
      ),
    }))
    .sort((left, right) => left.distance - right.distance)
    .slice(0, wallCount)
    .map((item) => item.player.userPlayerId);

  return { wallPlayerIds };
}

export function getFreeKickWallTargets(input: {
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  positionState: PositionState;
  wallPlayerIds?: number[];
}) {
  const selected =
    input.wallPlayerIds ??
    selectFreeKickWall({
      defending: input.defending,
      ball: input.ball,
      possession: input.possession,
      previousPositionState: input.positionState,
    }).wallPlayerIds;
  const targets = new Map<number, TrajectoryPoint>();
  if (!selected.length) return targets;

  const goalY = input.possession === "home" ? 4 : 96;
  const goalVector = {
    x: ((50 - input.ball.x) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS,
    y: ((goalY - input.ball.y) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS,
  };
  const goalVectorLength = Math.max(0.001, Math.hypot(goalVector.x, goalVector.y));
  const directionToGoal = {
    x: goalVector.x / goalVectorLength,
    y: goalVector.y / goalVectorLength,
  };
  const wallCenter = {
    x: input.ball.x + ((directionToGoal.x * 9.15) / PITCH_WIDTH_METERS) * PITCH_COORDINATE_MAX,
    y: input.ball.y + ((directionToGoal.y * 9.15) / PITCH_LENGTH_METERS) * PITCH_COORDINATE_MAX,
  };
  const perpendicular = { x: -directionToGoal.y, y: directionToGoal.x };
  const spacing = 1.75;
  const start = -((selected.length - 1) * spacing) / 2;

  selected.forEach((playerId, index) => {
    const offset = start + index * spacing;
    targets.set(playerId, {
      x: clamp(
        wallCenter.x + ((perpendicular.x * offset) / PITCH_WIDTH_METERS) * PITCH_COORDINATE_MAX,
        8,
        92,
      ),
      y: clamp(
        wallCenter.y + ((perpendicular.y * offset) / PITCH_LENGTH_METERS) * PITCH_COORDINATE_MAX,
        7,
        93,
      ),
    });
  });

  return targets;
}

function getFreeKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  wallPlayerIds: number[];
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  // Slots measured from the spot run past the goal line for a free kick near
  // goal; nobody stands deeper than 8 units from the attacked goal line
  // (plan.md Phase 7).
  const keepOffGoalLine = (y: number) =>
    direction < 0 ? clamp(y, goalY + 8, 93) : clamp(y, 7, goalY - 8);
  const wallTargets = getFreeKickWallTargets({
    defending: input.defending,
    ball: input.spot,
    possession: input.possession,
    positionState: input.positionState,
    wallPlayerIds: input.wallPlayerIds,
  });
  const supportSlots = [
    { x: input.spot.x - 9, y: input.spot.y - direction * 5 },
    { x: input.spot.x + 9, y: input.spot.y - direction * 5 },
    { x: input.spot.x - 15, y: input.spot.y + direction * 8 },
    { x: input.spot.x + 15, y: input.spot.y + direction * 8 },
    { x: 50, y: input.spot.y + direction * 14 },
    { x: 24, y: input.spot.y + direction * 4 },
    { x: 76, y: input.spot.y + direction * 4 },
    { x: 34, y: input.spot.y - direction * 12 },
    { x: 66, y: input.spot.y - direction * 12 },
    { x: 50, y: input.spot.y - direction * 18 },
  ].map((point) => ({ x: clamp(point.x, 7, 93), y: keepOffGoalLine(point.y) }));
  const spotDepth = Math.abs(goalY - input.spot.y);
  const atDepth = (depth: number) => keepOffGoalLine(goalY - direction * depth);
  // Two lines between the wall and the goal, and one man up for the counter.
  const nearLine = Math.max(9, spotDepth * 0.42);
  const farLine = Math.max(nearLine + 5, spotDepth * 0.72);
  const coverSlots = [
    { x: 36, y: atDepth(nearLine) },
    { x: 64, y: atDepth(nearLine) },
    { x: 45, y: atDepth(nearLine + 1) },
    { x: 55, y: atDepth(nearLine + 1) },
    { x: 27, y: atDepth(farLine) },
    { x: 73, y: atDepth(farLine) },
    { x: 50, y: atDepth(spotDepth + 22) },
    { x: 50, y: atDepth(farLine + 2) },
    { x: 20, y: atDepth(spotDepth) },
    { x: 80, y: atDepth(spotDepth) },
  ];
  // The attackers who do not join in stay behind the ball against the counter.
  const restSlots = [
    { x: 38, y: input.spot.y - direction * 17 },
    { x: 62, y: input.spot.y - direction * 17 },
    { x: 50, y: input.spot.y - direction * 25 },
    { x: 24, y: input.spot.y - direction * 21 },
    { x: 76, y: input.spot.y - direction * 21 },
    { x: 50, y: input.spot.y - direction * 12 },
    { x: 34, y: input.spot.y - direction * 30 },
    { x: 66, y: input.spot.y - direction * 30 },
  ].map((point) => ({ x: point.x, y: keepOffGoalLine(point.y) }));
  const attackingRank = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => getSetPieceAttackingPriority(right) - getSetPieceAttackingPriority(left));
  const committedCount = getSetPieceRunnerCount(input.attacking, "freeKickCommitment");
  const toSlotPlayer = (player: InternalLineupPlayer) => ({
    id: player.userPlayerId,
    position: getPlayerPosition(input.positionState, player),
  });
  // The nearest man takes each slot: nobody runs across the whole pitch.
  const slots = new Map<number, TrajectoryPoint>(
    [
      ...assignNearestSlots(
        attackingRank.slice(0, committedCount).map(toSlotPlayer),
        supportSlots.slice(0, committedCount),
      ),
      ...assignNearestSlots(attackingRank.slice(committedCount).map(toSlotPlayer), restSlots),
      ...assignNearestSlots(
        input.defending
          .filter(
            (player) =>
              normalizeRole(player.role) !== "GK" && !wallTargets.has(player.userPlayerId),
          )
          .map(toSlotPlayer),
        coverSlots,
      ),
    ].map(({ player, slot }) => [player.id, slot]),
  );

  let attackingIndex = 0;
  input.attacking.forEach((player) => {
    const role = normalizeRole(player.role);
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: input.spot,
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
      return;
    }
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.2), 38, 62),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
      return;
    }

    const rankIndex = attackingRank.findIndex(
      (candidate) => candidate.userPlayerId === player.userPlayerId,
    );
    const isCommitted = rankIndex >= 0 && rankIndex < committedCount;
    const target =
      slots.get(player.userPlayerId) ?? getPlayerPosition(input.positionState, player);
    if (isCommitted) attackingIndex += 1;
    targets.set(player.userPlayerId, {
      target,
      intent: !isCommitted ? "hold_depth" : attackingIndex <= 2 ? "pass_support" : "attack_space",
      aiState: !isCommitted ? "HOLD_DEPTH" : attackingIndex <= 2 ? "PASS_SUPPORT" : "ATTACK_SPACE",
    });
  });

  input.defending.forEach((player) => {
    const role = normalizeRole(player.role);
    const wallTarget = wallTargets.get(player.userPlayerId);
    if (wallTarget) {
      targets.set(player.userPlayerId, {
        target: wallTarget,
        intent: "cover",
        aiState: "HOLD_POSITION",
      });
      return;
    }
    if (role === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(50, input.spot.x, 0.14), 42, 58),
          y: clamp(goalY - direction * 2.8, 5, 95),
        },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
      return;
    }

    const target =
      slots.get(player.userPlayerId) ?? getPlayerPosition(input.positionState, player);
    targets.set(player.userPlayerId, {
      target,
      intent: role === "CB" || role === "FB" ? "mark" : "cover",
      aiState: role === "CB" || role === "FB" ? "MARK_MAN" : "COVER_SPACE",
    });
  });

  return targets;
}

export function getFreeKickSetupTargetsForRestart(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  restart: MatchRestart;
  positionState: PositionState;
}) {
  if (input.restart.quick) {
    return new Map<number, SetPiecePlayerTarget>([
      [
        input.restart.takerPlayerId,
        {
          target: input.restart.spot,
          intent: "anchor",
          aiState: "HOLD_POSITION",
        },
      ],
    ]);
  }

  if (getFreeKickSetupKind(input.restart, input.possession) === "midfield_free_kick") {
    const midfieldTargets = toSetPieceTargets(
      planMidfieldFreeKick({
        spot: input.restart.spot,
        direction: attackDirection(input.possession),
        attackers: toRestartPlayers(input.attacking, input.positionState),
        defenders: toRestartPlayers(input.defending, input.positionState),
        takerId: input.restart.takerPlayerId,
      }),
    );
    getFreeKickWallTargets({
      defending: input.defending,
      ball: input.restart.spot,
      possession: input.possession,
      positionState: input.positionState,
      wallPlayerIds: input.restart.wallPlayerIds,
    }).forEach((target, playerId) =>
      midfieldTargets.set(playerId, { target, intent: "cover", aiState: "HOLD_POSITION" }),
    );
    return midfieldTargets;
  }

  const targets = getFreeKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    spot: input.restart.spot,
    takerId: input.restart.takerPlayerId,
    wallPlayerIds: input.restart.wallPlayerIds,
    positionState: input.positionState,
  });
  // A free kick that will be crossed in gets a corner-style setup: runners in
  // the box, markers goal-side, zones; the wall stays (plan.md Phase 7).
  const distanceToGoal = distanceToAttackingGoal(input.possession, input.restart.spot);
  const centralShootingSpot =
    distanceToGoal <= 30 && Math.abs(input.restart.spot.x - 50) <= 22;
  if (centralShootingSpot) return targets;
  const wall = new Set(input.restart.wallPlayerIds);
  const deliverySetup = getCornerKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending.filter((player) => !wall.has(player.userPlayerId)),
    possession: input.possession,
    ball: input.restart.spot,
    takerId: input.restart.takerPlayerId,
    positionState: input.positionState,
  });
  // Unlike at a corner there is an offside line: the farther out the kick, the
  // higher both sides wait for the cross.
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const lineShift = clamp((Math.abs(input.restart.spot.y - goalY) - 18) * 0.4, 0, 9);
  const keeperIds = new Set(
    input.defending
      .filter((player) => normalizeRole(player.role) === "GK")
      .map((player) => player.userPlayerId),
  );
  deliverySetup.forEach((setup, playerId) => {
    if (playerId === input.restart.takerPlayerId) return;
    const waitsInBox = Math.abs(setup.target.y - goalY) < 24 && !keeperIds.has(playerId);
    targets.set(
      playerId,
      waitsInBox
        ? { ...setup, target: { x: setup.target.x, y: setup.target.y - direction * lineShift } }
        : setup,
    );
  });
  // 25.13: one team-mate outside the box offers the short free kick.
  const spot = input.restart.spot;
  const shortOption = input.attacking
    .filter((player) => {
      const target = targets.get(player.userPlayerId)?.target;
      return (
        player.userPlayerId !== input.restart.takerPlayerId &&
        !["GK", "CB"].includes(normalizeRole(player.role)) &&
        (!target || Math.abs(target.y - goalY) >= 24)
      );
    })
    .sort(
      (left, right) =>
        distance(getPlayerPosition(input.positionState, left), spot) -
        distance(getPlayerPosition(input.positionState, right), spot),
    )[0];
  if (shortOption) {
    const towardCentre = spot.x < 50 ? 1 : -1;
    targets.set(shortOption.userPlayerId, {
      target: {
        x: clamp(spot.x + towardCentre * FREE_KICK_BALANCE.shortOptionUnits, 6, 94),
        y: clamp(spot.y - direction * 3, 6, 94),
      },
      intent: "support",
      aiState: "PASS_SUPPORT",
    });
  }
  return targets;
}

/** Only free kicks that are shot or crossed into the box stop the whole team. */
export function getFreeKickSetupKind(restart: MatchRestart, possession: Side): RestartKind {
  if (restart.quick) return "quick_free_kick";
  return restart.kind === "indirect_free_kick" ||
    distanceToAttackingGoal(possession, restart.spot) > FREE_KICK_BALANCE.deliveryRangeMeters
    ? "midfield_free_kick"
    : "free_kick";
}

/** logic.md 5.0: heading decides the aerial duel; the role adds less now that heading is real. */
export function getCornerAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.heading * 0.32 +
    player.raw.stats.jumping * 0.26 +
    player.raw.stats.balance * 0.16 +
    player.raw.stats.speed * 0.08 +
    player.raw.stats.acceleration * 0.08 +
    player.raw.stats.stamina * 0.06 +
    (role === "ST" ? 8 : role === "CB" ? 6 : role === "CM" ? 3 : 0)
  );
}

export function getCornerDefensiveAerialRating(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.heading * 0.24 +
    player.raw.stats.jumping * 0.22 +
    player.raw.stats.tackle * 0.16 +
    player.raw.stats.balance * 0.12 +
    player.raw.stats.speed * 0.08 +
    player.raw.stats.acceleration * 0.06 +
    player.raw.stats.stamina * 0.02 +
    (role === "CB" ? 10 : role === "FB" ? 5 : role === "DM" ? 4 : 0)
  );
}

export function getCornerKickAttackTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  takerId: number;
  receiverId: number;
  positionState: PositionState;
}) {
  const setupTargets = getCornerKickSetupTargets({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    takerId: input.takerId,
    positionState: input.positionState,
  });
  const targets = new Map<number, SetPiecePlayerTarget>(setupTargets);
  const direction = attackDirection(input.possession);
  const runnerOffsets = [
    { x: 0, y: 0 },
    { x: -6, y: -direction * 2 },
    { x: 6, y: -direction * 2.5 },
    { x: -10, y: -direction * 6 },
    { x: 10, y: -direction * 6 },
  ];
  const runners = input.attacking
    .filter(
      (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
    )
    .sort((left, right) => getCornerAerialRating(right) - getCornerAerialRating(left));
  const cornerRunnerCount = getSetPieceRunnerCount(input.attacking, "cornerCommitment");

  runners.forEach((player, index) => {
    if (index >= cornerRunnerCount) return;
    const offset = runnerOffsets[index % runnerOffsets.length];
    targets.set(player.userPlayerId, {
      target:
        player.userPlayerId === input.receiverId
          ? input.target
          : {
              x: clamp(input.target.x + offset.x, 34, 68),
              y: clamp(input.target.y + offset.y, 6, 94),
            },
      intent: player.userPlayerId === input.receiverId ? "attack_space" : "run",
      aiState: player.userPlayerId === input.receiverId ? "RECEIVE_PASS" : "ATTACK_SPACE",
    });
  });

  const goalY = input.possession === "home" ? 4 : 96;
  input.defending.forEach((player) => {
    if (normalizeRole(player.role) !== "GK") return;
    targets.set(player.userPlayerId, {
      target: {
        x: clamp(lerp(50, input.target.x, 0.22), 42, 58),
        y: clamp(goalY - direction * 3.2, 5, 95),
      },
      intent: "anchor",
      aiState: "KEEPER_HOLD",
    });
  });
  // Markers track their man's run, staying goal-side; zonal defenders step
  // toward the delivery; outlets stay where they are (plan.md Phase 7).
  const roles = assignCornerRoles({
    attacking: input.attacking,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    takerId: input.takerId,
    positionState: input.positionState,
  });
  roles.markers.forEach(({ player, attackerId }) => {
    const run = targets.get(attackerId)?.target ?? input.target;
    targets.set(player.userPlayerId, {
      target: { x: clamp(run.x + (run.x < 50 ? 0.8 : -0.8), 6, 94), y: clamp(run.y + direction * 1.4, 5, 95) },
      intent: "mark",
      aiState: "MARK_MAN",
    });
  });
  roles.zonal.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, {
      target: {
        x: lerp(slot.x, input.target.x, 0.3),
        y: lerp(slot.y, clamp(input.target.y + direction * 1, 5, 95), 0.3),
      },
      intent: "cover",
      aiState: "COVER_SPACE",
    }),
  );

  return targets;
}

export function getPenaltyKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  keeperId: number;
  positionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const targets = toSetPieceTargets(
    planPenalty({
      spot: input.spot,
      direction,
      attackers: toRestartPlayers(input.attacking, input.positionState),
      defenders: toRestartPlayers(input.defending, input.positionState),
      takerId: input.takerId,
      keeperId: input.keeperId,
    }),
  );
  targets.set(input.keeperId, {
    target: { x: 50, y: clamp(goalY - direction * 1.25, 5, 95) },
    intent: "anchor",
    aiState: "KEEPER_HOLD",
  });
  return targets;
}

const RESTART_ROLE_BEHAVIOUR: Record<
  RestartRole,
  Pick<SetPiecePlayerTarget, "intent" | "aiState">
> = {
  taker: { intent: "anchor", aiState: "HOLD_POSITION" },
  support: { intent: "pass_support", aiState: "PASS_SUPPORT" },
  box: { intent: "attack_space", aiState: "ATTACK_SPACE" },
  rest: { intent: "hold_depth", aiState: "HOLD_DEPTH" },
  marker: { intent: "mark", aiState: "MARK_MAN" },
  cover: { intent: "cover", aiState: "COVER_SPACE" },
};

function toSetPieceTargets(plan: Map<number, RestartAssignment>) {
  return new Map<number, SetPiecePlayerTarget>(
    [...plan.entries()].map(([playerId, assignment]) => [
      playerId,
      { target: assignment.target, ...RESTART_ROLE_BEHAVIOUR[assignment.role] },
    ]),
  );
}

export function toRestartPlayers(
  lineup: InternalLineupPlayer[],
  positionState: PositionState,
): RestartPlayer[] {
  return lineup.map((player) => ({
    id: player.userPlayerId,
    role: toMatchRole(player.role),
    position: getPlayerPosition(positionState, player),
    anchor: { x: player.anchors.x, y: player.anchors.y },
    aerial: getCornerAerialRating(player),
  }));
}

export function getRestartDurationMs(
  kind: RestartKind,
  targets: Map<number, SetPiecePlayerTarget>,
  positionState: PositionState,
  takerId: number,
) {
  // T10: the run, then the pause before the whistle.
  return RESTART_BALANCE.holdMs[kind] + getRestartSetupDurationMs({
    kind,
    runs: [...targets.entries()].flatMap(([playerId, { target }]) => {
      const current = positionState.players.get(playerId);
      return current
        ? [{ distance: distance(current, target), isTaker: playerId === takerId }]
        : [];
    }),
  });
}

type OutOfPlaySetupInput = {
  event: EMatchEvent.THROW_IN | EMatchEvent.CORNER_KICK | EMatchEvent.GOAL_KICK;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  spot: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
};

/** Who moves where while the ball is out; players left out keep the team shape. */
export function getOutOfPlaySetupTargets(input: OutOfPlaySetupInput) {
  if (input.event === EMatchEvent.CORNER_KICK) {
    return getCornerKickSetupTargets({ ...input, ball: input.spot });
  }
  const situation = {
    spot: input.spot,
    direction: attackDirection(input.possession) as -1 | 1,
    attackers: toRestartPlayers(input.attacking, input.positionState),
    defenders: toRestartPlayers(input.defending, input.positionState),
    takerId: input.takerId,
  };
  return toSetPieceTargets(
    input.event === EMatchEvent.THROW_IN
      ? planThrowIn(situation)
      : planGoalKick({
          ...situation,
          pressing:
            input.defending.find((player) => player.defensiveTactics)?.defensiveTactics
              ?.pressingIntensity ?? 0.5,
        }),
  );
}

/** While a throw or a short corner travels, the others finish their runs. */
export function getRestartPlayTargets(input: OutOfPlaySetupInput & { receiverId: number }) {
  const targets = getOutOfPlaySetupTargets(input);
  targets.delete(input.receiverId);
  targets.delete(input.takerId);
  return targets;
}

type CornerRoles = {
  /** Committed attackers with their starting slot. */
  attackers: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint; short: boolean }>;
  /** Attackers held back against the counter. */
  rest: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
  /** Defenders marking a committed attacker, goal-side. */
  markers: Array<{ player: InternalLineupPlayer; attackerId: number }>;
  /** Zonal defenders with their zone. */
  zonal: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
  /** Edge-of-box defender and the forward left up for the counter. */
  outlets: Array<{ player: InternalLineupPlayer; slot: TrajectoryPoint }>;
};

/**
 * Corner roles (plan.md Phase 7). Attackers start around the penalty spot and
 * box edge (one short option, one for second balls) and the rest stay back;
 * defenders mark the committed attackers goal-side, hold zones at the near
 * post / six-yard line / far post, keep one at the box edge and leave a
 * forward up for the counter. Previously the "safety" slots were computed
 * beyond the goal line and clamped onto it, and markers stood on the wrong
 * (pitch) side of their men.
 */
export function assignCornerRoles(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
}): CornerRoles {
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const atDepth = (depth: number) => clamp(goalY - direction * depth, 5, 95);
  const nearLeft = input.ball.x < 50;
  const near = (offset: number) => (nearLeft ? 50 - offset : 50 + offset);
  const far = (offset: number) => (nearLeft ? 50 + offset : 50 - offset);
  const boxSlots: TrajectoryPoint[] = [
    { x: 50, y: atDepth(11) },
    { x: near(5), y: atDepth(12.5) },
    { x: far(6), y: atDepth(12) },
    { x: near(10), y: atDepth(15) },
    { x: far(11), y: atDepth(14.5) },
    { x: 50, y: atDepth(17) },
  ];
  const shortSlot = { x: nearLeft ? 16 : 84, y: atDepth(8) };
  // One slot for every player who stays out of the box: with few runners an
  // unplaced player used to keep an old target on the goal line.
  const restSlots: TrajectoryPoint[] = [
    { x: 40, y: atDepth(44) },
    { x: 60, y: atDepth(44) },
    { x: 50, y: atDepth(54) },
    { x: 28, y: atDepth(48) },
    { x: 72, y: atDepth(48) },
    { x: 50, y: atDepth(26) },
    { x: far(22), y: atDepth(32) },
    { x: near(24), y: atDepth(36) },
    { x: 50, y: atDepth(36) },
  ];
  const zonalSlots: TrajectoryPoint[] = [
    { x: near(6.5), y: atDepth(1.5) },
    { x: 50, y: atDepth(5.5) },
    { x: near(4), y: atDepth(5) },
    { x: far(5), y: atDepth(5) },
  ];

  const outfieldAttackers = input.attacking.filter(
    (player) => player.userPlayerId !== input.takerId && normalizeRole(player.role) !== "GK",
  );
  const byAerial = [...outfieldAttackers].sort(
    (left, right) => getCornerAerialRating(right) - getCornerAerialRating(left),
  );
  const committedCount = Math.min(
    getSetPieceRunnerCount(input.attacking, "cornerCommitment"),
    boxSlots.length + 1,
  );
  const committed = byAerial.slice(0, committedCount);
  const shortOption =
    committed.find(
      (player) => normalizeRole(player.role) === "W" && isSameFlank(player.anchors.x, input.ball.x),
    ) ?? (committed.length >= 5 ? committed[committed.length - 1] : null);
  // Within each group the nearest man takes the slot: shorter runs, same shape.
  const placeNearest = (players: InternalLineupPlayer[], slots: TrajectoryPoint[]) =>
    assignNearestSlots(
      players.map((player) => ({
        id: player.userPlayerId,
        position: getPlayerPosition(input.positionState, player),
        player,
      })),
      slots,
    ).map((item) => ({ player: item.player.player, slot: item.slot }));
  const boxAttackers = committed.filter((player) => player !== shortOption);
  const attackers = [
    ...placeNearest(boxAttackers, boxSlots.slice(0, boxAttackers.length)).map((item) => ({
      ...item,
      short: false,
    })),
    ...(shortOption ? [{ player: shortOption, slot: shortSlot, short: true }] : []),
  ];
  const rest = placeNearest(byAerial.slice(committedCount), restSlots);

  const outfieldDefenders = input.defending.filter(
    (player) => normalizeRole(player.role) !== "GK",
  );
  const counterForward =
    [...outfieldDefenders]
      .filter((player) => ["ST", "W"].includes(normalizeRole(player.role)))
      .sort((left, right) => right.raw.stats.speed - left.raw.stats.speed)[0] ?? null;
  const defenderPool = [...outfieldDefenders]
    .filter((player) => player !== counterForward)
    .sort((left, right) => getCornerDefensiveAerialRating(right) - getCornerDefensiveAerialRating(left));
  const boxThreats = attackers.filter((item) => !item.short);
  const markedThreats = boxThreats.slice(
    0,
    Math.max(0, defenderPool.length - zonalSlots.length - 1),
  );
  const markers = placeNearest(
    defenderPool.slice(0, markedThreats.length),
    markedThreats.map((item) => item.slot),
  ).map(({ player, slot }) => ({
    player,
    attackerId: markedThreats.find((item) => item.slot === slot)!.player.userPlayerId,
  }));
  const remaining = defenderPool.slice(markers.length);
  const zonal = placeNearest(remaining.slice(0, zonalSlots.length), zonalSlots);
  const outlets = [
    ...remaining
      .slice(zonalSlots.length)
      .map((player, index) => ({
        player,
        slot: index === 0 ? { x: 50, y: atDepth(19) } : { x: near(14), y: atDepth(17) },
      })),
    ...(counterForward ? [{ player: counterForward, slot: { x: 50, y: atDepth(46) } }] : []),
  ];
  return { attackers, rest, markers, zonal, outlets };
}

function getCornerKickSetupTargets(input: {
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  takerId: number;
  positionState: PositionState;
}) {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const roles = assignCornerRoles(input);
  const attackerSlot = new Map(
    roles.attackers.map((item) => [item.player.userPlayerId, item.slot]),
  );

  input.attacking.forEach((player) => {
    if (player.userPlayerId === input.takerId) {
      targets.set(player.userPlayerId, {
        target: { x: input.ball.x, y: input.ball.y },
        intent: "anchor",
        aiState: "HOLD_POSITION",
      });
    } else if (normalizeRole(player.role) === "GK") {
      targets.set(player.userPlayerId, {
        target: {
          x: clamp(lerp(player.anchors.x, 50, 0.18), 35, 65),
          y: ownGoalY(player.side) - attackDirection(player.side) * 5,
        },
        intent: "hold_depth",
        aiState: "HOLD_DEPTH",
      });
    }
  });
  roles.attackers.forEach(({ player, slot, short }) =>
    targets.set(player.userPlayerId, {
      target: slot,
      intent: short ? "support" : "attack_space",
      aiState: short ? "PASS_SUPPORT" : "ATTACK_SPACE",
    }),
  );
  roles.rest.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "hold_depth", aiState: "HOLD_DEPTH" }),
  );

  input.defending.forEach((player) => {
    if (normalizeRole(player.role) === "GK") {
      targets.set(player.userPlayerId, {
        target: { x: 50, y: clamp(goalY - direction * 2.7, 5, 95) },
        intent: "anchor",
        aiState: "KEEPER_HOLD",
      });
    }
  });
  roles.markers.forEach(({ player, attackerId }) => {
    const slot = attackerSlot.get(attackerId) ?? { x: 50, y: goalY - direction * 11 };
    // Goal-side of the man: closer to the goal line than he is.
    targets.set(player.userPlayerId, {
      target: { x: slot.x + (slot.x < 50 ? 0.8 : -0.8), y: clamp(slot.y + direction * 1.5, 5, 95) },
      intent: "mark",
      aiState: "MARK_MAN",
    });
  });
  roles.zonal.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "cover", aiState: "COVER_SPACE" }),
  );
  roles.outlets.forEach(({ player, slot }) =>
    targets.set(player.userPlayerId, { target: slot, intent: "hold_depth", aiState: "HOLD_DEPTH" }),
  );
  return targets;
}

export function getSetPieceRunnerCount(
  lineup: InternalLineupPlayer[],
  key: "cornerCommitment" | "freeKickCommitment",
) {
  const commitment = clamp(
    Number(lineup.find((player) => player.teamTactics)?.teamTactics?.[key] ?? 0.5),
    0,
    1,
  );
  const available = lineup.filter((player) => normalizeRole(player.role) !== "GK").length - 1;
  return Math.min(Math.max(1, available), Math.round(2 + commitment * 5));
}

function getSetPieceAttackingPriority(player: InternalLineupPlayer) {
  const role = normalizeRole(player.role);
  return (
    player.raw.stats.heading * 0.2 +
    player.raw.stats.finish * 0.14 +
    player.raw.stats.balance * 0.22 +
    player.raw.stats.speed * 0.14 +
    player.raw.stats.acceleration * 0.12 +
    player.raw.stats.vision * 0.1 +
    (role === "ST" ? 16 : role === "W" ? 10 : role === "CM" ? 6 : role === "CB" ? 3 : 0)
  );
}
