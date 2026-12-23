import type { MidfieldDuty, PossessionZone } from "./match-midfield.util";
import { toMatchRole, type MatchRole } from "./match-roles.util";

/**
 * Midfield progression funnel (logic.md 28): the routes the ball takes out of
 * the middle third, and the pure helpers the carrier AI, the off-ball
 * structure and the tests share. Nothing here reads match state: every
 * function takes plain points and numbers.
 */

export type MidfieldRoutePoint = { x: number; y: number };
export type MidfieldRouteOpponent = { role: string; position: MidfieldRoutePoint };

/** T1–T8 of logic.md 28.2; "short" is any other short pass. */
export const MIDFIELD_ROUTES = [
  "switch",
  "line_pass",
  "through",
  "wide_combo",
  "carry",
  "wall",
  "recycle",
  "long",
  "short",
] as const;
export type MidfieldRoute = (typeof MIDFIELD_ROUTES)[number];

export const MIDFIELD_ROUTE_CODES: Readonly<Record<MidfieldRoute, string>> = Object.freeze({
  switch: "T1",
  line_pass: "T2",
  through: "T3",
  wide_combo: "T4",
  carry: "T5",
  wall: "T6",
  recycle: "T7",
  long: "T8",
  short: "T0",
});

const METERS_PER_UNIT_X = 0.68;
const METERS_PER_UNIT_Y = 1.05;

