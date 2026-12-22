import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS } from "./match-constants";
import { clamp } from "./match-geometry.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type { GoalBeatenReason, MatchShotHeight } from "./match-types";

/**
 * logic.md 25.40 GK4: a goal has to beat the keeper's reach where everybody can
 * see it. Nothing here decides an outcome (GK1): the goal is already scored,
 * only the height the shot is drawn with and the spot the keeper ends on change.
 */
export const BEATEN_KEEPER_BALANCE = Object.freeze({
  /**
   * A low or mid ball whose path passes nearer than this to where the keeper
   * stands cannot be drawn going past him: it is drawn high instead (GK4b), or
   * he is drawn diving the wrong way (GK7).
   */
  reachMeters: 3.5,
  /** GK4a: his body centre stops this far from the ball's path. */
  bodyGapMeters: 3,
  /** Snapshots round positions to 0.01 units (about 1 cm): the gap must survive that. */
  roundingMarginMeters: 0.02,
  /** A dive the engine did not play (direct free kick) carries him at most this far. */
  shownDiveMeters: 2.6,
  /** GK7: the path passes this near where he stood, or nearer: the highest base chance. */
  wrongWayNearMeters: 1.2,
  /** GK7: base chance of a wrong-way dive at `wrongWayNearMeters` and nearer. */
  wrongWayNearChance: 0.55,
  /** GK7: base chance at `reachMeters`; it falls evenly in between. */
  wrongWayFarChance: 0.25,
  /** GK7: every point of (shooter's finishing - keeper's reflexes) adds this. */
  wrongWayStatWeight: 0.004,
  wrongWayMinChance: 0.15,
  wrongWayMaxChance: 0.7,
  /** GK7: a wrong-way dive is at least this long sideways, so that it reads as a dive. */
  wrongWayMinDiveMeters: 1.6,
  /** GK7: when the gap needs a longer dive than this, the goal is drawn as `power`. */
  wrongWayMaxDiveMeters: 3.6,
  /** GK7: a path that passes this near his centre has no side; the hash picks one. */
  wrongWayCentreMeters: 0.15,
  /** The posts of the engine's goal stand at x = 50 +- this (the shot zones' posts). */
  postOffsetUnits: 8.5,
  /** GK7: his dive may end this far outside a post, no further. */
  wrongWayPostMarginMeters: 1,
});

const X_METERS = PITCH_WIDTH_METERS / 100;
const Y_METERS = PITCH_LENGTH_METERS / 100;

type Meters = { x: number; y: number };

const toMeters = (point: TrajectoryPoint): Meters => ({
  x: point.x * X_METERS,
  y: point.y * Y_METERS,
});

function nearestOnSegment(point: Meters, start: Meters, end: Meters): Meters {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const share =
    lengthSquared > 1e-9
      ? clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1)
      : 0;
  return { x: start.x + dx * share, y: start.y + dy * share };
}

/** The point of the drawn path that is nearest to `point` (both in metres) and how far it is. */
function getNearestOnPath(path: TrajectoryPoint[], point: TrajectoryPoint) {
  const spot = toMeters(point);
  const points = path.map(toMeters);
  let nearest: Meters | null = points.length === 1 ? points[0] : null;
  let gap = nearest
    ? Math.hypot(spot.x - nearest.x, spot.y - nearest.y)
    : Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index += 1) {
    const candidate = nearestOnSegment(spot, points[index - 1], points[index]);
    const candidateGap = Math.hypot(spot.x - candidate.x, spot.y - candidate.y);
    if (candidateGap < gap) {
      gap = candidateGap;
      nearest = candidate;
    }
  }
  return { gap, nearest, spot };
}

/** Shortest distance (m) between a point and the path the ball is drawn along. */
export function getShotPathGapMeters(path: TrajectoryPoint[], point: TrajectoryPoint): number {
  return getNearestOnPath(path, point).gap;
}

/** `point` moved at most `meters` toward `target`. */
function stepToward(point: TrajectoryPoint, target: TrajectoryPoint, meters: number) {
  const from = toMeters(point);
  const to = toMeters(target);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length <= meters || length < 1e-6) return { x: target.x, y: target.y };
  const share = meters / length;
  return { x: point.x + (target.x - point.x) * share, y: point.y + (target.y - point.y) * share };
}

/**
 * logic.md 25.40 GK7: the chance that a goal aimed low or mid inside the
 * keeper's reach is drawn as a dive the wrong way. A ball that goes in through
 * the spot he has just left usually means he went early; near the edge of his
 * reach he usually goes the right way and is beaten by the pace. A better
 * finisher sends him the wrong way more often, sharper reflexes less often.
 */
