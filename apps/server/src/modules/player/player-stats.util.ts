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
