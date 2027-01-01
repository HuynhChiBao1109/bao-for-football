/**
 * logic.md 25.54 (VC1–VC2): with open ground to the penalty area the carrier
 * mostly takes the ball into the box before he shoots. Measured before: 53 %
 * of open-play shots came from outside it, a quarter of those with 10 m or
 * more free ahead; they went in 7–9 % of the time against 30 % from inside.
 * A chance drawn at every decision, never a rule: some still hit it from range.
 * Pure numbers in, a probability out.
 */

import {
  isInPenaltyArea,
  metersBetween,
  PENALTY_AREA,
  penaltySpotOf,
  PITCH,
} from "./match-pitch.util";

type Point = { x: number; y: number };

export type BoxEntryRunner = {
  position: Point;
  /** 0–100. */
  speed: number;
  acceleration: number;
};

export const BOX_ENTRY_BALANCE = Object.freeze({
  /** VC1: only this near the goal (metres) is the box the next step. */
  maxGoalMeters: 34,
  /** VC1: half the width of the corridor he runs down (metres). */
  corridorHalfMeters: 3.5,
  /** VC1: free metres ahead that count as closed, and as fully open (25.58 AF10; were 4 and 10). */
  closedMeters: 3,
  openMeters: 8,
  /** VC1: a defender just past the line still meets him (metres looked at beyond the entry point). */
  beyondEntryMeters: 3,
  /** VC1: he heads for a spot at most this far to the side of the goal (metres). */
  aimHalfWidthMeters: 7,
  /** VC3: he runs on this far past the entry point (metres). */
  runOnMeters: 5,
  /** VC1: share of the carrier's time a defender in front uses to step across. */
  frontStepShare: 0.18,
  /** VC1: an opponent this much further back (metres) is chasing. */
  behindMeters: 1.5,
  /** VC1: a chaser who catches him before the box leaves this share of the openness. */
  caughtShare: 0.35,
  /** VC2: chance on a fully open way (25.58 AF10; was 0.78), average player, and its limits. */
  baseShare: 0.88,
  minShare: 0.3,
  maxShare: 0.9,
  /** VC2: not gone for it, the better shot further on (S1) holds him back this much less. */
  shootsAnywayShare: 0.5,
  /** VC2: per (rating − 70) / 100. */
  awareness: 0.35,
  dribbling: 0.35,
  /** VC2: per unit of long-shot quality (0–1) from 0.7, and of shootBias from 1. */
  longShot: 0.5,
  shootBias: 0.3,
});

/** logic.md 25.58 AF10: the ball to a man in the box. */
export const BOX_PASS_BALANCE = Object.freeze({
  points: 10,
  /** An opponent this close to him (units) and it is worth nothing, this far everything. */
  markedUnits: 2.5,
  freeUnits: 7,
  /** It has to arrive more often than this; worth everything from `sureDelivery`. */
  minDelivery: 0.45,
  sureDelivery: 0.8,
});

/** AF10: points for finding a man in the penalty area, by his room and the risk. */
export function getBoxPassBonus(input: { receiverGap: number; deliveryChance: number }) {
  const balance = BOX_PASS_BALANCE;
  return (
    balance.points *
    clamp(
      (input.receiverGap - balance.markedUnits) / (balance.freeUnits - balance.markedUnits),
      0,
      1,
    ) *
    clamp(
      (input.deliveryChance - balance.minDelivery) / (balance.sureDelivery - balance.minDelivery),
      0,
      1,
    )
  );
}

const X_METERS = PITCH.widthMeters / PITCH.coordinateMax;
const Y_METERS = PITCH.lengthMeters / PITCH.coordinateMax;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/** Metres per second flat out; with the ball a good dribbler loses less of it. */
function runSpeed(runner: BoxEntryRunner) {
  return (
    5.2 + (clamp(runner.speed, 0, 100) / 100) * 3 + (clamp(runner.acceleration, 0, 100) / 100) * 1.2
  );
}

/**
 * VC1: where he would cross the line of the box on his way to a good place to
 * shoot from: level with the penalty spot, straight ahead of him unless that
 * is too wide. Null when he is in the box, or as deep as the spot (out wide
 * near the goal line the ball goes in as a cross).
 */