export function getWrongWayChance(input: {
  /** Path to where he stood when the ball was struck (m). */
  standGapMeters: number;
  /** The shooter's `stats.finish`. */
  finishing: number;
  /** The keeper's `stats.gkReflex`. */
  reflexes: number;
}): number {
  const balance = BEATEN_KEEPER_BALANCE;
  const share = clamp(
    (input.standGapMeters - balance.wrongWayNearMeters) /
      (balance.reachMeters - balance.wrongWayNearMeters),
    0,
    1,
  );
  const base =
    balance.wrongWayNearChance + (balance.wrongWayFarChance - balance.wrongWayNearChance) * share;
  return clamp(
    base + (input.finishing - input.reflexes) * balance.wrongWayStatWeight,
    balance.wrongWayMinChance,
    balance.wrongWayMaxChance,
  );
}

/**
 * GK7: a number in [0, 1) from values a replay repeats: the frame's tick as the
 * match seed shifts it, the frame id and the shooter. It is a hash of its own.
 * None of the engine's draws is taken or moved by it, so every outcome and
 * every later frame stay as they are (GK1).
 */
export function getWrongWayRoll(
  seedTick: number,
  frameId: number,
  shooterId: number,
  salt = 0,
): number {
  let hash = 0x9e3779b9;
  for (const value of [seedTick, frameId, shooterId, salt]) {
    hash ^= Math.floor(Number(value) || 0) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
    hash ^= hash >>> 16;
  }
  return (hash >>> 0) / 4294967296;
}

/** GK7: what decides between a dive the wrong way and a ball too firm for him. */
export type WrongWayInput = {
  /** The shooter's `stats.finish`. */
  finishing: number;
  /** The keeper's `stats.gkReflex`. */
  reflexes: number;
  /** From `getWrongWayRoll`: under the chance, he goes the wrong way. */
  roll: number;
  /** From `getWrongWayRoll`: the side he goes to when the ball comes straight at him. */
  sideRoll: number;
};

/**
 * GK7: where a dive away from the ball ends. As long sideways as the dive the
 * engine played (at least `wrongWayMinDiveMeters`), longer when the gap to the
 * ball's path needs it. Null: no such dive leaves the gap, or it would end
 * well outside the goal.
 */
function getWrongWaySpot(input: {
  path: TrajectoryPoint[];
  stand: TrajectoryPoint;
  /** Where the engine's dive, toward the ball, ended. */
  dive: TrajectoryPoint;
  sideRoll: number;
}): TrajectoryPoint | null {
  const balance = BEATEN_KEEPER_BALANCE;
  const { nearest, spot: stand } = getNearestOnPath(input.path, input.stand);
  if (!nearest) return null;
  const offsetMeters = nearest.x - stand.x;
  const ballSide =
    Math.abs(offsetMeters) < balance.wrongWayCentreMeters
      ? input.sideRoll < 0.5
        ? -1
        : 1
      : Math.sign(offsetMeters);
  const at = (meters: number) => ({
    x: input.stand.x - (ballSide * meters) / X_METERS,
    y: input.dive.y,
  });
  const gapAt = (meters: number) => getShotPathGapMeters(input.path, at(meters));
  const keptGap = balance.bodyGapMeters + balance.roundingMarginMeters;
  const longest = balance.wrongWayMaxDiveMeters;
  const shortest = Math.min(
    longest,
    Math.max(Math.abs(input.dive.x - input.stand.x) * X_METERS, balance.wrongWayMinDiveMeters),
  );
  if (gapAt(longest) < keptGap) return null;
  let reached: number = longest;
  if (gapAt(shortest) >= keptGap) {
    reached = shortest;
  } else {
    // Along the goal line, the shortest dive that leaves the gap.
    let short = shortest;
    for (let step = 0; step < 24; step += 1) {
      const middle = (short + reached) / 2;
      if (gapAt(middle) >= keptGap) reached = middle;
      else short = middle;
    }
  }
  const end = at(reached);
  const outsidePost =
    Math.abs(end.x - 50) - balance.postOffsetUnits > balance.wrongWayPostMarginMeters / X_METERS;
  return outsidePost ? null : end;
}

