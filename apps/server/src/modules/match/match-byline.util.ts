/**
 * To the byline and back (logic.md 25.58 AF6–AF7). Measured before: in the final
 * third the full back stood more than 4 m inside the winger in two decisions out
 * of three, and yet the winger came to the byline twice a match and cut the ball
 * back once in ten matches.
 *
 * AF6: with the room outside and behind the full back he goes for the byline, a
 * chance drawn at every decision from reading, legs and dribbling. AF7: there he
 * looks for the man who arrives behind the line of defenders.
 *
 * Pure rules: no state, no Math.random.
 */
import { getPathOpenness, type BoxEntryRunner } from "./match-box-entry.util";
import { PITCH } from "./match-pitch.util";

type Point = { x: number; y: number };

export const BYLINE_BALANCE = Object.freeze({
  /** AF6: on the flank (units from the middle) and this deep (units from the goal line). */
  minOffCentre: 18,
  minDepth: 12,
  maxDepth: 34,
  /** AF6: he heads for a spot this far from the goal line and at least this far out (units). */
  targetDepth: 8,
  targetOffCentre: 30,
  /** AF6: further out than the full back by this much (units), inside the touchline. */
  outsideUnits: 7,
  maxOffCentre: 44,
  /** AF6: width of the lane he needs on each side (m). */
  laneHalfMeters: 2,
  /** AF6: chance on a fully open way, and what moves it, per (rating − 70) / 100. */
  baseShare: 0.75,
  speed: 0.5,
  dribbling: 0.35,
  awareness: 0.35,
  /** AF6: a player who loves to come inside goes outside less (per unit above 1). */
  cutInside: 0.5,
  minShare: 0.15,
  maxShare: 0.9,
  /** AF6: what the lane and the run are worth against the other ones. */
  laneBonus: 1.5,
  carryPoints: 18,
  /** AF7: this near the goal line (units) the ball can be pulled back (was 12). */
  cutBackDepth: 15,
  /** AF7: at most this many points for the cut-back... */
  cutBackPoints: 80,
  /** ...full for a chance of this xG at the other end. */
  cutBackXg: 0.07,
});

/** AF6: how open the way round the full back is (0–1) and where it leads. */
export function getBylineLane(input: {
  carrier: BoxEntryRunner & { dribbling: number };
  /** Outfield opponents. */
  opponents: BoxEntryRunner[];
  direction: -1 | 1;
}): { openness: number; target: Point | null } {
  const balance = BYLINE_BALANCE;
  const from = input.carrier.position;
  const goalLineY = PITCH.attackingGoalLineY[input.direction === -1 ? "home" : "away"];
  const depth = (goalLineY - from.y) * input.direction;
  const offCentre = Math.abs(from.x - 50);
  if (offCentre < balance.minOffCentre || depth < balance.minDepth || depth > balance.maxDepth) {
    return { openness: 0, target: null };
  }
  const flank = from.x < 50 ? -1 : 1;
  // The man he has to get round: the nearest one between him and the byline.
  const guard = input.opponents
    .filter((opponent) => (opponent.position.y - from.y) * input.direction > -1)
    .map((opponent) => ({
      out: (opponent.position.x - 50) * flank,
      gap: Math.hypot(opponent.position.x - from.x, opponent.position.y - from.y),
    }))
    .sort((left, right) => left.gap - right.gap)[0];
  const wanted = Math.max(
    balance.targetOffCentre,
    guard && guard.gap < 14 ? guard.out + balance.outsideUnits : 0,
    offCentre - 6,
  );
  const target = {
    x: 50 + flank * Math.min(balance.maxOffCentre, wanted),
    y: goalLineY - input.direction * balance.targetDepth,
  };
  const openness = getPathOpenness({
    carrier: input.carrier,
    opponents: input.opponents,
    target,
    corridorHalfMeters: balance.laneHalfMeters,
  });
  return { openness, target };
}

/** AF6: chance that he takes the way round the outside. */
export function getBylineChance(input: {
  openness: number;
  speed: number;
  dribbling: number;
  attackAwareness: number;
  /** Personality: 1 is neutral. */
  cutInsideBias?: number;
}) {
  const balance = BYLINE_BALANCE;
  const share =
    balance.baseShare +
    (balance.speed * (input.speed - 70) +
      balance.dribbling * (input.dribbling - 70) +
      balance.awareness * (input.attackAwareness - 70)) /
      100 -
    balance.cutInside * ((input.cutInsideBias ?? 1) - 1);
  return clamp01(input.openness) * Math.min(balance.maxShare, Math.max(balance.minShare, share));
}

/** AF7: points for the cut-back, by the chance the receiver gets from it. */
export function getCutBackBonus(input: { expectedChanceXg: number; vision: number }) {
  const balance = BYLINE_BALANCE;
  return (
    balance.cutBackPoints *
    clamp01(input.expectedChanceXg / balance.cutBackXg) *
    (0.6 + 0.4 * clamp01((input.vision - 45) / 45))
  );
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