export const MIDFIELD_FUNNEL_BALANCE = Object.freeze({
  /** T1: a lofted ball this far across (units) that gains less ground than this (m). */
  switchLateralUnits: 30,
  switchMaxForwardMeters: 16,
  /** T2: a ground pass to feet that takes opponents out of the game. */
  linePassMaxMeters: 30,
  linePassMinForwardMeters: 6,
  linePassBypassed: 2,
  /** T4: a short pass to the full-back or winger outside the central lane. */
  wideComboMeters: 22,
  centralLaneHalfWidth: 9,
  /** T7: back or square to a player behind the ball. */
  recycleMaxForwardMeters: 3,
  /** T8: the long ball of logic.md 26.4 (same lengths as BUILD_UP_BALANCE). */
  longLoftedMeters: 28,
  longGroundMeters: 33,
  longMinForwardMeters: 8,
  /** MF7: an opponent this close (units across) to the line of the pass is bypassed by it. */
  packingLaneUnits: 14,
  /** ...when he stands at least this far (units) beyond the passer and short of the receiver. */
  packingDepthMarginUnits: 1,
  /** A pass crosses the opponents' midfield line when it ends this far (units) behind it. */
  lineCrossMarginUnits: 1,
  /**
   * MF6: feed the free midfielder first. (a) the man between the lines, free by
   * this many units, with a ground pass at least this likely to arrive...
   */
  freeAdvancedBonus: 7,
  freeAdvancedGap: 5,
  freeAdvancedCompletion: 0.68,
  /** ...(b) a midfielder who receives half-turned... */
  openBodyBonus: 4,
  /** ...(c) from a defender, the free DM / CM rather than the flank. */
  midfielderFirstBonus: 3,
  midfielderFirstCompletion: 0.72,
  /** Everybody sees the free midfielder (this share); vision adds the rest. */
  feedVisionFloor: 0.6,
  feedMinForwardMeters: 2,
  /**
   * MF7: a ground pass to feet is worth what it takes out of the game: this
   * much per bypassed opponent, and for crossing their midfield line...
   */
  lineBreakPerOpponent: 0.14,
  lineBreakLineBonus: 0.22,
  linePassBonus: 9,
  linePassMinCompletion: 0.6,
  /** ...to a receiver with at least this much room (units). */
  linePassReceiverGap: 4,
  /** Half of it is there for everybody; vision adds the rest. */
  linePassVisionFloor: 0.5,
  /**
   * MF7 (U7): from the back, a ground pass into the feet of a free man is not
   * the "direct pass" that skips the midfield: it keeps this share of the penalty.
   */
  feetPassReceiverGap: 6,
  feetPassCompletion: 0.64,
  feetPassMaxOffsideRisk: 0.2,
  feetPassPenaltyScale: 0.35,
  /**
   * MF8 (N32 for every team): the ball side is crowded when this many outfield
   * opponents stand this close (units across / along) to the ball...
   */
  crowdLateralUnits: 22,
  crowdDepthUnits: 18,
  crowdOpponents: 5,
  /** ...then the switch to a man this free (units) on the far side is worth more. */
  weakSideGap: 10,
  switchCrowdBonus: 8,
  switchCrowdMinCompletion: 0.55,
  /** Half of it for everybody; the lofted pass adds the rest. */
  switchCrowdSkillFloor: 0.5,
  /**
   * MF9: a midfielder plays the full-back or winger on the ball side, this
   * close (m) and running forward at this speed (units/s), into his run.
   */
  wideRunMeters: 18,
  wideRunMinSpeed: 1.5,
  wideRunBonus: 5,
  wideRunMinCompletion: 0.68,
  wideRunSkillFloor: 0.5,
  /**
   * MF1: with a defender or the holding midfielder on the ball, the connector
   * may come short for it. One draw per window of ticks: a small base chance,
   * much more when nobody is on for a short pass, more when the carrier is
   * pressed and with the midfielder's attack awareness.
   */
  showWindowTicks: 6,
  showBaseChance: 0.12,
  showNoOutletChance: 0.4,
  showPressureChance: 0.2,
  showAwarenessChance: 0.2,
  showMinChance: 0.08,
  showMaxChance: 0.92,
  /** He shows this far from the ball (m), this far (degrees) off the line of attack. */
  showMinMeters: 8,
  showMaxMeters: 14,
  showMinAngleDegrees: 25,
  showMaxAngleDegrees: 60,
  /** An outlet: a midfielder this close (m), this free and with this open a lane (units). */
  showOutletMeters: 14,
  showOutletGap: 4,
  showOutletLane: 3.6,
  /** MF3: weight of receiving half-turned in the pocket search... */
  openBodyWeight: 0.35,
  /** ...and the pockets this close to the best one are drawn from, sharper with awareness. */
  pocketDrawBand: 0.12,
  pocketDrawTemperatureMax: 0.1,
  pocketDrawTemperatureMin: 0.03,
  /**
   * MF10: between routes of about the same value the choice is a weighted
   * draw. A route other than the best takes part when it is within this many
   * points and the carrier sees it (a base chance, more with vision)...
   */
  routeBand: 9,
  routeSeenBase: 0.45,
  routeSeenVision: 0.5,
  /** ...and the draw is sharper the calmer he is: its temperature in points. */
  routeTemperature: 3.5,
  routePressureTemperature: 2.5,
  /**
   * MF17: no draw in the first frames after the ball is won (the counter). The
   * engine's own "transition" lasts 7 frames, which is most of a 4-minute
   * match (72 % of the decisions outside the final third), so the draw reads
   * a shorter window.
   */
  routeCounterTicks: 3,
  /** One draw holds for this many ticks. */
  routeHoldTicks: 5,
  /** MF13: how much each role takes part in the draw: the CM is the distributor. */
  roleDistribution: Object.freeze({
    GK: 0,
    CB: 0.35,
    FB: 0.45,
    DM: 0.85,
    CM: 1,
    AM: 0.9,
    W: 0.4,
    ST: 0.3,
  }),
  /**
   * MF15 (logic.md 28.5): points the coach's play style adds to a route in
   * the draw only (not to the option scores, which PS7 already moves). No
   * style: nothing.
   */
  styleRouteTilts: Object.freeze({
    possession_game: { switch: 1, line_pass: 2, wide_combo: 1, carry: -1, wall: 3, recycle: 3, long: -3 },
    quick_counter: { line_pass: 3, through: 3, carry: 2, wall: 1, recycle: -3 },
    long_ball_counter: { switch: 1, line_pass: 1, through: 3, carry: 1, recycle: -2, long: 3 },
    out_wide: { switch: 3, line_pass: -1, wide_combo: 4 },
    long_ball: { switch: 1, line_pass: -2, through: 1, carry: -1, wall: -1, recycle: -2, long: 4 },
    overload: { switch: 2, line_pass: 1, wide_combo: 3, wall: 3, recycle: 1, long: -2 },
  } as Record<string, Partial<Record<MidfieldRoute, number>>>),
  /** MF15 / MF16: a route is never tilted by more than this. */
  routeTiltLimit: 4,
  /**
   * MF15 / MF16: a side drilled in a style looks for its routes: each point of
   * tilt adds this to the chance of seeing the route (times the role's share,
   * MF13), and takes it away for a route the style plays down.
   */
  routeTiltSeen: 0.05,
  /** No route is seen for certain, whatever the vision and the style. */
  routeSeenMax: 0.95,
  /** MF16: a playmaker sees one more route, a destroyer one less (chance, times the style's strength). */
  styleSeenShift: Object.freeze({ creative_playmaker: 0.1, destroyer: -0.1 } as Record<string, number>),
  /** MF3 / MF6: a ball received this far (degrees) off the line of attack opens the body. */
  openBodyMinDegrees: 20,
  openBodyMaxDegrees: 70,
  /** Straight in front of the passer he receives with his back to goal; square or behind, side-on. */
  openBodyStraightValue: 0.3,
  openBodySideValue: 0.6,
});

