/**
 * Keeping the ball when nothing is on (logic.md 25.58 AF1–AF2).
 *
 * Without room ahead the carrier used to force the same pass into traffic he
 * would play with room. A carrier who reads that nothing is on gives the risky
 * ball up for a safe one (AF1), and without a safe one he puts his body between
 * the ball and his man for a moment (AF2). A pass that makes a chance keeps its
 * worth, and so does a carry into open space (25.35 DR1). Keeping it is for
 * finding a way: the safe pass forward to a free man gains points.
 *
 * Pure rules: no state, no Math.random.
 */

export const BALL_KEEPING_BALANCE = Object.freeze({
  /** AF1: chance per decision that he sees there is nothing on... */
  readBase: 0.5,
  /** ...up to this much more with vision and composure... */
  readSkill: 0.6,
  /** ...and less with a man on him. */
  readPressure: 0.2,
  /** ...but more right after winning the ball without a counter on: first keep it. */
  readAfterRegain: 0.25,
  /** AF1: a pass at least this likely to arrive is safe and loses nothing... */
  safeDelivery: 0.86,
  /** ...and one this much less likely loses the full points. */
  riskSpan: 0.3,
  riskPoints: 45,
  /** AF1: a team-mate with this much room (units) is free, with this little he is not. */
  freeGapUnits: 9,
  markedGapUnits: 3,
  /** AF1: a pass that makes a chance of this xG keeps all its points. */
  chanceXg: 0.12,
  /** AF1: keeping it is for finding a way: a safe pass forward to a free man gains up to this. */
  forwardPoints: 18,
  /** AF1: full for a pass that gains this much ground (share of 38 units). */
  forwardProgress: 0.3,
  /** AF1: with no safe pass the risky one is half his only way out. */
  noOutletShare: 0.5,
  /** AF1: this chance to arrive makes a team-mate a safe outlet. */
  outletDelivery: 0.8,
  /** ...when nobody stands on him (units). */
  outletGapUnits: 4,
  /** AF1: a carry into a man this close (units) loses up to this many points. */
  blockedUnits: 7,
  blockedCarryPoints: 10,
  /** AF2: points for shielding the ball with a man close and no safe pass. */
  shieldPoints: 18,
  /** AF2: he does not stand on it for long: the share left for each frame he already has. */
  shieldRepeatShare: 0.35,
});

/** AF1: chance that he sees that nothing is on (0–1). */
export function getKeepBallReadChance(input: {
  vision: number;
  composure: number;
  closePressure: number;
  justWonBall?: boolean;
}) {
  const balance = BALL_KEEPING_BALANCE;
  const skill = clamp01((input.vision * 0.55 + input.composure * 0.45 - 40) / 50);
  return clamp01(
    balance.readBase +
      balance.readSkill * skill +
      (input.justWonBall ? balance.readAfterRegain : 0) -
      balance.readPressure * clamp01(input.closePressure),
  );
}

/** AF1: points a pass loses for the risk it takes when nothing is on. */
export function getRiskyPassPenalty(input: {
  deliveryChance: number;
  expectedChanceXg: number;
  isFinalThird: boolean;
  hasSafeOutlet: boolean;
}) {
  // Near goal somebody has to try something.
  if (input.isFinalThird) return 0;
  const balance = BALL_KEEPING_BALANCE;
  const risk = clamp01((balance.safeDelivery - input.deliveryChance) / balance.riskSpan);
  const worth = clamp01(input.expectedChanceXg / balance.chanceXg);
  return (
    balance.riskPoints *
    risk *
    (1 - worth) *
    (input.hasSafeOutlet ? 1 : balance.noOutletShare)
  );
}

/** AF1: points for the safe pass that gets his side further up. */
export function getSafeForwardBonus(input: {
  deliveryChance: number;
  receiverGap: number;
  progression: number;
}) {
  const balance = BALL_KEEPING_BALANCE;
  const safe = clamp01((input.deliveryChance - 0.7) / (balance.safeDelivery - 0.7));
  const free = clamp01(
    (input.receiverGap - balance.markedGapUnits) / (balance.freeGapUnits - balance.markedGapUnits),
  );
  return (
    balance.forwardPoints * safe * free * clamp01(input.progression / balance.forwardProgress)
  );
}

/** AF1: points a carry loses when a man stands in its way and a safe pass is on. */
export function getBlockedCarryPenalty(input: { blockerUnits: number; hasSafeOutlet: boolean }) {
  const balance = BALL_KEEPING_BALANCE;
  if (!input.hasSafeOutlet) return 0;
  return balance.blockedCarryPoints * clamp01(1 - input.blockerUnits / balance.blockedUnits);
}

/** AF2: points for shielding the ball: a strong, well-balanced player does it more. */
export function getShieldBonus(input: {
  closePressure: number;
  /** 0–100: balance and physical strength. */
  strength: number;
  hasSafeOutlet: boolean;
  /** He was already shielding in the last frame. */
  wasHolding: boolean;
}) {
  const balance = BALL_KEEPING_BALANCE;
  if (input.hasSafeOutlet) return 0;
  const marked = clamp01((input.closePressure - 0.1) / 0.3);
  return (
    balance.shieldPoints *
    marked *
    (0.4 + 0.9 * clamp01((input.strength - 45) / 45)) *
    (input.wasHolding ? balance.shieldRepeatShare : 1)
  );
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
