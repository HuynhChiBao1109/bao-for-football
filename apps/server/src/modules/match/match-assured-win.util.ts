/**
 * logic.md 1.8 S15: a story stage the manager cannot lose (`chac_thang: co`).
 *
 * Nothing is scripted. When a frame would break the promise, the same engine
 * plays that frame again with another roll of the dice, until it keeps it: a
 * goal that would cost the lead becomes the save, block or miss the engine
 * gives for another roll, and late in a match that is not being won the assured
 * side's shots are rolled again until one goes in. Every frame shown is
 * therefore a normal frame of the engine. A match without an assured side never
 * comes through here.
 */
import { MATCH_CLOCK_SECONDS } from "./match-constants";
import { EMatchEvent } from "./enums";
import type { MatchNextTickResult, MatchSnapshot, Side } from "./match-types";

const MATCH_MINUTE_SECONDS = MATCH_CLOCK_SECONDS / 90;

export const ASSURED_WIN_BALANCE = Object.freeze({
  /** From here on a shot of the assured side goes in while it is not ahead. */
  shotsScoreFromMinute: 55,
  /** From here on any frame it has the ball near goal may become the goal. */
  forceGoalFromMinute: 75,
  /** Distance to the goal line (pitch units, 0–100) that counts as "near goal". */
  forceGoalMaxDistance: 32,
  /** The final whistle waits for the winning goal, but never past this tick (a full match is about 400). */
  holdUntilTick: 2400,
  goalRolls: 80,
  forceGoalRolls: 40,
});

type Roll = (seedOffset: number) => MatchNextTickResult | null;

function leadOf(snapshot: Pick<MatchSnapshot, "homeScore" | "awayScore">, side: Side) {
  const lead = Number(snapshot.homeScore ?? 0) - Number(snapshot.awayScore ?? 0);
  return side === "home" ? lead : -lead;
}

const SHOT_EVENTS = new Set<EMatchEvent>([
  EMatchEvent.SHOOT,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.BLOCK,
]);

/** `roll(k)`: the frame with the k-th other roll of the dice; `roll(0)` is the normal frame. */
export function playAssuredFrame(
  latest: MatchSnapshot | null,
  side: Side,
  roll: Roll,
): MatchNextTickResult | null {
  const first = roll(0);
  if (!first || !latest) return first;
  const before = leadOf(latest, side);
  const after = leadOf(first.snapshot, side);

  // The other side scores: only when the lead survives it.
  if (after < before && after < 1) {
    return findRoll(roll, ASSURED_WIN_BALANCE.goalRolls, (next) => leadOf(next.snapshot, side) >= before) ?? first;
  }
  if (before >= 1 || after > before) return first;

  const minute = Number(latest.second ?? 0) / MATCH_MINUTE_SECONDS;
  const scores = (next: MatchNextTickResult) => leadOf(next.snapshot, side) > before;
  if (
    minute >= ASSURED_WIN_BALANCE.shotsScoreFromMinute &&
    SHOT_EVENTS.has(first.event.event) &&
    first.snapshot.highlight?.teamSide === side
  ) {
    const goal = findRoll(roll, ASSURED_WIN_BALANCE.goalRolls, scores);
    if (goal) return goal;
  }
  const goalLine = side === "home" ? 4 : 96;
  if (
    minute >= ASSURED_WIN_BALANCE.forceGoalFromMinute &&
    latest.possession === side &&
    Math.abs(Number(latest.ball.y) - goalLine) <= ASSURED_WIN_BALANCE.forceGoalMaxDistance
  ) {
    return findRoll(roll, ASSURED_WIN_BALANCE.forceGoalRolls, scores) ?? first;
  }
  return first;
}

function findRoll(roll: Roll, rolls: number, accepts: (next: MatchNextTickResult) => boolean) {
  for (let offset = 1; offset <= rolls; offset += 1) {
    const next = roll(offset);
    if (next && accepts(next)) return next;
  }
  return null;
}

/** Full time waits for the winning goal: the clock stands at 90 and play goes on. */
export function holdsFullTime(latest: MatchSnapshot, side: Side | null | undefined) {
  if (!side || leadOf(latest, side) >= 1) return false;
  return Number(latest.tick) < ASSURED_WIN_BALANCE.holdUntilTick;
}
