/**
 * Pitch geometry shared by every match module (plan.md 1.3 / 1.4).
 *
 * Coordinates are 0–100 on both axes: x across the pitch (100 = 68 m), y along
 * it (100 = 105 m). The playable area ends at y = 4 / 96 (the ball is out
 * beyond them), so the goal lines are there. Home attacks toward y = 4, away
 * toward y = 96.
 */

export type PitchSide = "home" | "away";
export type PitchPoint = { x: number; y: number };

export const PITCH = Object.freeze({
  coordinateMax: 100,
  widthMeters: 68,
  lengthMeters: 105,
  goalCenterX: 50,
  /** Goal line each side attacks. */
  attackingGoalLineY: Object.freeze({ home: 4, away: 96 }),
  /** Goal line each side defends. */
  ownGoalLineY: Object.freeze({ home: 96, away: 4 }),
});

export function attackingGoalCenter(side: PitchSide): PitchPoint {
  return { x: PITCH.goalCenterX, y: PITCH.attackingGoalLineY[side] };
}

export function ownGoalCenter(side: PitchSide): PitchPoint {
  return { x: PITCH.goalCenterX, y: PITCH.ownGoalLineY[side] };
}

export function metersBetween(from: PitchPoint, to: PitchPoint): number {
  const lateral = ((from.x - to.x) / PITCH.coordinateMax) * PITCH.widthMeters;
  const length = ((from.y - to.y) / PITCH.coordinateMax) * PITCH.lengthMeters;
  return Math.hypot(lateral, length);
}

/** Distance in metres from a point to the centre of the goal `side` attacks. */
export function distanceToGoalMeters(point: PitchPoint, attackingSide: PitchSide): number {
  return metersBetween(point, attackingGoalCenter(attackingSide));
}
