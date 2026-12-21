/**
 * logic.md 25.38: preferred foot and weak-foot level (1–5).
 *
 * Every effect here is a chance or a multiplier (logic.md 0.2): which foot
 * strikes a shot is drawn per shot, the level only scales how much worse the
 * weak foot is. Headers are not foot strikes.
 */

export type StrikingFoot = "strong" | "weak";

/**
 * WF3 / WF5: per level, the aim-error and power multipliers and the AI's quality.
 * WF4 passError is kept mild and centred on level 3 (most passers are 3–4), so the
 * level spreads crossing quality without making lofted passes better on average.
 */
export const WEAK_FOOT_LEVELS: Readonly<
  Record<number, { name: string; error: number; power: number; quality: number; passError: number }>
> = Object.freeze({
  1: { name: "Một chân", error: 1.6, power: 0.8, quality: 0.4, passError: 1.3 },
  2: { name: "Yếu", error: 1.4, power: 0.86, quality: 0.55, passError: 1.15 },
  3: { name: "Trung bình", error: 1.25, power: 0.92, quality: 0.7, passError: 1 },
  4: { name: "Khá", error: 1.1, power: 0.97, quality: 0.85, passError: 0.9 },
  5: { name: "Hai chân", error: 1, power: 1, quality: 1, passError: 0.8 },
});

export const FOOT_BALANCE = Object.freeze({
  /** WF1: chance the shot has to be struck with the weak foot. */
  settledWeakShare: 0.14,
  pressureWeakShare: 0.2,
  firstTimeWeakShare: 0.2,
  directionWeakShare: 0.16,
  minWeakShare: 0.05,
  maxWeakShare: 0.85,
  /** WF2: shifting the ball onto the strong foot before the shot. */
  shiftBase: 0.2,
  shiftDribbling: 0.45,
  shiftComposure: 0.3,
  shiftPressure: 0.8,
  minShift: 0.05,
  maxShift: 0.9,
  /** WF2: after the shift, this share of the weak-foot chance is left. */
  shiftKeepsWeakShare: 0.3,
  /** Level used when a player has no value at all. */
  defaultLevel: 3,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function getWeakFootLevel(value: number | null | undefined): number {
  const level = Math.round(Number(value));
  return Number.isFinite(level) && level >= 1 && level <= 5 ? level : FOOT_BALANCE.defaultLevel;
}

export function getWeakFootProfile(value: number | null | undefined) {
  return WEAK_FOOT_LEVELS[getWeakFootLevel(value)];
}

/**
 * How much a strike from `from` toward `to` goes toward the weak-foot side
 * (0: straight or toward the strong side, 1: square across to the weak side).
 * Same geometry as the lofted-pass model (getWeakFootShare in match-lofted-pass.util).
 */
export function getTowardWeakSide(input: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  preferredFoot: "left" | "right";
  /** -1: attacking toward y = 0 (his right is +x), 1: toward y = 100 (his right is -x). */
  attackDirection: -1 | 1;
}): number {
  const dx = input.to.x - input.from.x;
  const length = Math.hypot(dx, input.to.y - input.from.y);
  if (length < 0.5) return 0;
  const towardRight = input.attackDirection === -1 ? dx : -dx;
  const towardWeak = input.preferredFoot === "right" ? -towardRight : towardRight;
  return clamp(towardWeak / length, 0, 1);
}

/** WF1: chance this shot is struck with the weak foot, before any shift. */
export function getWeakFootShotShare(input: {
  /** 0–1 */
  pressure: number;
  firstTime: boolean;
  /** 0–1, getTowardWeakSide */
  towardWeak: number;
}): number {
  const balance = FOOT_BALANCE;
  return clamp(
    balance.settledWeakShare +
      balance.pressureWeakShare * clamp(input.pressure, 0, 1) +
      (input.firstTime ? balance.firstTimeWeakShare : 0) +
      balance.directionWeakShare * clamp(input.towardWeak, 0, 1),
    balance.minWeakShare,
    balance.maxWeakShare,
  );
}

/** WF2: chance he takes a touch onto his strong foot first (never on a first-time shot). */
export function getStrongFootShiftChance(input: {
  /** 0–100 */
  dribbling: number;
  /** 0–100 */
  composure: number;
  /** 0–1 */
  pressure: number;
  firstTime: boolean;
}): number {
  if (input.firstTime) return 0;
  const balance = FOOT_BALANCE;
  return clamp(
    balance.shiftBase +
      (balance.shiftDribbling * clamp(input.dribbling, 0, 100)) / 100 +
      (balance.shiftComposure * clamp(input.composure, 0, 100)) / 100 -
      balance.shiftPressure * clamp(input.pressure, 0, 1),
    balance.minShift,
    balance.maxShift,
  );
}

/** WF1–WF3: which foot strikes this shot and what that does to it. */
export function resolveShotFoot(input: {
  weakFoot: number | null | undefined;
  pressure: number;
  firstTime: boolean;
  towardWeak: number;
  dribbling: number;
  composure: number;
  /** Seeded random, 0–1. */
  random: () => number;
}): { foot: StrikingFoot; shifted: boolean; errorScale: number; powerScale: number } {
  const shiftChance = getStrongFootShiftChance(input);
  const shifted = shiftChance > 0 && input.random() < shiftChance;
  const weakShare =
    getWeakFootShotShare(input) * (shifted ? FOOT_BALANCE.shiftKeepsWeakShare : 1);
  const weak = input.random() < weakShare;
  const profile = getWeakFootProfile(input.weakFoot);
  return {
    foot: weak ? "weak" : "strong",
    shifted,
    errorScale: weak ? profile.error : 1,
    powerScale: weak ? profile.power : 1,
  };
}

/**
 * WF5: how well the foot suits this shot, for the AI (1 = strong foot for sure).
 * Uses the expected weak-foot chance after the usual shift, so the AI and the
 * engine price a weak-foot situation the same way.
 */
export function getExpectedFootFit(input: {
  weakFoot: number | null | undefined;
  pressure: number;
  firstTime: boolean;
  towardWeak: number;
  dribbling: number;
  composure: number;
}): number {
  const shift = getStrongFootShiftChance(input);
  const weakShare =
    getWeakFootShotShare(input) * (1 - shift + shift * FOOT_BALANCE.shiftKeepsWeakShare);
  return clamp(1 - weakShare * (1 - getWeakFootProfile(input.weakFoot).quality), 0, 1);
}

/** WF4: the lofted-pass weak-foot error share scaled by level. */
export function scaleWeakFootPassShare(share: number, weakFoot: number | null | undefined): number {
  return clamp(share * getWeakFootProfile(weakFoot).passError, 0, 1.6);
}
