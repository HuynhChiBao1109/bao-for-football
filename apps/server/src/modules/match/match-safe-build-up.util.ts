import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS } from "./match-constants";
import { type PitchPoint, type PitchSide } from "./match-pitch.util";

/**
 * Looking after the ball outside the final third (logic.md 25.61 SB1–SB8).
 *
 * Measured before (30 matches): 17.5 balls a match were lost in the middle
 * third, 7 of them in a tackle, and 5.4 in the own third. A carry with nobody
 * within 7 m was still tackled 15 % of the time, by a man who set off 13–14 m
 * away: the carrier never saw him coming. A take-on there was lost 35 % of the
 * time, and a through ball out of the own third 26 %.
 *
 * Pure rules: no state, no Math.random.
 */
export const SAFE_BUILD_UP_BALANCE = Object.freeze({
  /**
   * Share of the pitch from the own goal line: the own third, and how far the
   * care goes. Ending it at 0.55 cost 1.3 balls a match more in the middle and
   * gave no more shots (60 and 200 matches).
   */
  ownThird: 1 / 3,
  careUntil: 2 / 3,
  /** SB1: chance that the carrier sees the man coming in, at the average and its span. */
  seeBase: 0.62,
  seeSkill: 0.5,
  seePressure: 0.3,
  seeMax: 0.92,
  /** SB1: in the own third he looks around more. */
  seeOwnThird: 0.18,
  /** SB1: a man who sets off from nearer than this cannot be seen coming (m). */
  seeFromMeters: 4,
  /** SB1: he stops the ball this far short of where they would meet, and only after at least this much (m). */
  stopShortMeters: 3.2,
  minCarryMeters: 1.5,
  /** SB2: points a take-on loses with a safe pass on: own third, middle third. */
  takeOnPoints: Object.freeze({ own: 26, middle: 14 }),
  /** SB2: how much heavier a carry into a man weighs (25.58 AF1). */
  blockedCarryScale: Object.freeze({ own: 2.4, middle: 1.4 }),
  /** SB2: points a carry loses with a man on him and a safe pass on, full at this pressure. */
  pressedCarryPoints: Object.freeze({ own: 34, middle: 10 }),
  pressedCarryAt: 0.5,
  /**
   * SB6: he had to go on with a carry he had begun, whatever turned up; now a
   * pass this many points better makes him let go of it.
   */
  commitBreakPoints: Object.freeze({ own: 8, middle: 14 }),
  /** SB7: points a pass to a marked man loses in the own third: full on him, none with this much room (units). */
  markedReceiverPoints: 24,
  markedReceiverUnits: 9,
  /**
   * SB8: keeping it is to get up the pitch: how much more the safe ground pass
   * forward to a free man is worth (25.58 AF1).
   */
  forwardScale: Object.freeze({ own: 1.8, middle: 2 }),
  /** SB5: a team-mate this sure to get the ball lets him play it early... */
  earlyReleaseOutlet: 0.75,
  /** ...and this share of the chance to be robbed on the release is left. */
  earlyReleaseShare: Object.freeze({ own: 0.35, middle: 0.6 }),
  /** SB3: how much heavier a risky pass weighs (25.58 AF1). */
  riskScale: Object.freeze({ own: 1.5, middle: 1.1 }),
  /** SB3: and how much more often he sees that nothing is on. */
  readBonus: Object.freeze({ own: 0.25, middle: 0.1 }),
  /**
   * SB4: points a one-two or a through ball loses with a safe pass on. Measured
   * (42 matches): judged 90–94 % sure, they were lost 15–17 % and 17–26 %.
   */
  quickPassPoints: Object.freeze({
    one_two: Object.freeze({ own: 16, middle: 9 }),
    through: Object.freeze({ own: 16, middle: 10 }),
  }),
  /** SB4: one that makes a chance of this xG keeps all its points. */
  quickPassXg: 0.1,
});

export type BuildUpThird = "own" | "middle" | "final";

export function getBuildUpThird(side: PitchSide, ball: PitchPoint): BuildUpThird {
  const depth = (side === "home" ? 96 - ball.y : ball.y - 4) / 92;
  if (depth < SAFE_BUILD_UP_BALANCE.ownThird) return "own";
  return depth < SAFE_BUILD_UP_BALANCE.careUntil ? "middle" : "final";
}

