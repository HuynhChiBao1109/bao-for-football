/**
 * logic.md 25.63 JR1: how high a man gets to a ball in the air: his jump
 * (0–100) and how tall he is. The height was on the card and in the database
 * but never reached a match.
 */
export const JUMP_REACH_BALANCE = Object.freeze({
  /** A man this tall (cm) gets as high as his jump says; also when it is unknown. */
  referenceCm: 180,
  /** Points of jump for every centimetre above or below it. */
  pointsPerCm: 1,
  min: 1,
  max: 125,
});

export function getJumpReach(player: {
  jumping: number;
  /** In centimetres. */
  height?: number | null;
}): number {
  const balance = JUMP_REACH_BALANCE;
  const height = Number(player.height ?? balance.referenceCm);
  const extra = height > 0 ? (height - balance.referenceCm) * balance.pointsPerCm : 0;
  return Math.max(balance.min, Math.min(balance.max, player.jumping + extra));
}
