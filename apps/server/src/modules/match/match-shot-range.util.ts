/**
 * The one shooting-range table (plan.md 1.3), in metres to the goal centre.
 *
 * It replaces the coordinate-unit ranges of the attacking AI and the separate
 * metre ranges of the shot resolver. A player can shoot from up to his role
 * range plus up to 4 m for long-shot ability, plus 3 m with a power-shot skill.
 * Centre backs only shoot from close range (set-piece rebounds, scrambles).
 */

export type ShotRangeRole = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST" | "SS";

export const SHOT_RANGE_BY_ROLE_M: Readonly<Record<ShotRangeRole, number>> = Object.freeze({
  GK: 0,
  CB: 11,
  FB: 16,
  // R2: a holding midfielder still hits the odd second ball from 20 m.
  DM: 19,
  CM: 20,
  AM: 23,
  W: 22,
  SS: 25,
  ST: 26,
});

export const SHOT_RANGE_BALANCE = Object.freeze({
  /** Long-shot rating from which the bonus starts, and the rating giving the full bonus. */
  longShotBonusFrom: 60,
  longShotBonusFull: 100,
  maxLongShotBonusMeters: 4,
  powerShotSkillBonusMeters: 3,
});

export function toShotRangeRole(role: string | null | undefined): ShotRangeRole {
  const value = String(role ?? "").toUpperCase();
  if (value.includes("GK")) return "GK";
  if (value.includes("CB")) return "CB";
  if (value.includes("LB") || value.includes("RB") || value.includes("WB") || value === "FB") {
    return "FB";
  }
  if (value.includes("CDM") || value === "DM") return "DM";
  if (value.includes("CAM") || value === "AM") return "AM";
  if (value.includes("LW") || value.includes("RW") || value === "W") return "W";
  if (value === "LM" || value === "RM") return "W";
  if (value.includes("SS")) return "SS";
  if (value.includes("ST") || value.includes("CF") || value.includes("FW")) return "ST";
  return "CM";
}

export function getShotRangeMeters(input: {
  role: string;
  /** 0–100 long-shot ability. */
  longShots: number;
  hasPowerShotSkill?: boolean;
}): number {
  const role = toShotRangeRole(input.role);
  const base = SHOT_RANGE_BY_ROLE_M[role];
  if (base <= 0) return 0;
  const balance = SHOT_RANGE_BALANCE;
  const longShotShare = Math.min(
    1,
    Math.max(
      0,
      (input.longShots - balance.longShotBonusFrom) /
        (balance.longShotBonusFull - balance.longShotBonusFrom),
    ),
  );
  return (
    base +
    longShotShare * balance.maxLongShotBonusMeters +
    (input.hasPowerShotSkill ? balance.powerShotSkillBonusMeters : 0)
  );
}
