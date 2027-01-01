/**
 * Sharing out the box for a cross (logic.md 25.58 AF8): near post, far post,
 * penalty spot and edge, one man each. Each place goes to the man it costs
 * least: his role's order of places (27.2) weighed against the metres he has to
 * run. The six-yard middle is only for a fifth man. Measured before: 1.6 of the
 * four places taken when the cross arrived, the far post in one cross out of ten.
 *
 * Pure rules: no state, no Math.random.
 */
import { metersBetween, PITCH } from "./match-pitch.util";

type Point = { x: number; y: number };

const X_METERS = PITCH.widthMeters / PITCH.coordinateMax;
const Y_METERS = PITCH.lengthMeters / PITCH.coordinateMax;

export const BOX_SPLIT_BALANCE = Object.freeze({
  /** AF8: one place further down his role's order weighs as much as this many metres. */
  orderMeters: 3,
  /** AF8: the six-yard middle (place 4) comes after the other four. */
  spareMeters: 12,
  /** AF8: a place that is not in his role's order is for nobody of that role. */
  spareSpot: 4,
  /** AF8: ball this far from the middle (units) and this near the goal line: a cross may come. */
  wideOffset: 20,
  maxBallDepth: 34,
  /** AF8: a man further than this from his place (units) hurries there. */
  hurryUnits: 4,
  /** AF8: a man this near the goal (m) and this close to its middle (m) can attack the cross. */
  arriveDepthMeters: 20,
  arriveHalfWidthMeters: 14,
  /** ...counting where his run takes him in this time (s). */
  arriveSeconds: 0.8,
  /** AF8: points per man more or fewer than the usual number, within these limits. */
  usualMen: 2,
  menPoints: 6,
  minPoints: -12,
  maxPoints: 10,
});

/** AF8: who takes which place. Places already taken are skipped; a man without one is left out. */
export function shareBoxPlaces(input: {
  players: { id: number; position: Point; preference: readonly number[] }[];
  spots: Point[];
  taken?: ReadonlySet<number>;
}): Map<number, number> {
  const balance = BOX_SPLIT_BALANCE;
  const pairs = input.players.flatMap((player) =>
    player.preference
      .filter((spot) => input.spots[spot] && !input.taken?.has(spot))
      .map((spot) => ({
        id: player.id,
        spot,
        cost:
          metersBetween(player.position, input.spots[spot]) +
          player.preference.indexOf(spot) * balance.orderMeters +
          (spot === balance.spareSpot ? balance.spareMeters : 0),
      })),
  );
  pairs.sort((left, right) => left.cost - right.cost || left.id - right.id || left.spot - right.spot);
  const places = new Map<number, number>();
  const used = new Set<number>();
  for (const pair of pairs) {
    if (places.has(pair.id) || used.has(pair.spot)) continue;
    places.set(pair.id, pair.spot);
    used.add(pair.spot);
  }
  return places;
}

/** AF8: how many could attack a cross played now. */
export function countCrossTargets(input: {
  players: { position: Point; velocity: Point }[];
  goalLineY: number;
}) {
  const balance = BOX_SPLIT_BALANCE;
  return input.players.filter((player) => {
    const soon = {
      x: player.position.x + player.velocity.x * balance.arriveSeconds,
      y: player.position.y + player.velocity.y * balance.arriveSeconds,
    };
    return (
      Math.abs(soon.y - input.goalLineY) * Y_METERS <= balance.arriveDepthMeters &&
      Math.abs(soon.x - 50) * X_METERS <= balance.arriveHalfWidthMeters
    );
  }).length;
}

/** AF8: points for the cross now: it waits for the box to fill, and comes when it is full. */
export function getCrossFillPoints(input: { men: number; vision: number }) {
  const balance = BOX_SPLIT_BALANCE;
  const reading = 0.5 + 0.5 * Math.max(0, Math.min(1, (input.vision - 45) / 45));
  return (
    reading *
    Math.max(
      balance.minPoints,
      Math.min(balance.maxPoints, (input.men - balance.usualMen) * balance.menPoints),
    )
  );
}

/** AF8: a cross may come any moment: the men for the box hurry to their places. */
export function isCrossComing(ball: Point, goalLineY: number) {
  const balance = BOX_SPLIT_BALANCE;
  return (
    Math.abs(ball.x - 50) >= balance.wideOffset &&
    Math.abs(ball.y - goalLineY) <= balance.maxBallDepth
  );
}
