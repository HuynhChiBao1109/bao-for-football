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

/** logic.md 16.4: the penalty area: 16.5 m deep from the goal line, 40.32 m wide. */
export const PENALTY_AREA = Object.freeze({ depthMeters: 16.5, halfWidthMeters: 20.16 });

/** logic.md 16.4: the penalty spot, metres from the goal line (PitchSurface draws it there too). */
export const PENALTY_SPOT_METERS = 11;

/** The penalty spot `attackingSide` shoots from. */
export function penaltySpotOf(attackingSide: PitchSide): PitchPoint {
  const depth = (PENALTY_SPOT_METERS / PITCH.lengthMeters) * PITCH.coordinateMax;
  const goalLineY = PITCH.attackingGoalLineY[attackingSide];
  return { x: PITCH.goalCenterX, y: attackingSide === "home" ? goalLineY + depth : goalLineY - depth };
}

/**
 * logic.md 16.4: whether a point is in the penalty area `attackingSide`
 * attacks. The lines belong to it. The one definition for fouls, penalties and
 * every "in the box" rule.
 */
export function isInPenaltyArea(point: PitchPoint, attackingSide: PitchSide): boolean {
  const lateral = (Math.abs(point.x - PITCH.goalCenterX) / PITCH.coordinateMax) * PITCH.widthMeters;
  const depth =
    (Math.abs(point.y - PITCH.attackingGoalLineY[attackingSide]) / PITCH.coordinateMax) *
    PITCH.lengthMeters;
  return lateral <= PENALTY_AREA.halfWidthMeters + 1e-6 && depth <= PENALTY_AREA.depthMeters + 1e-6;
}

/** The penalty area `defendingSide` defends: a foul it commits there is a penalty. */
export function isInOwnPenaltyArea(defendingSide: PitchSide, point: PitchPoint): boolean {
  return isInPenaltyArea(point, defendingSide === "home" ? "away" : "home");
}

/** Distance in metres from a point to the centre of the goal `side` attacks. */
export function distanceToGoalMeters(point: PitchPoint, attackingSide: PitchSide): number {
  return metersBetween(point, attackingGoalCenter(attackingSide));
}
