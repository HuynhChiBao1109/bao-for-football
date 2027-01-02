import { metersBetween, type PitchPoint } from "./match-pitch.util";

/**
 * Turning back with the ball (logic.md 25.64 QD1–QD4).
 *
 * Every carry went forward: near the goal line its target lay past the line,
 * and into two or three men it went straight at them. Measured before (48
 * matches): with two or more in the way nobody ever carried the ball back or
 * across, and the forward carry was lost 56 % of the time. He now sees that the
 * way is shut, turns to where there is room and plays it back, which draws
 * their line out.
 *
 * Pure rules: no state, no Math.random.
 */
export const TURN_BACK_BALANCE = Object.freeze({
  /** QD1: this near the goal line (units) and this far beside the middle he has run out of pitch. */
  bylineDepth: 10,
  bylineOffCentre: 9,
  /** QD1: once on his way back from it he goes on to here before he looks forward again. */
  bylineLeaveDepth: 20,
  /** QD1: this many men in the cone ahead: so long (m), so wide at his feet, and wider per metre. */
  wallMen: 2,
  wallMeters: 10,
  wallLeaveMeters: 14,
  wallHalfWidth: 3,
  wallSpread: 0.6,
  /** QD1: moving back at least this fast (units / s) he has already turned. */
  turnedSpeed: 1,
  /** QD1: chance to see the wall, and what vision and composure add per point above 50. */
  seeBase: 0.6,
  seeSkill: 0.008,
  seeMax: 0.96,
  /** QD2: how far he takes it (units), and the room (m) the way and its end need. */
  turnUnits: 7,
  minRoomMeters: 3,
  fullRoomMeters: 9,
  /** QD2: worth of the turn: with just enough room, and how much more with plenty. */
  turnPoints: 50,
  turnRoomPoints: 18,
  /** QD3: the safe pass back or across gains this, the take-on and the forced ball forward lose this. */
  resetPassPoints: 14,
  takeOnPoints: 20,
  forcedPassPoints: 12,
  /** QD3: a pass this sure to a man with this much room (units) is safe. */
  resetDelivery: 0.8,
  resetGapUnits: 6,
  /** QD3: a pass forward (share of 38 units) this sure, to a man with this much room (units), is a way on. */
  forwardProgress: 0.1,
  angleDelivery: 0.75,
  angleGapUnits: 4,
  /** QD4: no carry or take-on ends nearer to the goal line than this (units). */
  lineMargin: 2.5,
});

export type ShutWay = "byline" | "wall";

/** QD1: is there no way forward for him? */
export function getShutWay(input: {
  carrier: PitchPoint;
  velocity: PitchPoint;
  goalLineY: number;
  direction: number;
  /** Outfield opponents. */
  opponents: ReadonlyArray<PitchPoint>;
}): ShutWay | null {
  const balance = TURN_BACK_BALANCE;
  const depth = (input.goalLineY - input.carrier.y) * input.direction;
  const hasTurned = input.velocity.y * input.direction <= -balance.turnedSpeed;
  if (
    Math.abs(input.carrier.x - 50) >= balance.bylineOffCentre &&
    depth <= (hasTurned ? balance.bylineLeaveDepth : balance.bylineDepth)
  ) {
    return "byline";
  }
  const reach = hasTurned ? balance.wallLeaveMeters : balance.wallMeters;
  const men = input.opponents.filter((opponent) => {
    const ahead = (opponent.y - input.carrier.y) * input.direction * 1.05;
    const aside = Math.abs(opponent.x - input.carrier.x) * 0.68;
    return (
      ahead > 0 && ahead <= reach && aside <= balance.wallHalfWidth + ahead * balance.wallSpread
    );
  }).length;
  return men >= balance.wallMen ? "wall" : null;
}

