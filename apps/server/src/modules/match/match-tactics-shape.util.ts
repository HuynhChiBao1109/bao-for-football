/**
 * plan.md 2.6: the "attacking width" and "players in box" tactics move players.
 *
 * - Attacking width: while his team has the ball, a winger or full back holding
 *   the shape stands wider (up to the touchline) or narrower (into the half
 *   space) than his normal target. Level 5 moves nobody.
 * - Players in box: once a cross or cut-back is played, offside no longer
 *   matters for the runs, so a number of attackers set by the tactic (about
 *   2 / 3 / 5 for low / normal / high) sprint to box spots: near post, far post,
 *   penalty spot, edge of the box, centre of the six-yard box.
 *
 * Pure functions; the caller passes its seeded random source.
 */
import { BOX_ATTACK_BALANCE, getBoxRunnerCount } from "./match-attacking-runs.util";
import { shareBoxPlaces } from "./match-box-split.util";
import { toMatchRole } from "./match-roles.util";
import { isInPenaltyArea, PENALTY_AREA, PITCH } from "./match-pitch.util";
import {
  getInstructionBoxWeight,
  orderInstructionBoxSpots,
  type ActiveInstructions,
} from "./match-player-instruction.util";

export type ShapePoint = { x: number; y: number };
export type ShapeSide = "home" | "away";

/** Penalty area half width (20.16 m) and depth (16.5 m) in pitch units. */
const BOX_HALF_WIDTH_UNITS = (PENALTY_AREA.halfWidthMeters / PITCH.widthMeters) * PITCH.coordinateMax;
const BOX_DEPTH_UNITS = (PENALTY_AREA.depthMeters / PITCH.lengthMeters) * PITCH.coordinateMax;

export const TACTICS_SHAPE_BALANCE = Object.freeze({
  /** Width ratio of the default level 5 ((5 − 1) / 9): it moves nobody. */
  neutralWidth: 4 / 9,
  /** Units a winger / full back moves out at level 10 or in at level 1. */
  widthShiftUnits: { W: 10, FB: 8 } as Record<string, number>,
  /** A target this close to the centre line moves proportionally less. */
  widthFadeUnits: 12,
  /** Narrow keeps at least this share of his distance from the centre line. */
  narrowKeepShare: 0.5,
  /** Nobody is pushed closer to the touchline than this (units). */
  touchlineMargin: 4,

  /** Full backs rarely join the runs after a cross (other roles: BOX_ATTACK_BALANCE). */
  fullBackRunnerWeight: 0.08,
  /**
   * The ball is in the air about a second: a runner up to reachFullUnits
   * outside the penalty area gets there, one further away less likely, and
   * none from reachFullUnits + reachFadeUnits.
   */
  reachFullUnits: 6,
  reachFadeUnits: 16,
  /** A box spot within this distance of the delivery belongs to the receiver. */
  receiverSpotRadius: 6,
  /** Spots are not exact: each runner lands up to this far from his spot (units). */
  spotJitter: 1.5,
  /** Box runs end between this depth from the goal line and the edge of the box minus boxEdgeMargin. */
  minSpotDepth: 3,
  boxEdgeMargin: 0.4,
});

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** −1 (level 1, narrow) … 0 (level 5) … +1 (level 10, wide). */
export function getAttackingWidthBias(width: number | null | undefined): number {
  const neutral = TACTICS_SHAPE_BALANCE.neutralWidth;
  const value = clamp(Number(width ?? neutral), 0, 1);
  return value < neutral ? (value - neutral) / neutral : (value - neutral) / (1 - neutral);
}

/**
 * The in-possession target of a winger or full back holding the shape, moved
 * out or in by the team's attacking width. Other roles are not moved.
 */
export function applyAttackingWidth(
  target: ShapePoint,
  role: string,
  width: number | null | undefined,
): ShapePoint {
  const balance = TACTICS_SHAPE_BALANCE;
  const maxShift = balance.widthShiftUnits[toMatchRole(role)] ?? 0;
  const bias = getAttackingWidthBias(width);
  if (!maxShift || bias === 0) return target;

  const offset = target.x - 50;
  const absOffset = Math.abs(offset);
  if (absOffset < 0.5) return target;
  const fade = clamp(absOffset / balance.widthFadeUnits, 0, 1);
  const shifted = absOffset + bias * maxShift * fade;
  const limit = 50 - balance.touchlineMargin;
  const newOffset = clamp(shifted, Math.min(absOffset, absOffset * balance.narrowKeepShare), limit);
  return { x: 50 + Math.sign(offset) * newOffset, y: target.y };
}

export { isInPenaltyArea };

/** Pitch units from a point to the penalty area `attackingSide` attacks (0 inside it). */
export function distanceToPenaltyArea(point: ShapePoint, attackingSide: ShapeSide): number {
  const goalLineY = PITCH.attackingGoalLineY[attackingSide];
  const lateral = Math.max(0, Math.abs(point.x - PITCH.goalCenterX) - BOX_HALF_WIDTH_UNITS);
  const depth = Math.max(0, Math.abs(point.y - goalLineY) - BOX_DEPTH_UNITS);
  return Math.hypot(lateral, depth);
}

