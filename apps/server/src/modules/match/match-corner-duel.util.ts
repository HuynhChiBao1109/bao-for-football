/**
 * logic.md 30 BL7: who gets to a corner first and what the header is worth.
 * Pure: the caller supplies the two duel scores and the shot model's numbers.
 */

/**
 * Measured with the 30-match box probe of logic.md 30.1: the attack was first
 * to 80 % of corners and 25.7 % of corners were goals (real football: a shot
 * from about a quarter of corners, a goal from 3–4 %).
 */
export const CORNER_DUEL_BALANCE = Object.freeze({
  /** Chance the defence heads the corner away when the two duel scores are equal… */
  defenceFirstBase: 0.74,
  /** …less this per point the attacker's score is above the defender's (aerial rating, distance, the target man). */
  defenceFirstPerPoint: 0.008,
  defenceFirstMin: 0.3,
  defenceFirstMax: 0.9,
  /** A header on target scores this share as often as a first-time shot on target from the same spot… */
  headerShotShare: 0.4,
  /** …plus this share of the aerial edge and of the header-against-keeper edge… */
  headerEdgeShare: 0.35,
  /** …less this × the pressure of the nearest defender (0–1). */
  headerPressure: 0.04,
  headerGoalMin: 0.03,
  headerGoalMax: 0.4,
  /** logic.md 25.57 TC7: both get to it: with equal scores it drops loose this often… */
  spillBase: 0.14,
  /** …and never when one is this many points better. */
  spillPoints: 40,
});

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/**
 * BL7: chance that the nearest defender heads the corner away before the
 * attacker gets to it. A better header of the ball, nearer to where it drops,
 * wins it more often for either side; nobody always does.
 */
export function getCornerDefenceFirstChance(input: {
  attackerScore: number;
  defenderScore: number;
}): number {
  const balance = CORNER_DUEL_BALANCE;
  return clamp(
    balance.defenceFirstBase -
      balance.defenceFirstPerPoint * (input.attackerScore - input.defenderScore),
    balance.defenceFirstMin,
    balance.defenceFirstMax,
  );
}

/** TC7: chance that neither heads it cleanly and it drops between them: only a close duel. */
export function getCornerSpillChance(input: {
  attackerScore: number;
  defenderScore: number;
}): number {
  const balance = CORNER_DUEL_BALANCE;
  const gap = Math.abs(input.attackerScore - input.defenderScore);
  return balance.spillBase * clamp(1 - gap / balance.spillPoints, 0, 1);
}

/**
 * BL7: chance that a header on target from a corner is a goal. Anchored to
 * what the shot model gives a first-time shot on target from the same spot: a
 * header is harder to direct and has less pace.
 */
export function getCornerHeaderGoalChance(input: {
  /** The shot model's goal chance for an on-target first-time shot from there (0–1). */
  onTargetShotChance: number;
  /** How clearly the attacker won the duel (about −0.08…0.16). */
  aerialEdge: number;
  /** His heading against the keeper (about −0.04…0.14). */
  qualityEdge: number;
  /** 0–1: how tight the nearest defender is. */
  pressure: number;
}): number {
  const balance = CORNER_DUEL_BALANCE;
  return clamp(
    input.onTargetShotChance * balance.headerShotShare +
      balance.headerEdgeShare * (input.aerialEdge + input.qualityEdge) -
      balance.headerPressure * clamp(input.pressure, 0, 1),
    balance.headerGoalMin,
    balance.headerGoalMax,
  );
}