export type MidfieldRouteInput = {
  /** The carrier's action: "carry_ball", "dribble", "pass" (anything else has no route). */
  kind: string;
  passStyle?: string | null;
  isLofted?: boolean;
  passMeters?: number;
  /** Ground gained towards the opponents' goal (m); negative = backwards. */
  forwardMeters?: number;
  /** Sideways distance of the pass (pitch units). */
  lateralUnits?: number;
  receiverRole?: string | null;
  targetX?: number;
  bypassedOpponents?: number;
  crossesMidfieldLine?: boolean;
  /** Played first time or inside a one-two. */
  isCombination?: boolean;
};

/**
 * Which route (logic.md 28.2) an action is. One answer per action, checked in a
 * fixed order, so the carrier AI and the measurements count the same thing.
 */
export function classifyMidfieldRoute(input: MidfieldRouteInput): MidfieldRoute | null {
  if (input.kind === "carry_ball" || input.kind === "dribble") return "carry";
  if (input.kind !== "pass") return null;
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const style = input.passStyle ?? "short";
  // Deliveries into the box belong to the final third (logic.md 25.34), not to this funnel.
  if (style === "cross" || style === "cut_back") return null;
  const lofted = input.isLofted ?? (style === "long" || style === "switch" || style === "lob");
  const meters = input.passMeters ?? 0;
  const forward = input.forwardMeters ?? 0;
  const role = input.receiverRole ? toMatchRole(input.receiverRole) : null;
  if (
    style === "switch" ||
    (lofted &&
      (input.lateralUnits ?? 0) >= balance.switchLateralUnits &&
      forward < balance.switchMaxForwardMeters)
  )
    return "switch";
  if (style === "through" || style === "lob") return "through";
  if (style === "one_two" || style === "one_touch" || input.isCombination) return "wall";
  if (
    forward < balance.recycleMaxForwardMeters &&
    (role === "GK" || role === "CB" || role === "FB" || role === "DM" || role === "CM")
  )
    return "recycle";
  if (
    meters >= (lofted ? balance.longLoftedMeters : balance.longGroundMeters) &&
    forward >= balance.longMinForwardMeters
  )
    return "long";
  if (
    !lofted &&
    forward >= balance.linePassMinForwardMeters &&
    meters <= balance.linePassMaxMeters &&
    ((input.bypassedOpponents ?? 0) >= balance.linePassBypassed || input.crossesMidfieldLine === true)
  )
    return "line_pass";
  if (
    (role === "FB" || role === "W") &&
    meters <= balance.wideComboMeters &&
    input.targetX !== undefined &&
    Math.abs(input.targetX - 50) > balance.centralLaneHalfWidth
  )
    return "wide_combo";
  return "short";
}

