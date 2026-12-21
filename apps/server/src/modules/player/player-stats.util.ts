/**
 * Stats that older players may not have yet (logic.md 5.0).
 *
 * `heading`, `jumping`, `kickingPower`, `attackAwareness` and `defenseAwareness` live in
 * nullable columns: rows created before
 * these stats existed keep NULL, and every reader derives the value from stats that all
 * players have. Read them through the `resolve*` helpers, never the raw columns.
 */

type Height = { height: number | null | undefined };

export type HeadingSource = Height & { finish: number; balance: number };
export type JumpingSource = Height & { acceleration: number; balance: number };
export type KickingPowerSource = { finish: number; loftedPass: number; balance: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toStat(value: number): number {
  return Math.round(clamp(value, 1, 99));
}

/** Height factor: 175 cm = 50, +2.2 per cm, kept within 30..99 (missing height = 180 cm). */
export function heightFactor(height: number | null | undefined): number {
  return clamp(50 + (Number(height ?? 180) - 175) * 2.2, 30, 99);
}

export function deriveHeading({ finish, balance, height }: HeadingSource): number {
  return toStat(Number(finish) * 0.4 + Number(balance) * 0.25 + heightFactor(height) * 0.35);
}

export function deriveJumping({ acceleration, balance, height }: JumpingSource): number {
  return toStat(Number(acceleration) * 0.45 + Number(balance) * 0.25 + heightFactor(height) * 0.3);
}

export function deriveKickingPower({ finish, loftedPass, balance }: KickingPowerSource): number {
  return toStat(Number(finish) * 0.45 + Number(loftedPass) * 0.35 + Number(balance) * 0.2);
}

export function resolveHeading(player: HeadingSource & { heading?: number | null }): number {
  return player.heading ?? deriveHeading(player);
}

export function resolveJumping(player: JumpingSource & { jumping?: number | null }): number {
  return player.jumping ?? deriveJumping(player);
}

export function resolveKickingPower(
  player: KickingPowerSource & { kickingPower?: number | null },
): number {
  return player.kickingPower ?? deriveKickingPower(player);
}

/** logic.md 5.0 / 25.27: reading the game when his own team has the ball. */
export type AttackAwarenessSource = {
  vision: number;
  finish: number;
  dribbling: number;
  acceleration: number;
};
/** logic.md 5.0 / 25.27: reading the game when the opponents have the ball. */
export type DefenseAwarenessSource = { tackle: number; vision: number; balance: number };

export function deriveAttackAwareness({
  vision,
  finish,
  dribbling,
  acceleration,
}: AttackAwarenessSource): number {
  return toStat(
    Number(vision) * 0.45 + Number(finish) * 0.25 + Number(dribbling) * 0.15 + Number(acceleration) * 0.15,
  );
}

export function deriveDefenseAwareness({ tackle, vision, balance }: DefenseAwarenessSource): number {
  return toStat(Number(tackle) * 0.55 + Number(vision) * 0.25 + Number(balance) * 0.2);
}

export function resolveAttackAwareness(
  player: AttackAwarenessSource & { attackAwareness?: number | null },
): number {
  return player.attackAwareness ?? deriveAttackAwareness(player);
}

export function resolveDefenseAwareness(
  player: DefenseAwarenessSource & { defenseAwareness?: number | null },
): number {
  return player.defenseAwareness ?? deriveDefenseAwareness(player);
}

// ─── Feet and age (logic.md 5.0, 25.38) ─────────────────────────────────────

export type PreferredFoot = "left" | "right";

/** logic.md 25.38: weak-foot levels 1–5 and their names (shown on the card). */
export const WEAK_FOOT_LEVEL_NAMES: Readonly<Record<number, string>> = Object.freeze({
  1: "Một chân",
  2: "Yếu",
  3: "Trung bình",
  4: "Khá",
  5: "Hai chân",
});

export type FootSource = {
  id?: number | null;
  positions?: Array<{ position?: string | null }> | null;
  dribbling?: number | null;
  lowPass?: number | null;
};

/** Stable 0..1 value per player id (no randomness: the same player always gets the same). */
function idHash(id: number | null | undefined, salt: number): number {
  const value = Math.imul((Number(id ?? 0) + salt) | 0, 2654435761) >>> 0;
  return (value % 10_000) / 10_000;
}

/**
 * WF6 fallback, the same rule the engine always used: a main position starting
 * with L is left-footed, with R right-footed, otherwise the id decides.
 */
export function derivePreferredFoot(player: FootSource): PreferredFoot {
  const position = String(player.positions?.[0]?.position ?? "").toUpperCase();
  if (position.startsWith("L")) return "left";
  if (position.startsWith("R")) return "right";
  return Number(player.id ?? 0) % 2 === 0 ? "left" : "right";
}

/** WF6: technique plus a fixed per-player spread decides the weak-foot level. */
export function deriveWeakFoot(player: FootSource): number {
  const technique = (Number(player.dribbling ?? 70) + Number(player.lowPass ?? 70)) / 2;
  const score = technique + (idHash(player.id, 17) - 0.5) * 24;
  if (score < 58) return 1;
  if (score < 68) return 2;
  if (score < 80) return 3;
  if (score < 90) return 4;
  return 5;
}

/** Display only (logic.md 5.0): never used by the engine, OVR or EXP. */
export function deriveAge(player: { id?: number | null }): number {
  return 18 + (Math.imul(Number(player.id ?? 0) | 0, 7919) >>> 0) % 16;
}

export function resolvePreferredFoot(
  player: FootSource & { preferredFoot?: string | null },
): PreferredFoot {
  const stored = String(player.preferredFoot ?? "").toLowerCase();
  return stored === "left" || stored === "right" ? stored : derivePreferredFoot(player);
}

export function resolveWeakFoot(player: FootSource & { weakFoot?: number | null }): number {
  const stored = Number(player.weakFoot);
  return Number.isFinite(stored) && stored >= 1 && stored <= 5
    ? Math.round(stored)
    : deriveWeakFoot(player);
}

export function resolveAge(player: { id?: number | null; age?: number | null }): number {
  const stored = Number(player.age);
  return Number.isFinite(stored) && stored > 0 ? Math.round(stored) : deriveAge(player);
}
