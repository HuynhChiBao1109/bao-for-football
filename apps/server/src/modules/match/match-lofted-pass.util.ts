/**
 * Accuracy and first touch of lofted passes (logic.md 25.21, LP1–LP5).
 *
 * LP1: where a lofted ball comes down is a normal spread around the aim that
 * grows with distance and shrinks with the passer's skill. LP3: a dropping
 * ball is controlled with a chance, not automatically. LP5: the passing AI
 * prices both. Everything is in pitch units (x 0.68 m, y 1.05 m per unit)
 * unless the name says metres.
 */

export type LoftedPoint = { x: number; y: number };

export const LOFTED_PASS_MODEL = Object.freeze({
  /** LP1: sigma along the ball's line, metres per metre of pass. */
  spreadPerMeter: 0.07,
  crossSpreadPerMeter: 0.08,
  lateralShare: 0.6,
  /** Skill factor = skillBase − skill / 100, kept in this range. */
  skillBase: 1.55,
  minSkillFactor: 0.5,
  maxSkillFactor: 1.3,
  pressureFactor: 0.7,
  weakFootFactor: 0.25,
  runningFactor: 0.25,
  /** Passer speed (pitch units / s) at which the running factor is full. */
  runningSpeed: 7,
  /** LP3. */
  touchBase: 0.035,
  touchLength: 0.14,
  touchLengthFromMeters: 12,
  touchLengthFullMeters: 50,
  touchPressure: 0.12,
  touchSkill: 0.35,
  touchSkillPivot: 0.78,
  minTouchFail: 0.02,
  maxTouchFail: 0.4,
  /** LP5: how far (metres) the receiver can adjust, plus per second of flight. */
  adjustMeters: 3,
  adjustMetersPerSecond: 1,
  offTargetLossShare: 0.6,
  touchFailLossShare: 0.5,
  /** Ball speed of a lofted pass, pitch units per second (as the duel). */
  loftedPassSpeed: 24,
  /** LP1b: the aim stays this far inside x = 0 / 100 and y = 0 / 100 (pitch units). */
  aimMinX: 8,
  aimMinY: 7,
});

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function pitchMeters(left: LoftedPoint, right: LoftedPoint) {
  return Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);
}

export type LoftedSpreadInput = {
  from: LoftedPoint;
  to: LoftedPoint;
  passStyle: string;
  /** 0–100. */
  loftedPass: number;
  vision: number;
  /** 0–1: how closely the passer is pressed. */
  pressure: number;
  /**
   * 0–1: share of the pass played across to the weak-foot side; logic.md 25.38
   * WF4 scales it by the weak-foot level (up to 1.6 for a one-footed passer).
   */
  weakFoot: number;
  /** Passer speed, pitch units per second. */
  passerSpeed: number;
  /** logic.md 8.5 AC3: share of the spread kept (Arc Cross); 1 when absent. */
  spreadShare?: number;
};

/** LP1: sigma of the landing error along the ball's line and across it, metres. */
export function getLoftedLandingSpread(input: LoftedSpreadInput) {
  const model = LOFTED_PASS_MODEL;
  const lengthMeters = pitchMeters(input.from, input.to);
  const skill = input.loftedPass * 0.65 + input.vision * 0.35;
  const skillFactor = clamp(
    model.skillBase - skill / 100,
    model.minSkillFactor,
    model.maxSkillFactor,
  );
  const along =
    lengthMeters *
    (input.passStyle === "cross" ? model.crossSpreadPerMeter : model.spreadPerMeter) *
    skillFactor *
    (1 + model.pressureFactor * clamp(input.pressure, 0, 1)) *
    (1 + model.weakFootFactor * clamp(input.weakFoot, 0, 1.6)) *
    (1 + model.runningFactor * clamp(input.passerSpeed / model.runningSpeed, 0, 1)) *
    clamp(input.spreadShare ?? 1, 0, 1);
  return { along, lateral: along * model.lateralShare, lengthMeters };
}

/** 0–1: how much of the pass goes across the body to the weak-foot side. */
export function getWeakFootShare(input: {
  from: LoftedPoint;
  to: LoftedPoint;
  preferredFoot: "left" | "right";
  /** -1: attacking toward y = 0 (his right is +x), 1: toward y = 100 (his right is -x). */
  attackDirection: -1 | 1;
}) {
  const dx = input.to.x - input.from.x;
  const length = Math.hypot(dx, input.to.y - input.from.y);
  if (length < 0.5) return 0;
  const towardRight = input.attackDirection === -1 ? dx : -dx;
  const towardWeak = input.preferredFoot === "right" ? -towardRight : towardRight;
  return clamp(towardWeak / length, 0, 1);
}