export type DeliveryBoxPlayer = {
  id: number;
  role: string;
  position: ShapePoint;
  /** logic.md 7.8: the coach's instructions working at his slot. Missing = none. */
  instructions?: ActiveInstructions;
};

export type DeliveryBoxRun = { playerId: number; target: ShapePoint; spot: number };

/**
 * The runs into the box once a cross or cut-back has been played. The
 * receiver already goes to the ball; he counts as one of the box players when
 * the delivery comes down in the box.
 */
export function assignDeliveryBoxRuns(input: {
  side: ShapeSide;
  delivery: ShapePoint;
  /** Where the ball was played from: decides which post is the near one. */
  origin: ShapePoint;
  players: DeliveryBoxPlayer[];
  passerId: number;
  receiverId: number;
  playersInBox: number | null | undefined;
  random: () => number;
}): DeliveryBoxRun[] {
  const balance = TACTICS_SHAPE_BALANCE;
  const goalLineY = PITCH.attackingGoalLineY[input.side];
  const direction = input.side === "home" ? -1 : 1;
  const depthToY = (depth: number) => goalLineY - direction * depth;
  const fromLeft = input.origin.x < 50 ? -1 : 1;
  const spots: ShapePoint[] = [
    { x: 50 + fromLeft * 6, y: depthToY(BOX_ATTACK_BALANCE.nearPostDepth) },
    { x: 50 - fromLeft * 7, y: depthToY(BOX_ATTACK_BALANCE.farPostDepth) },
    { x: 50, y: depthToY(BOX_ATTACK_BALANCE.penaltySpotDepth) },
    { x: 50 - fromLeft * 8, y: depthToY(BOX_ATTACK_BALANCE.boxEdgeDepth) },
    { x: 50, y: depthToY(BOX_ATTACK_BALANCE.sixYardDepth) },
  ];

  const total = getBoxRunnerCount(input.playersInBox, input.random());
  const receiverInBox = isInPenaltyArea(input.delivery, input.side);
  const runnerCount = Math.max(0, total - (receiverInBox ? 1 : 0));
  if (!runnerCount) return [];

  const taken = new Set<number>();
  if (receiverInBox) {
    const nearest = spots
      .map((spot, index) => ({
        index,
        gap: Math.hypot(spot.x - input.delivery.x, spot.y - input.delivery.y),
      }))
      .sort((left, right) => left.gap - right.gap)[0];
    if (nearest.gap <= balance.receiverSpotRadius) taken.add(nearest.index);
  }

  const weightOf = (player: DeliveryBoxPlayer) => {
    const role = toMatchRole(player.role);
    const farSide = Math.sign(player.position.x - 50) === -fromLeft;
    const base =
      (role === "FB"
        ? balance.fullBackRunnerWeight
        : (BOX_ATTACK_BALANCE.runnerWeights[role] ?? 0)) +
      (role === "W" && farSide ? BOX_ATTACK_BALANCE.farSideWingerWeight : 0);
    const reachShare = clamp(
      1 -
        (distanceToPenaltyArea(player.position, input.side) - balance.reachFullUnits) /
          balance.reachFadeUnits,
      0,
      1,
    );
    // logic.md 7.8 IT: `into_box` / `edge` (the same weight without the instruction).
    return getInstructionBoxWeight(player.instructions, base) * reachShare;
  };
  // Weighted draw without replacement (key = u^(1/w)).
  const chosen = input.players
    .filter((player) => player.id !== input.passerId && player.id !== input.receiverId)
    .map((player) => ({ player, weight: weightOf(player) }))
    .filter((item) => item.weight > 0)
    .map((item) => ({ ...item, key: Math.pow(input.random(), 1 / item.weight) }))
    .sort((left, right) => right.key - left.key || left.player.id - right.player.id)
    .slice(0, runnerCount)
    .sort((left, right) => right.weight - left.weight || left.player.id - right.player.id);

  const runs: DeliveryBoxRun[] = [];
  // logic.md 25.58 AF8: one man each, the nearest man his role allows.
  const places = shareBoxPlaces({
    players: chosen.map(({ player }) => ({
      id: player.id,
      position: player.position,
      // logic.md 7.8 IT: `edge` takes the edge-of-the-box spot (3) first.
      preference: orderInstructionBoxSpots(
        player.instructions,
        BOX_ATTACK_BALANCE.spotPreference[toMatchRole(player.role)] ?? [3, 2],
        3,
      ),
    })),
    spots,
    taken,
  });
  chosen.forEach(({ player }) => {
    const spot = places.get(player.id);
    if (spot == null) return;
    const jitter = () => (input.random() * 2 - 1) * balance.spotJitter;
    // Wherever he ends up, it is inside the penalty area.
    const depth = clamp(
      Math.abs(spots[spot].y + jitter() - goalLineY),
      balance.minSpotDepth,
      BOX_DEPTH_UNITS - balance.boxEdgeMargin,
    );
    runs.push({
      playerId: player.id,
      spot,
      target: { x: clamp(spots[spot].x + jitter(), 5, 95), y: depthToY(depth) },
    });
  });
  return runs;
}
