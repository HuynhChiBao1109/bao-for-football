/**
 * logic.md 25.45: defenders who move together. Two men on a winger (DM1), the
 * presser who closes on the line of a pass (DM2), the man behind him (DM3),
 * the back line stepping up as one (DM4) and the hunt right after the ball is
 * lost (DM5).
 *
 * Everything here is a chance from stats, tactics and legs, never an on/off
 * rule. This module only knows points and numbers; the defensive AI decides
 * who is asked and rolls the chance (seeded, one roll per short window).
 */
export type PairPoint = { x: number; y: number };

export const DEFENSIVE_PAIR_BALANCE = Object.freeze({
  /** One decision holds for this many frames, so nobody dithers. */
  windowTicks: 6,
  /** DM1–DM2: share of the carrier's movement this beat that he reads. */
  aimReadBase: 0.4,
  aimReadAwareness: 0.6,

  /** DM1: the ball is this far from the middle and this near to goal (units). */
  doubleWideOffset: 21,
  doubleMaxDepth: 62,
  /** DM1: how far away the second man may come from (units). */
  doubleReach: 30,
  /** DM1: the winger of that flank is asked first, the holding midfielder last (units). */
  doubleWingerCost: -3,
  doubleHolderCost: 2.5,
  /** DM1: the man already closing the ball down keeps the job (units). */
  doubleKeepCost: -3,
  /** DM1: a centre back comes across from this near, to a winger at most this far in front of the line (units). */
  doubleCentreBackReach: 13,
  doubleCentreBackDepth: 4,
  doubleBase: 0.35,
  doublePressing: 0.4,
  doubleWork: 0.25,
  doubleAwareness: 0.15,
  /** DM1: he closes the way inside: this far infield and goal-side of the winger (units). */
  doubleInfield: 2.8,
  doubleGoalSide: 2.2,

  /**
   * logic.md 25.59 RP6: on the flank the man behind the presser stands this
   * close (units; elsewhere `coverDistance`), so he is the second man there.
   */
  flankCoverDistance: 3.3,

  /** DM2: chance to close on the line of a pass. */
  shadowBase: 0.5,
  shadowAwareness: 0.5,
  /** DM2: passes this long (units) that do not go back are worth shutting. */
  shadowMaxPass: 30,
  shadowMinForward: -2,
  /** DM2: he bends his run by at most this much to get on the line (degrees). */
  shadowMaxTurn: 75,
  /** DM2: how much the danger of the pass weighs against how near its line is. */
  shadowDangerWeight: 0.8,
  /** DM2: standoff on the line: a share of how far out he is while he comes in. */
  shadowGapShare: 0.55,
  shadowMinStandoff: 1.6,
  shadowMaxStandoff: 4,

  /** DM3: chance that the covering player sets off at once, also while the pass travels. */
  coverBase: 0.45,
  coverAwareness: 0.35,
  coverWork: 0.3,
  /** DM3: cost per unit that a candidate's own spot is away from the covering spot. */
  coverShortfall: 0.6,
  /** DM3: cost (units) for a man the ball has already passed. */
  coverBeatenCost: 4,
  /** DM3: the man already covering keeps the job unless another is this much nearer (units). */
  coverKeepCost: -4,
  /** DM3: cost (units) for a back to slide across behind a neighbour who stepped out. */
  coverNeighbourCost: 2.5,
  /** DM3: …unless an opponent is this near to him (units). */
  coverOwnManDistance: 8,
  /** DM3: cost (units) for the holding midfielder during a counter-attack. */
  coverHolderCost: 8,

  /** DM4: chance per cue that the line steps up together. */
  trapBase: 0.1,
  trapDefensiveLine: 0.45,
  trapAwareness: 0.3,
  trapMax: 0.75,
  /** DM4: how far (units), and only with the ball this far from goal. */
  trapStep: 5,
  trapMinBallDepth: 34,
  /** DM4: a ball played back at least this far, or square over at least this much (units). */
  trapBackPass: 3,
  trapSquarePass: 18,
  /** DM4: no call with a forward already running at goal this near the line (units). */
  trapRunnerMargin: 3,
  /** DM4: chance that one defender does not hear the call and plays them onside. */
  trapLateBase: 0.2,
  trapLateAwareness: -0.16,
  trapLateMin: 0.03,

  /** DM5: frames after losing the ball in which the nearest man hunts it. */
  huntTicks: 6,
  huntBase: 0.4,
  huntCounterPress: 0.25,
  huntWork: 0.25,
  huntStamina: 0.2,
  /** DM5: how much a back's place in the line still weighs against being the nearest (0–1). */
  huntRoleShare: 0.2,
  /** DM5: this many others step into the lanes near the ball. */
  huntLaneBlockers: 2,
  /** DM5: chance of the team's call to shut the lanes. */
  huntLaneBase: 0.3,
  huntLaneCounterPress: 0.35,
  huntLaneAwareness: 0.35,
  huntLaneReach: 14,
  huntLaneMaxPass: 26,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);

/** All inputs 0–1. */
export type PairQuality = { awareness: number; work: number; stamina: number };

/** Tired legs: 1 when fresh, 0.45 when empty. */
function getLegs(stamina: number) {
  return 0.45 + 0.55 * clamp01(stamina / 0.7);
}

/** DM1: chance that he helps his team-mate against the winger. */
export function getDoubleTeamChance(input: PairQuality & { pressing: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(
    (balance.doubleBase +
      balance.doublePressing * clamp01(input.pressing) +
      balance.doubleWork * clamp01(input.work) +
      balance.doubleAwareness * clamp01(input.awareness)) *
      getLegs(input.stamina),
    0.05,
    0.92,
  );
}

/** DM1: infield of the winger, so that he and the presser shut both ways. */
export function getDoubleTeamTarget(input: { carrier: PairPoint; ownGoalY: number }): PairPoint {
  const balance = DEFENSIVE_PAIR_BALANCE;
  const infield = input.carrier.x < 50 ? 1 : -1;
  const goalward = input.ownGoalY > input.carrier.y ? 1 : -1;
  return {
    x: clamp(input.carrier.x + infield * balance.doubleInfield, 3, 97),
    y: clamp(input.carrier.y + goalward * balance.doubleGoalSide, 3, 97),
  };
}

/** DM2: chance that the presser thinks of the pass behind him as well. */
export function getCoverShadowChance(input: { awareness: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(balance.shadowBase + balance.shadowAwareness * clamp01(input.awareness), 0.1, 0.95);
}

/**
 * DM2: the spot on the line of the pass worth shutting: a dangerous one that
 * he can get onto without running round the carrier. Null when there is none.
 */
export function getCoverShadowTarget(input: {
  carrier: PairPoint;
  presser: PairPoint;
  ownGoal: PairPoint;
  /** The carrier's team-mates and how dangerous they are (0–1). */
  options: Array<PairPoint & { id: number; danger: number }>;
}): { target: PairPoint; receiverId: number } | null {
  const balance = DEFENSIVE_PAIR_BALANCE;
  const { carrier, presser } = input;
  const goalward = input.ownGoal.y > carrier.y ? 1 : -1;
  const angleOf = (point: PairPoint) =>
    Math.atan2((point.y - carrier.y) * 1.05, (point.x - carrier.x) * 0.68);
  const gap = Math.hypot(presser.x - carrier.x, presser.y - carrier.y);
  if (gap < 0.3) return null;
  const from = angleOf(presser);
  const maximum = (balance.shadowMaxTurn * Math.PI) / 180;
  const best = input.options
    .map((option) => {
      const raw = Math.abs(angleOf(option) - from);
      const turn = Math.min(raw, 2 * Math.PI - raw);
      const length = Math.hypot(option.x - carrier.x, option.y - carrier.y);
      return { option, turn, length, forward: (option.y - carrier.y) * goalward };
    })
    .filter(
      (item) =>
        item.length > 4 &&
        item.length <= balance.shadowMaxPass &&
        item.forward >= balance.shadowMinForward &&
        item.turn <= maximum,
    )
    .map((item) => ({ ...item, value: item.option.danger * balance.shadowDangerWeight + 1 - item.turn / maximum }))
    .sort((left, right) => right.value - left.value || left.turn - right.turn)[0];
  if (!best) return null;
  // How far out along the pass he stands now; he comes in from there.
  const along = gap * Math.max(0, Math.cos(best.turn));
  const standoff = clamp(
    along * balance.shadowGapShare,
    balance.shadowMinStandoff,
    balance.shadowMaxStandoff,
  );
  return {
    target: {
      x: clamp(carrier.x + ((best.option.x - carrier.x) / best.length) * standoff, 2, 98),
      y: clamp(carrier.y + ((best.option.y - carrier.y) / best.length) * standoff, 2, 98),
    },
    receiverId: best.option.id,
  };
}

/** DM3: chance that the covering player sets off at once. */
export function getCoverRunChance(input: PairQuality) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(
    (balance.coverBase +
      balance.coverAwareness * clamp01(input.awareness) +
      balance.coverWork * clamp01(input.work)) *
      getLegs(input.stamina),
    0.1,
    0.95,
  );
}

/** DM4: chance that the line answers this cue. `defensiveLine` is the coach's line height. */
export function getOffsideTrapChance(input: { defensiveLine: number; lineAwareness: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(
    balance.trapBase +
      balance.trapDefensiveLine * clamp01(input.defensiveLine) +
      balance.trapAwareness * (clamp01(input.lineAwareness) - 0.4),
    0,
    balance.trapMax,
  );
}

/** DM4: chance that this defender stays behind when the others step up. */
export function getTrapLateChance(input: { awareness: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return Math.max(
    balance.trapLateMin,
    balance.trapLateBase + balance.trapLateAwareness * clamp01(input.awareness),
  );
}

/**
 * DM4: is this the moment? The ball goes back or square over a distance, or
 * the carrier is shut down. A free carrier who can play it behind is not one.
 */
export function isOffsideTrapCue(input: {
  ballDepth: number;
  isPassInFlight: boolean;
  /** Units this pass goes away from the defended goal (negative = towards it). */
  passAway: number;
  passAcross: number;
  isBallClosed: boolean;
}) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  if (input.ballDepth < balance.trapMinBallDepth) return false;
  if (input.isPassInFlight) {
    return (
      input.passAway >= balance.trapBackPass ||
      (Math.abs(input.passAcross) >= balance.trapSquarePass && input.passAway >= -2)
    );
  }
  return input.isBallClosed;
}

/** DM5: chance that he goes after the ball the moment it is lost. */
export function getHuntChance(input: PairQuality & { counterPress: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(
    balance.huntBase +
      balance.huntCounterPress * clamp01(input.counterPress) +
      balance.huntWork * clamp01(input.work) +
      balance.huntStamina * clamp01(input.stamina),
    0.1,
    0.95,
  );
}

/** DM5: chance that the team shuts the next passes while one man hunts the ball. */
export function getLaneCallChance(input: { counterPress: number; teamAwareness: number }) {
  const balance = DEFENSIVE_PAIR_BALANCE;
  return clamp(
    balance.huntLaneBase +
      balance.huntLaneCounterPress * clamp01(input.counterPress) +
      balance.huntLaneAwareness * clamp01(input.teamAwareness),
    0.1,
    0.95,
  );
}