/** Standard normal draw from a seeded uniform random. */
function normal(random: () => number) {
  const u = Math.max(1e-9, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** LP1b: a lofted ball is aimed a few metres inside the lines. */
export function getLoftedAim(to: LoftedPoint): LoftedPoint {
  const model = LOFTED_PASS_MODEL;
  return {
    x: clamp(to.x, model.aimMinX, 100 - model.aimMinX),
    y: clamp(to.y, model.aimMinY, 100 - model.aimMinY),
  };
}

/** LP1: samples where the ball really comes down. */
export function sampleLoftedLanding(
  input: LoftedSpreadInput,
  random: () => number,
): { point: LoftedPoint; errorMeters: number } {
  const aim = getLoftedAim(input.to);
  const spread = getLoftedLandingSpread({ ...input, to: aim });
  const dxMeters = (aim.x - input.from.x) * 0.68;
  const dyMeters = (aim.y - input.from.y) * 1.05;
  const length = Math.max(0.5, Math.hypot(dxMeters, dyMeters));
  const along = { x: dxMeters / length, y: dyMeters / length };
  const across = { x: -along.y, y: along.x };
  const alongError = normal(random) * spread.along;
  const acrossError = normal(random) * spread.lateral;
  const offsetMeters = {
    x: along.x * alongError + across.x * acrossError,
    y: along.y * alongError + across.y * acrossError,
  };
  return {
    point: {
      x: clamp(aim.x + offsetMeters.x / 0.68, 2, 98),
      y: clamp(aim.y + offsetMeters.y / 1.05, 2, 98),
    },
    errorMeters: Math.hypot(offsetMeters.x, offsetMeters.y),
  };
}

/** LP5: chance the ball comes down out of the receiver's reach. */
export function estimateLoftedOffTargetChance(input: LoftedSpreadInput) {
  const model = LOFTED_PASS_MODEL;
  const spread = getLoftedLandingSpread(input);
  // A pitch unit is ~0.9 m on average, so 24 units/s is ~21.6 m/s.
  const flightSeconds = spread.lengthMeters / (model.loftedPassSpeed * 0.9);
  const reach = model.adjustMeters + model.adjustMetersPerSecond * flightSeconds;
  // Rayleigh tail with an effective sigma between the two axes.
  const sigma = Math.max(0.05, Math.sqrt((spread.along ** 2 + spread.lateral ** 2) / 2));
  return Math.exp(-(reach * reach) / (2 * sigma * sigma));
}

export type DroppingBallTouchInput = {
  passLengthMeters: number;
  /** 0–1: how closely the receiver is pressed when the ball drops. */
  pressure: number;
  /** 0–100. */
  dribbling: number;
  lowPass: number;
  balance: number;
  heading: number;
};

/** LP3: chance the first touch on a dropping ball runs away from him. */
export function getDroppingBallTouchFailChance(input: DroppingBallTouchInput) {
  const model = LOFTED_PASS_MODEL;
  const length = clamp(
    (input.passLengthMeters - model.touchLengthFromMeters) /
      (model.touchLengthFullMeters - model.touchLengthFromMeters),
    0,
    1,
  );
  const control =
    (input.dribbling * 0.45 + input.lowPass * 0.2 + input.balance * 0.15 + input.heading * 0.2) /
    100;
  return clamp(
    model.touchBase +
      model.touchLength * length +
      model.touchPressure * clamp(input.pressure, 0, 1) +
      model.touchSkill * (model.touchSkillPivot - control),
    model.minTouchFail,
    model.maxTouchFail,
  );
}

/** LP5: the delivery chance the AI sees for a lofted pass, before the duel. */
export function estimateLoftedDeliveryLoss(input: {
  spread: LoftedSpreadInput;
  touch: DroppingBallTouchInput;
}) {
  const model = LOFTED_PASS_MODEL;
  const offTarget = estimateLoftedOffTargetChance(input.spread);
  const touchFail = getDroppingBallTouchFailChance(input.touch);
  return 1 - (1 - offTarget * model.offTargetLossShare) * (1 - touchFail * model.touchFailLossShare);
}