/** QD1: chance he sees it. The line in front of him he always sees. */
export function getShutWaySeenChance(way: ShutWay, vision: number, composure: number): number {
  if (way === "byline") return 1;
  const balance = TURN_BACK_BALANCE;
  return Math.max(
    0.3,
    Math.min(balance.seeMax, balance.seeBase + balance.seeSkill * (vision * 0.6 + composure * 0.4 - 50)),
  );
}

/** QD2: where he turns to, and how much room (0–1) there is; null when he is shut in all round. */
export function findTurnLane(input: {
  carrier: PitchPoint;
  direction: number;
  opponents: ReadonlyArray<PitchPoint>;
}): { target: PitchPoint; room: number; nearestMeters: number } | null {
  const balance = TURN_BACK_BALANCE;
  const inward = Math.sign(50 - input.carrier.x) || 1;
  // Straight back, back and inside, back and outside, across to the inside.
  const ways = [
    { x: 0, y: -1, bonus: 0 },
    { x: inward * 0.8, y: -0.75, bonus: 0.5 },
    { x: -inward * 0.8, y: -0.75, bonus: 0 },
    { x: inward * 1.3, y: -0.15, bonus: 0.5 },
  ];
  let best: { target: PitchPoint; nearestMeters: number; value: number } | null = null;
  for (const way of ways) {
    const target = {
      x: Math.max(6, Math.min(94, input.carrier.x + way.x * balance.turnUnits)),
      y: Math.max(8, Math.min(92, input.carrier.y + way.y * balance.turnUnits * input.direction)),
    };
    const middle = {
      x: (input.carrier.x + target.x) / 2,
      y: (input.carrier.y + target.y) / 2,
    };
    const nearestMeters = Math.min(
      99,
      ...input.opponents.map((opponent) =>
        Math.min(metersBetween(opponent, target), metersBetween(opponent, middle)),
      ),
    );
    const value = Math.min(nearestMeters, 14) + way.bonus;
    if (!best || value > best.value) best = { target, nearestMeters, value };
  }
  if (!best || best.nearestMeters < balance.minRoomMeters) return null;
  return {
    target: best.target,
    nearestMeters: best.nearestMeters,
    room: Math.min(
      1,
      (best.nearestMeters - balance.minRoomMeters) /
        (balance.fullRoomMeters - balance.minRoomMeters),
    ),
  };
}

/** QD2: what turning is worth. */
export function getTurnScore(room: number): number {
  return TURN_BACK_BALANCE.turnPoints + TURN_BACK_BALANCE.turnRoomPoints * room;
}

/** QD3: is this pass a way forward past the men in front of him? */
export function isForwardAngle(pass: {
  progression: number;
  deliveryChance: number;
  receiverGap: number;
}): boolean {
  const balance = TURN_BACK_BALANCE;
  return (
    pass.progression > balance.forwardProgress &&
    pass.deliveryChance >= balance.angleDelivery &&
    pass.receiverGap >= balance.angleGapUnits
  );
}

/** QD3: points a pass gains or loses when there is no way forward. */
export function getShutWayPassShift(input: {
  progression: number;
  deliveryChance: number;
  receiverGap: number;
  expectedChanceXg: number;
  isDelivery: boolean;
}): number {
  const balance = TURN_BACK_BALANCE;
  // A cross or a cut-back is what he came for.
  if (input.isDelivery) return 0;
  if (input.progression <= 0.03) {
    return input.deliveryChance >= balance.resetDelivery &&
      input.receiverGap >= balance.resetGapUnits
      ? balance.resetPassPoints
      : 0;
  }
  return input.deliveryChance < balance.resetDelivery && input.expectedChanceXg < 0.05
    ? -balance.forcedPassPoints
    : 0;
}

/** QD4: a target that stays on the pitch in front of both goal lines. */
export function keepInsideGoalLines(y: number): number {
  const margin = TURN_BACK_BALANCE.lineMargin;
  return Math.max(4 + margin, Math.min(96 - margin, y));
}