export type BeatenKeeperView = {
  /** GK4b: a low or mid ball that passes too near him is raised to `high`. */
  height: MatchShotHeight;
  reason: GoalBeatenReason;
  /** Where the keeper is drawn at the end of the frame; null: where the engine left him. */
  spot: TrajectoryPoint | null;
  /** Path to where he stood at the shot (m): what picked (a) or (b). */
  standGapMeters: number;
};

/**
 * GK4: how a goal beats the keeper.
 * (a) wide: a low or mid ball at least `reachMeters` from where he stands. He
 *     dives at it and stops `bodyGapMeters` short of its path.
 * (b) high: a high ball or a chip, or a low or mid ball that passes nearer.
 *     He dives as the engine played it and the ball goes over his hands.
 *     The reason says which: `high` and `chip` were aimed there; `power` was
 *     aimed low or mid and is only drawn high, too firm for him to hold down.
 * GK7: a low or mid ball that passes nearer is, by chance, drawn the other
 *     way instead (`wrong_way`): it keeps its height and he dives away from it.
 */
export function resolveBeatenKeeper(input: {
  height: MatchShotHeight;
  /** The ball's drawn path, from the strike to where it rests in the net. */
  path: TrajectoryPoint[];
  /** Where the keeper stood when the ball was struck. */
  stand: TrajectoryPoint;
  /** Where the engine's dive left him; null when he did not dive. */
  dived: TrajectoryPoint | null;
  /** A dive the engine did not play: where it would take him. */
  diveTarget?: TrajectoryPoint | null;
  /** GK7. Left out: he is never drawn going the wrong way (a penalty keeps its own guess). */
  wrongWay?: WrongWayInput | null;
}): BeatenKeeperView {
  const balance = BEATEN_KEEPER_BALANCE;
  const standGapMeters = getShotPathGapMeters(input.path, input.stand);
  const shownDive =
    input.dived == null && input.diveTarget
      ? stepToward(input.stand, input.diveTarget, balance.shownDiveMeters)
      : null;
  const isFlat = input.height === "low" || input.height === "mid";
  if (!isFlat || standGapMeters < balance.reachMeters) {
    // GK7: only a keeper who dives can dive the wrong way (not one frozen by a Kaiser Shot).
    const dive = input.dived ?? shownDive;
    if (isFlat && input.wrongWay && dive) {
      const chance = getWrongWayChance({
        standGapMeters,
        finishing: input.wrongWay.finishing,
        reflexes: input.wrongWay.reflexes,
      });
      const spot =
        input.wrongWay.roll < chance
          ? getWrongWaySpot({
              path: input.path,
              stand: input.stand,
              dive,
              sideRoll: input.wrongWay.sideRoll,
            })
          : null;
      if (spot) return { height: input.height, reason: "wrong_way", spot, standGapMeters };
    }
    return {
      height: input.height === "chip" ? "chip" : "high",
      reason: input.height === "chip" ? "chip" : isFlat ? "power" : "high",
      spot: shownDive,
      standGapMeters,
    };
  }

  const end = input.dived ?? shownDive;
  if (!end || getShotPathGapMeters(input.path, end) >= balance.bodyGapMeters) {
    // He did not dive, or the dive already ends short of the ball.
    return { height: input.height, reason: "wide", spot: shownDive, standGapMeters };
  }
  // Along his own dive, the last spot that still leaves the gap. `near` always
  // keeps it: he starts at least `reachMeters` away.
  const keptGap = balance.bodyGapMeters + balance.roundingMarginMeters;
  let near = 0;
  let far = 1;
  const at = (share: number) => ({
    x: input.stand.x + (end.x - input.stand.x) * share,
    y: input.stand.y + (end.y - input.stand.y) * share,
  });
  for (let step = 0; step < 24; step += 1) {
    const middle = (near + far) / 2;
    if (getShotPathGapMeters(input.path, at(middle)) >= keptGap) near = middle;
    else far = middle;
  }
  return { height: input.height, reason: "wide", spot: at(near), standGapMeters };
}

/**
 * logic.md 25.40 GK6: the reason a goal label ends with. Unaccented like every
 * other label of the engine; the client writes its own text from
 * `highlight.goalReason`.
 */
export function getGoalReasonLabel(reason: GoalBeatenReason): string {
  switch (reason) {
    case "chip":
      return "lop qua dau thu mon";
    case "high":
      return "vao goc cao, vuot tam tay thu mon";
    case "power":
      // Aimed low or mid and drawn rising past his hands: no top corner is named.
      return "sut cang, vuot tam tay thu mon";
    case "wrong_way":
      return "thu mon do sai huong";
    default:
      return "sat cot, ngoai tam voi thu mon";
  }
}