/**
 * Packing (MF7): how many outfield opponents stand between passer and target
 * in depth and close to the line of the pass. `direction` is the attacking
 * direction along y (-1 home, 1 away). A pass that does not go forward bypasses nobody.
 */
export function countBypassedOpponents(input: {
  from: MidfieldRoutePoint;
  to: MidfieldRoutePoint;
  direction: -1 | 1;
  opponents: MidfieldRoutePoint[];
}): number {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const gain = (input.to.y - input.from.y) * input.direction;
  if (gain <= balance.packingDepthMarginUnits * 2) return 0;
  let bypassed = 0;
  for (const opponent of input.opponents) {
    const ahead = (opponent.y - input.from.y) * input.direction;
    if (ahead <= balance.packingDepthMarginUnits || ahead >= gain - balance.packingDepthMarginUnits)
      continue;
    const lineX = input.from.x + (input.to.x - input.from.x) * (ahead / gain);
    if (Math.abs(opponent.x - lineX) <= balance.packingLaneUnits) bypassed += 1;
  }
  return bypassed;
}

/**
 * Where the opponents' midfield line stands (y): the median of their
 * midfielders; of all their outfield players when they field none. Null
 * without outfield opponents.
 */
export function getOpponentMidfieldLineY(opponents: MidfieldRouteOpponent[]): number | null {
  const outfield = opponents.filter((opponent) => toMatchRole(opponent.role) !== "GK");
  const midfielders = outfield.filter((opponent) =>
    ["DM", "CM", "AM"].includes(toMatchRole(opponent.role)),
  );
  const line = midfielders.length > 0 ? midfielders : outfield;
  if (line.length === 0) return null;
  const sorted = line.map((opponent) => opponent.position.y).sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** A pass from in front of the opponents' midfield line to behind it. */
export function crossesMidfieldLine(input: {
  from: MidfieldRoutePoint;
  to: MidfieldRoutePoint;
  direction: -1 | 1;
  lineY: number | null;
}): boolean {
  if (input.lineY === null) return false;
  const fromAhead = (input.from.y - input.lineY) * input.direction;
  const toAhead = (input.to.y - input.lineY) * input.direction;
  return fromAhead < 0 && toAhead > MIDFIELD_FUNNEL_BALANCE.lineCrossMarginUnits;
}

/**
 * MF3 / MF6: how open the receiver's body is to the pitch ahead when the ball
 * comes from `from` to `to` (1 = half-turned, he can play forward at once).
 */
export function getOpenBodyValue(
  from: MidfieldRoutePoint,
  to: MidfieldRoutePoint,
  direction: -1 | 1,
): number {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const forward = (to.y - from.y) * direction * METERS_PER_UNIT_Y;
  if (forward <= 0) return balance.openBodySideValue;
  const lateral = Math.abs(to.x - from.x) * METERS_PER_UNIT_X;
  const degrees = (Math.atan2(lateral, forward) * 180) / Math.PI;
  if (degrees < balance.openBodyMinDegrees) return balance.openBodyStraightValue;
  return degrees <= balance.openBodyMaxDegrees ? 1 : balance.openBodySideValue;
}

export type MidfieldFeedInput = {
  zone: PossessionZone;
  carrierRole: MatchRole;
  receiverRole: MatchRole;
  receiverDuty: MidfieldDuty | null;
  isLofted: boolean;
  /** Metres toward the opponents' goal. */
  forwardMeters: number;
  /** Real chance that the pass arrives. */
  completion: number;
  /** Units between the target and the nearest opponent. */
  receiverGap: number;
  /** The target lies behind the opponents' midfield line. */
  receiverBetweenLines: boolean;
  /** getOpenBodyValue of the pass. */
  openBody: number;
  passerVision: number;
};

/**
 * MF6 (logic.md 28.3): points for a ground pass forward to a free midfielder.
 * Easy to see for everybody; a passer with vision values it a little more.
 */
export function evaluateMidfieldFeed(input: MidfieldFeedInput): {
  adjustment: number;
  codes: string[];
} {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const none = { adjustment: 0, codes: [] as string[] };
  if (
    input.zone === "finish" ||
    input.isLofted ||
    input.forwardMeters <= balance.feedMinForwardMeters ||
    input.receiverGap < balance.freeAdvancedGap
  )
    return none;
  const isMidfielder = input.receiverDuty != null || ["DM", "CM", "AM"].includes(input.receiverRole);
  if (!isMidfielder) return none;
  const fromBehind = ["GK", "CB", "FB", "DM", "CM"].includes(input.carrierRole);
  let points = 0;
  if (
    fromBehind &&
    input.receiverBetweenLines &&
    (input.receiverDuty === "advanced" || input.receiverRole === "AM") &&
    input.completion >= balance.freeAdvancedCompletion
  )
    points += balance.freeAdvancedBonus * clamp(input.receiverGap / 9, 0.5, 1);
  if (input.openBody >= 1 && input.completion >= balance.freeAdvancedCompletion)
    points += balance.openBodyBonus;
  if (
    (input.carrierRole === "CB" || input.carrierRole === "FB") &&
    (input.receiverRole === "DM" || input.receiverRole === "CM") &&
    input.completion >= balance.midfielderFirstCompletion
  )
    points += balance.midfielderFirstBonus;
  if (points <= 0) return none;
  const seen = balance.feedVisionFloor + (1 - balance.feedVisionFloor) * funnelQuality(input.passerVision);
  return { adjustment: points * seen, codes: ["MF6"] };
}

/**
 * MF7 (logic.md 28.3): points for a ground pass to feet that bypasses
 * opponents or crosses their midfield line. Through balls have their own
 * value (logic.md 25.30); this is the pass a man receives standing.
 */
export function evaluateLinePass(input: {
  zone: PossessionZone;
  passStyle: string;
  isLofted: boolean;
  passMeters: number;
  forwardMeters: number;
  completion: number;
  receiverGap: number;
  bypassedOpponents: number;
  crossesMidfieldLine: boolean;
  passerVision: number;
}): { adjustment: number; codes: string[]; value: number } {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const none = { adjustment: 0, codes: [] as string[], value: 0 };
  if (
    input.zone === "finish" ||
    input.isLofted ||
    input.passStyle === "through" ||
    input.passStyle === "cut_back" ||
    input.passMeters > balance.linePassMaxMeters ||
    input.forwardMeters < balance.linePassMinForwardMeters ||
    input.completion < balance.linePassMinCompletion ||
    input.receiverGap < balance.linePassReceiverGap
  )
    return none;
  const value = clamp(
    input.bypassedOpponents * balance.lineBreakPerOpponent +
      (input.crossesMidfieldLine ? balance.lineBreakLineBonus : 0),
    0,
    1,
  );
  if (value <= 0) return none;
  const seen =
    balance.linePassVisionFloor +
    (1 - balance.linePassVisionFloor) * funnelQuality(input.passerVision);
  return { adjustment: balance.linePassBonus * value * seen, codes: ["MF7"], value };
}

/** MF7 (U7): a ground pass into the feet of a free man who is not running offside. */
export function isFeetPassToFreeMan(input: {
  passStyle: string;
  isLofted: boolean;
  passMeters: number;
  receiverGap: number;
  completion: number;
  offsideRisk: number;
}): boolean {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  return (
    !input.isLofted &&
    input.passStyle !== "through" &&
    input.passMeters <= balance.linePassMaxMeters &&
    input.receiverGap >= balance.feetPassReceiverGap &&
    input.completion >= balance.feetPassCompletion &&
    input.offsideRisk <= balance.feetPassMaxOffsideRisk
  );
}

/** MF8: enough outfield opponents around the ball to call its side crowded. */
export function isBallSideCrowded(ball: MidfieldRoutePoint, opponents: MidfieldRoutePoint[]): boolean {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  let close = 0;
  for (const opponent of opponents) {
    if (
      Math.abs(opponent.x - ball.x) <= balance.crowdLateralUnits &&
      Math.abs(opponent.y - ball.y) <= balance.crowdDepthUnits
    )
      close += 1;
  }
  return close >= balance.crowdOpponents;
}

/**
 * MF8 (logic.md 28.3): with the ball side crowded, the switch to a free man on
 * the far side. Anybody can see it; a good long passer plays it more often.
 */
export function evaluateCrowdSwitch(input: {
  zone: PossessionZone;
  isBallSideCrowded: boolean;
  isSwitch: boolean;
  lateralUnits: number;
  receiverRole: MatchRole;
  receiverGap: number;
  completion: number;
  passerLoftedPass: number;
}): { adjustment: number; codes: string[] } {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (
    input.zone === "finish" ||
    !input.isBallSideCrowded ||
    !input.isSwitch ||
    input.lateralUnits < balance.switchLateralUnits ||
    input.receiverGap < balance.weakSideGap ||
    input.completion < balance.switchCrowdMinCompletion ||
    !["FB", "W", "CM", "AM"].includes(input.receiverRole)
  )
    return { adjustment: 0, codes: [] };
  const skill =
    balance.switchCrowdSkillFloor +
    (1 - balance.switchCrowdSkillFloor) * funnelQuality(input.passerLoftedPass);
  return { adjustment: balance.switchCrowdBonus * skill, codes: ["MF8"] };
}

/**
 * MF9 (logic.md 28.3): a midfielder in the middle third plays the full-back or
 * winger on the ball side into the run he is making.
 */
export function evaluateWideRun(input: {
  zone: PossessionZone;
  carrierRole: MatchRole;
  receiverRole: MatchRole;
  isLofted: boolean;
  passMeters: number;
  forwardMeters: number;
  /** The target lies outside the central lane, on the side of the ball. */
  isBallSideFlank: boolean;
  /** The receiver's speed toward the opponents' goal (units/s). */
  receiverForwardSpeed: number;
  completion: number;
  passerLowPass: number;
}): { adjustment: number; codes: string[] } {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (
    input.zone !== "progress" ||
    !["DM", "CM", "AM"].includes(input.carrierRole) ||
    (input.receiverRole !== "FB" && input.receiverRole !== "W") ||
    input.isLofted ||
    !input.isBallSideFlank ||
    input.passMeters > balance.wideRunMeters ||
    input.forwardMeters <= balance.feedMinForwardMeters ||
    input.receiverForwardSpeed < balance.wideRunMinSpeed ||
    input.completion < balance.wideRunMinCompletion
  )
    return { adjustment: 0, codes: [] };
  const skill =
    balance.wideRunSkillFloor +
    (1 - balance.wideRunSkillFloor) * funnelQuality(input.passerLowPass);
  return { adjustment: balance.wideRunBonus * skill, codes: ["MF9"] };
}

/**
 * MF1 (logic.md 28.3): the chance, for one window, that the connector comes
 * short for the ball. Coming short is easy, so everybody does it; awareness
 * makes him do it more often when it is needed. The anchor is already the
 * safe outlet (N6) and the advanced midfielder keeps his pocket (N10 / N50).
 */
export function getShowForBallChance(input: {
  duty: MidfieldDuty;
  role: MatchRole;
  hasOutlet: boolean;
  carrierPressure: number;
  awareness: number;
}): number {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (input.duty !== "connector" || input.role === "AM") return 0;
  return clamp(
    balance.showBaseChance +
      (input.hasOutlet ? 0 : balance.showNoOutletChance) +
      balance.showPressureChance * clamp(input.carrierPressure, 0, 1) +
      balance.showAwarenessChance * funnelQuality(input.awareness),
    balance.showMinChance,
    balance.showMaxChance,
  );
}

/**
 * MF3: one of the pockets close to the best, drawn by weight: the better the
 * pocket the likelier, and a player who reads the game picks the best more often.
 */
export function drawSupportPocket<T extends { score: number }>(
  pockets: T[],
  draw: { roll: number; awareness: number },
): T | null {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (pockets.length === 0) return null;
  const best = pockets.reduce((top, pocket) => Math.max(top, pocket.score), -Infinity);
  const band = pockets.filter((pocket) => pocket.score >= best - balance.pocketDrawBand);
  if (band.length === 1) return band[0];
  const temperature =
    balance.pocketDrawTemperatureMax +
    (balance.pocketDrawTemperatureMin - balance.pocketDrawTemperatureMax) *
      funnelQuality(draw.awareness);
  const weights = band.map((pocket) => Math.exp((pocket.score - best) / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let mark = clamp(draw.roll, 0, 0.999999) * total;
  for (let index = 0; index < band.length; index += 1) {
    mark -= weights[index];
    if (mark < 0) return band[index];
  }
  return band[band.length - 1];
}

/**
 * MF10 / MF13: how a carrier draws his route: the chance that he sees a route
 * other than the best one, and how sharp the draw is (points).
 */
export function getRouteDrawSettings(input: {
  role: MatchRole;
  vision: number;
  balance: number;
  closePressure: number;
}): { seenChance: number; tiltSeen: number; temperature: number } {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  return {
    seenChance:
      balance.roleDistribution[input.role] *
      (balance.routeSeenBase + balance.routeSeenVision * funnelQuality(input.vision)),
    tiltSeen: balance.roleDistribution[input.role] * balance.routeTiltSeen,
    temperature:
      balance.routeTemperature +
      balance.routePressureTemperature *
        clamp(input.closePressure, 0, 1) *
        (1 - funnelQuality(input.balance)),
  };
}

/**
 * MF10 (logic.md 28.3): one route out of the best option of each route. The
 * best route always takes part; another one only within routeBand points and
 * when the carrier sees it. The better the route the likelier it is drawn, so
 * the scores still decide: the draw only keeps one route from winning every
 * time among routes of about the same value. `tilts` (MF15 / MF16) are
 * points added in the draw only.
 */
export function drawMidfieldRoute(input: {
  candidates: Array<{ route: MidfieldRoute; score: number }>;
  seenChance: number;
  temperature: number;
  /** 0–1 per route: below seenChance the route is seen. */
  seenRoll: (route: MidfieldRoute) => number;
  /** 0–1: the pick among the routes that take part. */
  pickRoll: number;
  tilts?: Partial<Record<MidfieldRoute, number>>;
  /** What one point of tilt adds to the chance of seeing that route (0 = nothing). */
  tiltSeen?: number;
}): MidfieldRoute | null {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  if (input.candidates.length === 0) return null;
  const top = input.candidates.reduce((best, item) => (item.score > best.score ? item : best));
  const tiltOf = (route: MidfieldRoute) => input.tilts?.[route] ?? 0;
  const valueOf = (item: { route: MidfieldRoute; score: number }) =>
    item.score + tiltOf(item.route);
  const pool = input.candidates.filter(
    (item) =>
      item === top ||
      (valueOf(top) - valueOf(item) <= balance.routeBand &&
        input.seenRoll(item.route) <
          clamp(
            input.seenChance + (input.tiltSeen ?? 0) * tiltOf(item.route),
            0,
            balance.routeSeenMax,
          )),
  );
  if (pool.length === 1) return top.route;
  const best = pool.reduce((value, item) => Math.max(value, valueOf(item)), -Infinity);
  const temperature = Math.max(0.1, input.temperature);
  const weights = pool.map((item) => Math.exp((valueOf(item) - best) / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let mark = clamp(input.pickRoll, 0, 0.999999) * total;
  for (let index = 0; index < pool.length; index += 1) {
    mark -= weights[index];
    if (mark < 0) return pool[index].route;
  }
  return pool[pool.length - 1].route;
}

export type RouteTiltInput = {
  /** The coach's play style (logic.md 7.7), null for none. */
  coachStyle?: string | null;
  /** The carrier's player style (logic.md 5.10) and its strength e (ST5). */
  playerStyle?: string | null;
  playerStyleStrength?: number;
  stats: { vision: number; lowPass: number; loftedPass: number; dribbling: number };
};

/**
 * MF15 / MF16 (logic.md 28.5): how the coach's play style and the carrier's
 * own style tilt the route draw, in points per route. Empty without a style.
 * The player's part is scaled by the strength of his style and by the stat
 * that makes the route work.
 */
export function getRouteTilts(input: RouteTiltInput): Partial<Record<MidfieldRoute, number>> {
  const balance = MIDFIELD_FUNNEL_BALANCE;
  const tilts: Partial<Record<MidfieldRoute, number>> = {};
  const add = (route: MidfieldRoute, points: number) => {
    if (points !== 0) tilts[route] = (tilts[route] ?? 0) + points;
  };
  const coach = input.coachStyle ? balance.styleRouteTilts[input.coachStyle] : undefined;
  if (coach) MIDFIELD_ROUTES.forEach((route) => add(route, coach[route] ?? 0));
  const strength = clamp(input.playerStyleStrength ?? 0.75, 0, 1);
  const own = (route: MidfieldRoute, points: number, stat?: number) =>
    add(route, points * strength * (stat === undefined ? 1 : funnelQuality(stat)));
  switch (input.playerStyle) {
    case "orchestrator":
      own("switch", 3, input.stats.loftedPass);
      own("line_pass", 2, input.stats.lowPass);
      own("recycle", 1);
      own("carry", -1);
      break;
    case "creative_playmaker":
      own("through", 3, input.stats.vision);
      own("line_pass", 2, input.stats.vision);
      own("recycle", -1);
      break;
    case "box_to_box":
      own("wall", 2);
      own("carry", 1, input.stats.dribbling);
      break;
    case "anchor_man":
      own("recycle", 2);
      own("switch", 1, input.stats.loftedPass);
      own("through", -2);
      own("carry", -2);
      break;
    case "destroyer":
      own("recycle", 2);
      own("line_pass", -1);
      own("through", -2);
      break;
    case "hole_player":
      own("wall", 2);
      own("through", 1);
      break;
    case "build_up":
      own("line_pass", 2, input.stats.lowPass);
      break;
    default:
      break;
  }
  for (const route of Object.keys(tilts) as MidfieldRoute[])
    tilts[route] = clamp(tilts[route] ?? 0, -balance.routeTiltLimit, balance.routeTiltLimit);
  return tilts;
}

/** MF16: what the carrier's style adds to his chance of seeing a second route. */
export function getRouteSeenShift(input: {
  playerStyle?: string | null;
  playerStyleStrength?: number;
}): number {
  const shift = input.playerStyle
    ? MIDFIELD_FUNNEL_BALANCE.styleSeenShift[input.playerStyle]
    : undefined;
  return shift ? shift * clamp(input.playerStyleStrength ?? 0.75, 0, 1) : 0;
}

/** Q(stat) of logic.md 7.7: 55 and below = 0, 95 and above = 1. */
export function funnelQuality(value: number | null | undefined, fallback = 65): number {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : fallback;
  return clamp((numeric - 55) / 40, 0, 1);
}

/** Deterministic 0–1 value of its own: no draw of the decision stream is moved. */
export function funnelRoll(seed: number): number {
  let value = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return ((value >>> 0) + 0.5) / 4_294_967_296;
}

export function funnelMetersBetween(from: MidfieldRoutePoint, to: MidfieldRoutePoint): number {
  return Math.hypot((to.x - from.x) * METERS_PER_UNIT_X, (to.y - from.y) * METERS_PER_UNIT_Y);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}
