import { toMatchRole } from "./match-roles.util";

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
