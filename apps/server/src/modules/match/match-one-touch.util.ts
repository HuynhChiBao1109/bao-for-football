/**
 * The one-touch pass (logic.md 25.58 AF4): a team-mate free and near, the ball
 * is moved on without a controlling touch. Measured before: 1 of these a match.
 * How often is a chance from technique and vision; a man with a clear run ahead
 * of him takes the ball with him instead (25.35 DR1).
 *
 * Pure rules: no state, no Math.random.
 */
import { metersBetween, PITCH } from "./match-pitch.util";
import { getLaneClearance } from "./match-midfield.util";

type Point = { x: number; y: number };

export const ONE_TOUCH_BALANCE = Object.freeze({
  /** AF4: a team-mate between these distances (m) is near enough to find without looking up. */
  minMeters: 5,
  maxMeters: 18,
  /** AF4: an opponent this close to him (m) and he is not free; this far and he is. */
  markedMeters: 3,
  freeMeters: 7,
  /** AF4: an opponent this close to the line of the pass (units) closes it. */
  laneUnits: 3,
  laneOpenUnits: 7,
  /** AF4: chance on top of the usual one (N40–N42), full for a free man and good feet. */
  chance: 0.16,
  /** AF4: nearer the goal than this (m) a shot comes first: nothing at `goalNone`, all from `goalFull`. */
  goalNoneMeters: 17,
  goalFullMeters: 24,
  /** AF4: share of it left with open ground to run into. */
  openRunShare: 0.3,
  openRunMeters: 12,
  openRunHalfWidthMeters: 6,
  /** AF4: points for the one-touch pass to that man over the same pass after a touch. */
  passBonus: 7,
});

/** AF4: how free and how near the man is, 0–1. */
export function getOneTouchMateShare(input: {
  from: Point;
  mate: Point;
  opponents: Point[];
}): number {
  const balance = ONE_TOUCH_BALANCE;
  const meters = metersBetween(input.from, input.mate);
  if (meters < balance.minMeters || meters > balance.maxMeters) return 0;
  const nearest = Math.min(99, ...input.opponents.map((point) => metersBetween(point, input.mate)));
  const free = clamp01(
    (nearest - balance.markedMeters) / (balance.freeMeters - balance.markedMeters),
  );
  if (free <= 0) return 0;
  const lane = clamp01(
    (getLaneClearance(input.from, input.mate, input.opponents) - balance.laneUnits) /
      (balance.laneOpenUnits - balance.laneUnits),
  );
  return free * lane;
}

/** AF4: 0–1, near goal he looks for the shot before the one-touch pass. */
export function getOneTouchGoalShare(goalMeters: number) {
  const balance = ONE_TOUCH_BALANCE;
  return clamp01(
    (goalMeters - balance.goalNoneMeters) / (balance.goalFullMeters - balance.goalNoneMeters),
  );
}

/** AF4: technique and vision: who can play it without a touch. */
export function getOneTouchSkill(input: { lowPass: number; dribbling: number; vision: number }) {
  const rating = input.lowPass * 0.45 + input.dribbling * 0.25 + input.vision * 0.3;
  return clamp01((rating - 40) / 50);
}

/** AF4: what a free man nearby adds to the chance of playing it first time. */
export function getOneTouchChanceBonus(input: {
  mateShare: number;
  skill: number;
  hasOpenRun: boolean;
}) {
  const balance = ONE_TOUCH_BALANCE;
  return (
    balance.chance *
    clamp01(input.mateShare) *
    (0.35 + 0.65 * clamp01(input.skill)) *
    (input.hasOpenRun ? balance.openRunShare : 1)
  );
}

/** AF4: nobody in the corridor ahead (the corridor of 25.35 DR1). */
export function hasOpenRun(from: Point, opponents: Point[], direction: number) {
  const balance = ONE_TOUCH_BALANCE;
  return !opponents.some((point) => {
    const ahead = ((point.y - from.y) * direction * PITCH.lengthMeters) / PITCH.coordinateMax;
    const aside = (Math.abs(point.x - from.x) * PITCH.widthMeters) / PITCH.coordinateMax;
    return (
      ahead > 0 && ahead <= balance.openRunMeters && aside <= balance.openRunHalfWidthMeters
    );
  });
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
