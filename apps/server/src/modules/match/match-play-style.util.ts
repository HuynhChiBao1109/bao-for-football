/**
 * logic.md 7.7: the coach's play styles (Possession Game, Quick Counter, Long
 * Ball Counter, Out Wide, Long Ball, Overload).
 *
 * A style sets the build-up / chance-creation profile of 7.2 and adds biases
 * to the slider values (PS3–PS4), adds option points in the attacking AI
 * (PS7, match-attacking-ai.util.ts) and moves players holding the shape
 * (PS8, below). A team without a style (null) is never touched: every helper
 * here returns its input unchanged and draws no random number.
 *
 * Pure functions, no imports from the engine.
 */
import type { CoachPlayStyle } from "../team/team-tactics";

export type StyleProfile = {
  directness: number;
  tempo: number;
  compactness: number;
  risk: number;
  shooting: number;
  dribbling: number;
};

export type CoachStyleTuning = {
  /** Replaces the build-up / chance-creation profiles of 7.2 (PS3). */
  buildUp: StyleProfile;
  chance: StyleProfile;
  /** Legacy pass ratio (0–100) the style plays with, instead of the stored one. */
  passRatio: number;
  /** Added to the slider ratios (0–1), then clamped. */
  attack: { width: number; box: number };
  defence: { line: number; press: number; counterPress: number; compactness: number };
};

const profile = (
  directness: number,
  tempo: number,
  compactness: number,
  risk: number,
  shooting: number,
  dribbling: number,
): StyleProfile => ({ directness, tempo, compactness, risk, shooting, dribbling });

/** logic.md 7.7 PS4. */
export const COACH_STYLE_TUNING: Readonly<Record<CoachPlayStyle, CoachStyleTuning>> = Object.freeze({
  possession_game: {
    buildUp: profile(0.08, 0.4, 0.92, 0.22, 0.34, 0.5),
    chance: profile(0.2, 0.45, 0.85, 0.3, 0.38, 0.52),
    passRatio: 72,
    attack: { width: -0.04, box: 0 },
    defence: { line: 0.06, press: 0.04, counterPress: 0.12, compactness: 0.04 },
  },
  quick_counter: {
    buildUp: profile(0.85, 1, 0.4, 0.72, 0.7, 0.66),
    chance: profile(0.9, 1, 0.36, 0.78, 0.72, 0.7),
    passRatio: 40,
    attack: { width: 0, box: 0.08 },
    defence: { line: 0.32, press: 0.3, counterPress: 0.35, compactness: 0.04 },
  },
  long_ball_counter: {
    buildUp: profile(0.95, 0.8, 0.3, 0.6, 0.66, 0.5),
    chance: profile(0.92, 0.9, 0.3, 0.66, 0.7, 0.56),
    passRatio: 34,
    attack: { width: 0, box: 0 },
    defence: { line: -0.24, press: -0.14, counterPress: -0.24, compactness: 0.22 },
  },
  out_wide: {
    buildUp: profile(0.45, 0.55, 0.3, 0.45, 0.42, 0.6),
    chance: profile(0.5, 0.6, 0.25, 0.5, 0.4, 0.62),
    passRatio: 50,
    attack: { width: 0.45, box: 0.2 },
    defence: { line: 0, press: 0, counterPress: 0, compactness: -0.06 },
  },
  long_ball: {
    buildUp: profile(1, 0.68, 0.24, 0.64, 0.58, 0.28),
    chance: profile(0.9, 0.66, 0.3, 0.6, 0.6, 0.32),
    passRatio: 30,
    attack: { width: 0.06, box: 0.12 },
    defence: { line: -0.04, press: -0.04, counterPress: -0.08, compactness: 0 },
  },
  overload: {
    buildUp: profile(0.3, 0.62, 0.98, 0.42, 0.46, 0.56),
    chance: profile(0.32, 0.66, 0.95, 0.5, 0.5, 0.58),
    passRatio: 62,
    attack: { width: -0.24, box: 0.04 },
    defence: { line: 0.1, press: 0.26, counterPress: 0.28, compactness: 0.22 },
  },
});

