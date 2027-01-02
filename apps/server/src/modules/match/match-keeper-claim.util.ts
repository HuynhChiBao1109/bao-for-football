/**
 * The keeper coming for a ball (logic.md 25.21 A6 / G4 / G5, 25.33 WG2).
 *
 * One place for the numbers, so the engine that resolves the ball and the
 * attacking AI that prices the pass see the same keeper.
 */

export const KEEPER_CLAIM_BALANCE = Object.freeze({
  /** A6 / G4: high balls this close to the goal line and centre can be claimed. */
  maxDepth: 12,
  halfWidth: 13,
  baseChance: 0.34,
  /** Less likely the further he has to come and the more bodies are in the way. */
  depthPenalty: 0.28,
  crowdPenalty: 0.045,
  punchShare: 0.32,
});

export const KEEPER_SWEEP_BALANCE = Object.freeze({
  /** G5: balls behind the back line this close to goal are the keeper's. */
  maxDepth: 24,
  halfWidth: 27,
  handsDepth: 15.5,
  marginSeconds: 0.12,
  chance: 0.86,
});

/**
 * logic.md 25.65 TM1–TM2: how the keeper comes out. Measured before (54
 * matches): under high balls he ran at up to 8.9 m/s, to a through ball at
 * 10.7, and at 5.5–6.8 m/s to a ball that lay nearly still.
 */
export const KEEPER_RUN_BALANCE = Object.freeze({
  /** m/s from a standing start, over the whole way: base + per point of speed. */
  baseMps: 4,
  mpsPerSpeed: 0.016,
  /** TM1: he sees where it goes, then sets off (s), and his hands are out this far ahead (m). */
  reactSeconds: 0.2,
  handsMeters: 1.2,
  /** TM1: the pace of a ball along the ground (m/s). */
  groundBallMps: 18,
});

/** TM2: how fast a keeper comes off his line (m/s). */
export function getKeeperRunMps(speed: number): number {
  return KEEPER_RUN_BALANCE.baseMps + KEEPER_RUN_BALANCE.mpsPerSpeed * clamp(speed, 0, 100);
}

export type KeeperRun = { meters: number; seconds: number; speed: number };

/** TM1: can he be there when the ball is? A ball he cannot reach he leaves alone. */
export function canKeeperBeThere(run: KeeperRun): boolean {
  const balance = KEEPER_RUN_BALANCE;
  return (
    run.meters - balance.handsMeters <=
    getKeeperRunMps(run.speed) * Math.max(0, run.seconds - balance.reactSeconds)
  );
}

/** WG2: how much the passer is unsure who gets there first (s), for the AI's estimate. */
const SWEEP_READ_SECONDS = 0.5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A6 / G4: chance the keeper comes for a high ball landing here. 0 outside his
 * area. `reach` is 0–1 (gkReach · 0.6 + gkKeeping · 0.4), `travel` the units he
 * has to cover, `crowd` the other players within 6 units of the drop.
 */
export function getKeeperAerialClaimChance(input: {
  reach: number;
  travel: number;
  depth: number;
  lateral: number;
  crowd: number;
  /** TM1: the way he has to the drop and the time the ball gives him; absent: not asked. */
  run?: KeeperRun;
}): number {
  if (input.run && !canKeeperBeThere(input.run)) return 0;
  const balance = KEEPER_CLAIM_BALANCE;
  if (input.depth > balance.maxDepth || input.lateral > balance.halfWidth) return 0;
  return clamp(
    balance.baseChance +
      (input.reach - 0.7) * 0.5 -
      clamp(input.travel / 14, 0, 1) * balance.depthPenalty -
      Math.max(0, input.crowd - 1) * balance.crowdPenalty,
    0.02,
    0.5,
  );
}

/**
 * WG2: the AI's view of G5. The engine gives the ball to the keeper when he is
 * there `marginSeconds` before the receiver; the passer cannot time it that
 * finely, so the chance ramps over half a second around that margin.
 */
export function estimateKeeperSweepChance(input: {
  keeperSeconds: number;
  receiverSeconds: number;
  depth: number;
  lateral: number;
  /**
   * WG5: a high ball's time in the air. A receiver who is there before it drops
   * contests it instead (the claim and the aerial duel decide).
   */
  flightSeconds?: number;
}): number {
  const balance = KEEPER_SWEEP_BALANCE;
  if (input.depth > balance.maxDepth || input.lateral > balance.halfWidth) return 0;
  const lead =
    input.receiverSeconds -
    Math.max(input.keeperSeconds, input.flightSeconds ?? 0) -
    balance.marginSeconds;
  return balance.chance * clamp(0.5 + lead / SWEEP_READ_SECONDS, 0, 1);
}
