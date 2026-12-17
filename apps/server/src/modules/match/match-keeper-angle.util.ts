/**
 * logic.md 25.15: how much of the goal the keeper leaves open from the
 * shooter's position. A keeper rushing out at a one-on-one covers more and
 * more of the goal; a keeper caught out of position covers less.
 *
 * Coordinates are pitch units (x 0–100 across, y 0–100 along); the posts are
 * the engine's (x 41.5–58.5, ≈ 11.6 m), the same goal the shot model uses.
 */

export type AnglePoint = { x: number; y: number };

export const KEEPER_ANGLE_BALANCE = Object.freeze({
  halfGoalMeters: 5.78,
  /** Body and reach either side of the keeper when he sets himself. */
  keeperReachMeters: 1.6,
  /**
   * The reference keeper: in the middle of the goal, as far off his line as
   * keepers usually stand for a shot from that distance (a quarter of it,
   * 1–4.5 m).
   */
  referenceOffLineShare: 0.25,
  referenceOffLineMinMeters: 1,
  referenceOffLineMeters: 4.5,
  minFactor: 0.1,
  maxFactor: 1.4,
  /** The keeper rushes out at about this speed (units per second)… */
  rushSpeed: 6,
  /** …but no further than this from his goal line (units). */
  maxRushDepth: 12,
  /** He stops this far short of the ball (units). */
  rushStopShort: 3,
});

const toMeters = (point: AnglePoint) => ({ x: point.x * 0.68, y: point.y * 1.05 });

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/** Share (0–1) of the goal mouth the keeper covers, seen from the shooter. */
function coveredShare(shooter: AnglePoint, keeper: AnglePoint, goal: AnglePoint): number {
  const balance = KEEPER_ANGLE_BALANCE;
  const s = toMeters(shooter);
  const g = toMeters(goal);
  // Angles measured from the line shooter → goal centre, so nothing wraps.
  const ref = Math.atan2(g.y - s.y, g.x - s.x);
  const angleTo = (point: { x: number; y: number }) => {
    let angle = Math.atan2(point.y - s.y, point.x - s.x) - ref;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
  };
  const postA = angleTo({ x: g.x - balance.halfGoalMeters, y: g.y });
  const postB = angleTo({ x: g.x + balance.halfGoalMeters, y: g.y });
  const goalLow = Math.min(postA, postB);
  const goalHigh = Math.max(postA, postB);
  const goalAngle = goalHigh - goalLow;
  if (goalAngle <= 1e-6) return 1;
  const k = toMeters(keeper);
  const keeperDistance = Math.hypot(k.x - s.x, k.y - s.y);
  if (keeperDistance <= balance.keeperReachMeters) return 1;
  const keeperAngle = angleTo(k);
  const half = Math.atan(balance.keeperReachMeters / keeperDistance);
  const covered = Math.max(
    0,
    Math.min(goalHigh, keeperAngle + half) - Math.max(goalLow, keeperAngle - half),
  );
  return clamp(covered / goalAngle, 0, 1);
}

/**
 * Multiplier on the chance of scoring: 1 with the keeper in the middle of his
 * goal, below 1 when he has closed the angle, above 1 when he is out of position.
 */
export function getOpenGoalFactor(input: {
  shooter: AnglePoint;
  keeper: AnglePoint | null;
  goal: AnglePoint;
}): number {
  const balance = KEEPER_ANGLE_BALANCE;
  if (!input.keeper) return balance.maxFactor;
  const towardField = input.shooter.y < input.goal.y ? -1 : 1;
  const shotMeters = Math.hypot(
    (input.shooter.x - input.goal.x) * 0.68,
    (input.shooter.y - input.goal.y) * 1.05,
  );
  const offLine = clamp(
    shotMeters * balance.referenceOffLineShare,
    balance.referenceOffLineMinMeters,
    balance.referenceOffLineMeters,
  );
  const reference = { x: input.goal.x, y: input.goal.y + towardField * (offLine / 1.05) };
  const open = 1 - coveredShare(input.shooter, input.keeper, input.goal);
  const referenceOpen = 1 - coveredShare(input.shooter, reference, input.goal);
  if (referenceOpen <= 1e-6) return balance.minFactor;
  return clamp(open / referenceOpen, balance.minFactor, balance.maxFactor);
}

