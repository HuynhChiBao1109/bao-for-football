/**
 * Pitch geometry and small math helpers shared by every engine module.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { toCoreMatchRole } from "./match-roles.util";
import { isInPenaltyArea } from "./match-pitch.util";
import { TrajectoryPoint } from "./match-skills.util";
import type { Side, InternalLineupPlayer, MatchSnapshot, PositionState } from "./match-types";
import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS, PITCH_COORDINATE_MAX } from "./match-constants";

export function oppositeSide(side: Side): Side {
  return side === "home" ? "away" : "home";
}

/**
 * logic.md 16.4: a foul is a penalty only when it happened inside the penalty
 * area (16.5 m deep, 40.32 m wide) that the fouled side attacks.
 */
export function isPenaltyFoul(fouledSide: Side, spot: TrajectoryPoint) {
  return isInPenaltyArea(spot, fouledSide);
}

/** Where the foul of a FOUL frame happened; called back after an advantage, not where the ball is now (LT5). */
export function getFoulSpot(snapshot: Pick<MatchSnapshot, "ball" | "advantage">): TrajectoryPoint {
  const called = snapshot.advantage?.status === "called_back" ? snapshot.advantage.spot : null;
  return { x: called?.x ?? snapshot.ball.x, y: called?.y ?? snapshot.ball.y };
}

export function getPlayerPosition(
  positionState: PositionState,
  player: InternalLineupPlayer,
): TrajectoryPoint {
  const position = positionState.players.get(player.userPlayerId);
  return position ? { x: position.x, y: position.y } : player.anchors;
}

export function findNearestPlayer(
  lineup: InternalLineupPlayer[],
  point: TrajectoryPoint,
  predicate: (player: InternalLineupPlayer) => boolean = () => true,
  positionState?: PositionState,
) {
  return (
    lineup
      .filter(predicate)
      .map((player) => ({
        player,
        value: distance(positionState?.players.get(player.userPlayerId) ?? player.anchors, point),
      }))
      .sort((left, right) => left.value - right.value)[0]?.player ?? null
  );
}

export function distance(left: TrajectoryPoint, right: TrajectoryPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

export function distanceToSegment(point: TrajectoryPoint, start: TrajectoryPoint, end: TrajectoryPoint) {
  return distance(point, closestPointOnSegment(point, start, end));
}

export function closestPointOnSegment(
  point: TrajectoryPoint,
  start: TrajectoryPoint,
  end: TrajectoryPoint,
): TrajectoryPoint {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY;

  if (lengthSquared <= 0) {
    return { x: start.x, y: start.y };
  }

  const t = clamp(
    ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) / lengthSquared,
    0,
    1,
  );
  return {
    x: clamp(start.x + segmentX * t, 0, 100),
    y: clamp(start.y + segmentY * t, 0, 100),
  };
}

export function moveToward(
  from: TrajectoryPoint,
  to: TrajectoryPoint,
  maxDistance: number,
): TrajectoryPoint {
  const totalDistance = distance(from, to);
  if (totalDistance <= maxDistance || totalDistance <= 0) {
    return { x: clamp(to.x, 0, 100), y: clamp(to.y, 0, 100) };
  }

  const ratio = maxDistance / totalDistance;
  return {
    x: clamp(lerp(from.x, to.x, ratio), 0, 100),
    y: clamp(lerp(from.y, to.y, ratio), 0, 100),
  };
}

export function pitchDistanceMeters(from: TrajectoryPoint, to: TrajectoryPoint) {
  const lateralMeters = ((from.x - to.x) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS;
  const lengthMeters = ((from.y - to.y) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS;

  return Math.hypot(lateralMeters, lengthMeters);
}

export function distanceToAttackingGoal(possession: Side, point: TrajectoryPoint) {
  const goalY = possession === "home" ? 4 : 96;
  return pitchDistanceMeters(point, { x: 50, y: goalY });
}

export function isFinalThird(possession: Side, y: number) {
  return possession === "home" ? y <= 35 : y >= 65;
}

export function normalizeRole(role: string): "GK" | "CB" | "FB" | "DM" | "CM" | "W" | "ST" {
  return toCoreMatchRole(role);
}

export function attackDirection(side: Side) {
  return side === "home" ? -1 : 1;
}

export function ownGoalY(side: Side) {
  return side === "home" ? 92 : 8;
}

export function isSameFlank(playerX: number, ballX: number) {
  if (playerX < 35) return ballX < 50;
  if (playerX > 65) return ballX > 50;
  return ballX >= 35 && ballX <= 65;
}

export function getWideLaneX(player: { role: string; anchors: TrajectoryPoint }) {
  const role = player.role.toUpperCase();
  if (role === "LW" || role === "LM" || role === "LB" || role === "LWB") return 10;
  if (role === "RW" || role === "RM" || role === "RB" || role === "RWB") return 90;
  return player.anchors.x < 50 ? 10 : 90;
}

export function getWideLaneDirection(player: { role: string; anchors: TrajectoryPoint }) {
  return getWideLaneX(player) < 50 ? -1 : 1;
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}