/** logic.md 7.7 PS7 / PS8: option points and shape shifts. */
export const PLAY_STYLE_BALANCE = Object.freeze({
  /** "Forward" pass or carry: at least this many metres up the pitch. */
  forwardMeters: 8,
  /** A ball this far from the own goal line (units) is in the opponent half. */
  highRegainDepth: 46,

  // PG1–PG4
  possessionShortMeters: 22,
  possessionShortCompletion: 0.7,
  possessionReceiverGap: 3,
  possessionShortBase: 4,
  possessionShortSkill: 5,
  possessionKeepForwardMeters: 2,
  possessionKeepCompletion: 0.8,
  possessionKeepPressure: 0.3,
  possessionKeepBonus: 6,
  possessionForcedCompletion: 0.55,
  possessionForcedChanceXg: 0.08,
  possessionForcedPenalty: 8,
  possessionLongMeters: 28,
  possessionLongPenalty: 7,

  // QC1
  counterBase: 5,
  counterPace: 6,
  counterDeepShare: 0.5,

  // LC1
  longCounterForwardMeters: 18,
  longCounterReceiverGap: 5,
  longCounterBase: 4,
  longCounterPace: 6,

  // OW1–OW3
  wideTargetOffCentre: 24,
  wideBase: 4,
  wideSkill: 4,
  wideCrosserOffCentre: 18,
  crossBase: 8,
  crossSkill: 6,
  centralOffCentre: 12,
  centralPenalty: 2,

  // LB1–LB2
  longBallForwardMeters: 20,
  longBallMeters: 28,
  longBallBase: 12,
  longBallAerial: 10,
  longBallShortMeters: 22,
  longBallShortPressure: 0.25,
  /** LB2: a short, not forward pass in the own third; more under pressure. */
  longBallShortPenalty: 5,
  longBallShortPressedPenalty: 8,

  // OV1
  overloadShortMeters: 16,
  overloadLateralUnits: 14,
  overloadBase: 2,
  overloadSkill: 3,
  overloadOneTwo: 2,
  /**
   * OV2 "overload to isolate": with team-mates crowding the ball side, a
   * switch to the winger left alone on the far side.
   */
  isolateMinCrowd: 3,
  isolateCrowdUnits: 22,
  isolateReceiverGap: 6,
  isolateBase: 7,
  isolateSkill: 6,

  /**
   * PS7 direct passes (GK / CB / FB skipping two lines, logic.md 26): the
   * long-ball styles soften the build-up gate instead of overriding it. Scale
   * of the direct-pass penalty and change of the advantage it needs over the
   * best short option; Long Ball Counter only right after a deep regain.
   */
  directPass: {
    long_ball: { penaltyScale: 0.15, advantageShift: -24, longBallPenaltyScale: 0.2 },
    long_ball_counter: { penaltyScale: 0.4, advantageShift: -14, longBallPenaltyScale: 0.4 },
  } as Partial<
    Record<CoachPlayStyle, { penaltyScale: number; advantageShift: number; longBallPenaltyScale: number }>
  >,

  // PS8 shape
  overloadShiftFrom: 8,
  overloadShiftBase: 0.4,
  overloadShiftAwareness: 0.15,
  /** The far-side winger stays wide: he is the outlet of OV2. */
  overloadFarWingerShare: 0,
  possessionPullFrom: 22,
  possessionPullBase: 0.25,
  possessionPullAwareness: 0.15,
  longBallPushBase: 4,
  longBallPushAwareness: 3,
  longBallPushGap: 3,
  touchlineMargin: 4,
});

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** logic.md 7.7 PS7: Q of a stat, 55 → 0 … 95 → 1. */
export function styleQuality(value: number | null | undefined, fallback = 65): number {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : fallback;
  return clamp((numeric - 55) / 40, 0, 1);
}

export function isCoachPlayStyle(value: unknown): value is CoachPlayStyle {
  return typeof value === "string" && value in COACH_STYLE_TUNING;
}

export type StyleShapePoint = { x: number; y: number };

/**
 * logic.md 7.7 PS8: where a player holding the shape stands while his team
 * has the ball, for his coach's style. Without a style, or for a role the
 * style leaves alone, the target is returned unchanged.
 */
export function applyPlayStyleShape(input: {
  style: CoachPlayStyle | null | undefined;
  target: StyleShapePoint;
  /** GK / CB / FB / DM / CM / AM / W / ST (toMatchRole). */
  role: string;
  side: "home" | "away";
  ball: StyleShapePoint;
  /** 0–100; reading the game off the ball. */
  attackAwareness: number | null | undefined;
  /** y of the most advanced team-mate (the forward line). */
  forwardLineY?: number | null;
}): StyleShapePoint {
  const { style, target, role, ball } = input;
  if (!style || role === "GK" || role === "CB") return target;
  const balance = PLAY_STYLE_BALANCE;
  const awareness = styleQuality(input.attackAwareness);
  const margin = balance.touchlineMargin;

  if (style === "overload") {
    const gap = ball.x - target.x;
    if (Math.abs(gap) <= balance.overloadShiftFrom) return target;
    const farWinger = role === "W" && Math.sign(target.x - 50) !== Math.sign(ball.x - 50);
    const share =
      (balance.overloadShiftBase + balance.overloadShiftAwareness * awareness) *
      (farWinger ? balance.overloadFarWingerShare : 1);
    // Only the part beyond the threshold moves, so nobody piles onto the ball.
    const shift = (Math.abs(gap) - balance.overloadShiftFrom) * share * Math.sign(gap);
    return { x: clamp(target.x + shift, margin, 100 - margin), y: target.y };
  }

  if (style === "possession_game") {
    const dx = ball.x - target.x;
    const dy = ball.y - target.y;
    const gap = Math.hypot(dx, dy);
    if (gap <= balance.possessionPullFrom) return target;
    const share = balance.possessionPullBase + balance.possessionPullAwareness * awareness;
    const move = ((gap - balance.possessionPullFrom) * share) / gap;
    return {
      x: clamp(target.x + dx * move, margin, 100 - margin),
      y: target.y + dy * move,
    };
  }

  if (style === "long_ball") {
    if (!["CM", "AM", "W"].includes(role)) return target;
    const direction = input.side === "home" ? -1 : 1;
    const ownGoalY = input.side === "home" ? 96 : 4;
    // Only while the ball is still in the own half: the second ball.
    if (Math.abs(ball.y - ownGoalY) > balance.highRegainDepth) return target;
    const push = balance.longBallPushBase + balance.longBallPushAwareness * awareness;
    let y = target.y + direction * push;
    if (input.forwardLineY != null && Number.isFinite(input.forwardLineY)) {
      const limit = input.forwardLineY - direction * balance.longBallPushGap;
      // Never past the forward line (minus a small gap).
      y = direction < 0 ? Math.max(y, Math.min(target.y, limit)) : Math.min(y, Math.max(target.y, limit));
    }
    return { x: target.x, y };
  }

  return target;
}