/** Where a keeper who comes out will be after `seconds` while the ball moves to `ball`. */
export function predictRushingKeeper(input: {
  keeper: AnglePoint;
  ball: AnglePoint;
  goal: AnglePoint;
  seconds: number;
}): AnglePoint {
  const balance = KEEPER_ANGLE_BALANCE;
  const dx = input.ball.x - input.keeper.x;
  const dy = input.ball.y - input.keeper.y;
  const gap = Math.hypot(dx, dy);
  if (gap <= balance.rushStopShort) return input.keeper;
  const step = Math.min(balance.rushSpeed * input.seconds, gap - balance.rushStopShort);
  const moved = { x: input.keeper.x + (dx / gap) * step, y: input.keeper.y + (dy / gap) * step };
  const towardField = input.ball.y < input.goal.y ? -1 : 1;
  const depth = clamp((moved.y - input.goal.y) * towardField, 0, balance.maxRushDepth);
  return { x: moved.x, y: input.goal.y + towardField * depth };
}

/** logic.md 25.17 D9–D11: how far defenders reach across the line of a shot. */
export const DEFENDER_COVER_BALANCE = Object.freeze({
  bodyHalfWidthMeters: 0.75,
  /** Extra reach of a leg thrown out by a defender close to the shooter. */
  legReachMeters: 0.75,
  legReachWithinMeters: 5,
  /** D10: the ball can be lifted over a defender who is further away. */
  heightShareNear: 0.95,
  heightShareMid: 0.8,
  heightShareFar: 0.6,
  nearMeters: 3,
  midMeters: 8,
});

/**
 * Share (0–1) of the goal the outfield defenders between the shooter and the
 * goal cover, height included; overlapping defenders count once (D11).
 */
export function getDefenderCoverage(input: {
  shooter: AnglePoint;
  goal: AnglePoint;
  defenders: AnglePoint[];
}): number {
  const balance = DEFENDER_COVER_BALANCE;
  const s = toMeters(input.shooter);
  const g = toMeters(input.goal);
  const ref = Math.atan2(g.y - s.y, g.x - s.x);
  const angleTo = (point: { x: number; y: number }) => {
    let angle = Math.atan2(point.y - s.y, point.x - s.x) - ref;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
  };
  const postA = angleTo({ x: g.x - KEEPER_ANGLE_BALANCE.halfGoalMeters, y: g.y });
  const postB = angleTo({ x: g.x + KEEPER_ANGLE_BALANCE.halfGoalMeters, y: g.y });
  const low = Math.min(postA, postB);
  const high = Math.max(postA, postB);
  if (high - low <= 1e-6) return 1;
  const goalDistance = Math.hypot(g.x - s.x, g.y - s.y);
  const intervals: Array<{ from: number; to: number; weight: number }> = [];
  for (const defender of input.defenders) {
    const d = toMeters(defender);
    const gap = Math.hypot(d.x - s.x, d.y - s.y);
    // Only defenders between the shooter and the goal line.
    if (gap < 0.3 || gap >= goalDistance) continue;
    const reach =
      balance.bodyHalfWidthMeters + (gap <= balance.legReachWithinMeters ? balance.legReachMeters : 0);
    const half = Math.atan(reach / gap);
    const centre = angleTo(d);
    const from = Math.max(low, centre - half);
    const to = Math.min(high, centre + half);
    if (to <= from) continue;
    const weight =
      gap <= balance.nearMeters
        ? balance.heightShareNear
        : gap <= balance.midMeters
          ? balance.heightShareMid
          : balance.heightShareFar;
    intervals.push({ from, to, weight });
  }
  if (!intervals.length) return 0;
  // Sweep: where defenders overlap, the best-placed one counts.
  const points = [...new Set(intervals.flatMap((item) => [item.from, item.to]))].sort((a, b) => a - b);
  let covered = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const mid = (points[index] + points[index + 1]) / 2;
    const weight = Math.max(
      0,
      ...intervals.filter((item) => item.from <= mid && item.to >= mid).map((item) => item.weight),
    );
    covered += (points[index + 1] - points[index]) * weight;
  }
  return clamp(covered / (high - low), 0, 1);
}