/** SB1: chance (0–1) that the carrier sees the defender who is coming to meet him. */
export function getSeesChallengeChance(input: {
  third: BuildUpThird;
  vision: number;
  composure: number;
  dribbling: number;
  closePressure: number;
}): number {
  const balance = SAFE_BUILD_UP_BALANCE;
  const skill = (input.vision * 0.4 + input.composure * 0.35 + input.dribbling * 0.25 - 70) / 50;
  return Math.max(
    0.15,
    Math.min(
      balance.seeMax,
      balance.seeBase +
        balance.seeSkill * skill +
        (input.third === "own" ? balance.seeOwnThird : 0) -
        balance.seePressure * clamp01(input.closePressure),
    ),
  );
}

/**
 * SB1: where he stops the ball instead of running into the man; null when it
 * is too late for that (he comes from close by, or they meet at once).
 */
export function getCarryStopPoint(input: {
  ball: PitchPoint;
  meetingPoint: PitchPoint;
  defender: PitchPoint;
}): PitchPoint | null {
  const balance = SAFE_BUILD_UP_BALANCE;
  if (metersBetween(input.defender, input.ball) < balance.seeFromMeters) return null;
  const run = metersBetween(input.ball, input.meetingPoint);
  const carry = run - balance.stopShortMeters;
  if (carry < balance.minCarryMeters) return null;
  const share = carry / run;
  return {
    x: input.ball.x + (input.meetingPoint.x - input.ball.x) * share,
    y: input.ball.y + (input.meetingPoint.y - input.ball.y) * share,
  };
}

/** SB2: points a carry loses here with a man on him and a safe pass on. */
export function getPressedCarryPenalty(input: {
  third: BuildUpThird;
  closePressure: number;
  hasSafeOutlet: boolean;
}): number {
  const balance = SAFE_BUILD_UP_BALANCE;
  if (input.third === "final" || !input.hasSafeOutlet) return 0;
  return (
    balance.pressedCarryPoints[input.third] *
    clamp01(input.closePressure / balance.pressedCarryAt)
  );
}

/** SB2: points a take-on loses here when a safe pass is on. */
export function getEarlyTakeOnPenalty(third: BuildUpThird, hasSafeOutlet: boolean): number {
  return third === "final" || !hasSafeOutlet ? 0 : SAFE_BUILD_UP_BALANCE.takeOnPoints[third];
}

/** SB4: points a one-two or a through ball loses here when a safe pass is on. */
export function getEarlyQuickPassPenalty(input: {
  third: BuildUpThird;
  passStyle?: string;
  hasSafeOutlet: boolean;
  expectedChanceXg: number;
}): number {
  const balance = SAFE_BUILD_UP_BALANCE;
  if (input.third === "final" || !input.hasSafeOutlet) return 0;
  if (input.passStyle !== "one_two" && input.passStyle !== "through") return 0;
  return (
    balance.quickPassPoints[input.passStyle][input.third] *
    (1 - clamp01(input.expectedChanceXg / balance.quickPassXg))
  );
}

/** SB6: a pass is so much better here that he gives up what he had begun. */
export function breaksCommitment(input: {
  third: BuildUpThird;
  currentScore: number;
  passScore: number;
}): boolean {
  return (
    input.third !== "final" &&
    input.passScore >= input.currentScore + SAFE_BUILD_UP_BALANCE.commitBreakPoints[input.third]
  );
}

/** SB7: points a pass loses when its receiver, in the own third, has a man on him. */
export function getMarkedReceiverPenalty(input: {
  targetThird: BuildUpThird;
  receiverGap: number;
}): number {
  if (input.targetThird !== "own") return 0;
  const balance = SAFE_BUILD_UP_BALANCE;
  return (
    balance.markedReceiverPoints * clamp01(1 - input.receiverGap / balance.markedReceiverUnits)
  );
}

/**
 * SB5: share of the release challenge (30 BL2) that is left when he saw the
 * presser and had a man to play to: the ball is gone before the foot comes in.
 */
export function getEarlyReleaseShare(input: {
  third: BuildUpThird;
  bestOutlet: number;
  sawPresser: boolean;
}): number {
  const balance = SAFE_BUILD_UP_BALANCE;
  if (input.third === "final" || !input.sawPresser) return 1;
  return input.bestOutlet >= balance.earlyReleaseOutlet ? balance.earlyReleaseShare[input.third] : 1;
}

function metersBetween(from: PitchPoint, to: PitchPoint) {
  return Math.hypot(
    ((from.x - to.x) * PITCH_WIDTH_METERS) / 100,
    ((from.y - to.y) * PITCH_LENGTH_METERS) / 100,
  );
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