export function getBoxEntryPoint(ball: Point, direction: -1 | 1): Point | null {
  const side = direction === -1 ? "home" : "away";
  if (isInPenaltyArea(ball, side)) return null;
  const spot = penaltySpotOf(side);
  const aimWidth = BOX_ENTRY_BALANCE.aimHalfWidthMeters / X_METERS;
  const aimX = clamp(ball.x, spot.x - aimWidth, spot.x + aimWidth);
  const dx = (aimX - ball.x) * X_METERS;
  const dy = (spot.y - ball.y) * direction * Y_METERS;
  if (dy <= 0) return null;
  const spotToFront =
    PENALTY_AREA.depthMeters -
    Math.abs(spot.y - PITCH.attackingGoalLineY[side]) * Y_METERS;
  const aimToSide = PENALTY_AREA.halfWidthMeters - Math.abs(aimX - spot.x) * X_METERS;
  // Share of the way still to go when he crosses the front, or the side.
  const left = Math.min(
    1,
    spotToFront / dy,
    Math.abs(dx) > 0 ? aimToSide / Math.abs(dx) : 1,
  );
  return { x: aimX + (ball.x - aimX) * left, y: spot.y + (ball.y - spot.y) * left };
}

/** VC3: where a carry of `runMeters` towards the entry point ends: a little into the box at most. */
export function getBoxDriveEnd(from: Point, entry: Point, runMeters: number): Point {
  const toEntry = Math.max(0.01, metersBetween(from, entry));
  const share = Math.min(runMeters, toEntry + BOX_ENTRY_BALANCE.runOnMeters) / toEntry;
  return { x: from.x + (entry.x - from.x) * share, y: from.y + (entry.y - from.y) * share };
}

/**
 * VC1: how open the way into the box is, 0–1. The free ground up to the first
 * defender ahead, counting his step across; a chaser only counts when he is
 * faster and catches the carrier before the box.
 */
export function getBoxEntryOpenness(input: {
  carrier: BoxEntryRunner & { dribbling: number };
  /** Outfield opponents (the keeper is not in the way of the box). */
  opponents: BoxEntryRunner[];
  goal: Point;
  direction: -1 | 1;
}): { openness: number; entry: Point | null } {
  const balance = BOX_ENTRY_BALANCE;
  const { carrier, direction } = input;
  const from = carrier.position;
  const entry = getBoxEntryPoint(from, direction);
  if (!entry || metersBetween(from, input.goal) > balance.maxGoalMeters) {
    return { openness: 0, entry: null };
  }
  return {
    openness: getPathOpenness({
      carrier,
      opponents: input.opponents,
      target: entry,
      corridorHalfMeters: balance.corridorHalfMeters,
    }),
    entry,
  };
}

/** VC1: the free ground on the way to `target`, 0–1 (also the way to the byline, 25.58 AF6). */
export function getPathOpenness(input: {
  carrier: BoxEntryRunner & { dribbling: number };
  opponents: BoxEntryRunner[];
  target: Point;
  corridorHalfMeters: number;
}): number {
  const balance = BOX_ENTRY_BALANCE;
  const { carrier, target } = input;
  const from = carrier.position;
  const length = metersBetween(from, target);
  const along = {
    x: ((target.x - from.x) * X_METERS) / Math.max(0.01, length),
    y: ((target.y - from.y) * Y_METERS) / Math.max(0.01, length),
  };
  const withBall =
    runSpeed(carrier) * (0.8 + 0.12 * (clamp(carrier.dribbling, 0, 100) / 100));
  let free = Infinity;
  let caught = false;
  for (const opponent of input.opponents) {
    const dx = (opponent.position.x - from.x) * X_METERS;
    const dy = (opponent.position.y - from.y) * Y_METERS;
    const ahead = dx * along.x + dy * along.y;
    const aside = Math.abs(dx * along.y - dy * along.x);
    if (ahead < -balance.behindMeters) {
      const closing = runSpeed(opponent) - withBall;
      if (closing > 0 && Math.hypot(dx, dy) - 1 < (closing * length) / withBall) caught = true;
      continue;
    }
    if (ahead > length + balance.beyondEntryMeters) continue;
    const step = ((runSpeed(opponent) * Math.max(0, ahead)) / withBall) * balance.frontStepShare;
    if (aside - step <= input.corridorHalfMeters) free = Math.min(free, Math.max(0, ahead));
  }
  const open = clamp(
    (free - balance.closedMeters) / (balance.openMeters - balance.closedMeters),
    0,
    1,
  );
  return open * (caught ? balance.caughtShare : 1);
}

/** VC2: chance that he goes on into the box rather than shooting from where he is. */
export function getBoxEntryChance(input: {
  openness: number;
  /** 0–100. */
  attackAwareness: number;
  dribbling: number;
  /** 0–1. */
  longShotQuality: number;
  /** Personality: 1 is neutral. */
  shootBias?: number;
}): number {
  const balance = BOX_ENTRY_BALANCE;
  const share = clamp(
    balance.baseShare +
      (balance.awareness * (input.attackAwareness - 70)) / 100 +
      (balance.dribbling * (input.dribbling - 70)) / 100 -
      balance.longShot * (input.longShotQuality - 0.7) -
      balance.shootBias * ((input.shootBias ?? 1) - 1),
    balance.minShare,
    balance.maxShare,
  );
  return clamp(input.openness, 0, 1) * share;
}
