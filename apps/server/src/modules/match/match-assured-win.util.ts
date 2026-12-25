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
 *
 * `by` is the margin that is promised (`chac_thang: 3`). Its goals are due one
 * after another: the k-th of N from k/N of the minutes below, so a wide win is
 * built up over the match instead of in its last minutes.
 */
import { MATCH_CLOCK_SECONDS } from "./match-constants";
import { EMatchEvent } from "./enums";
import type { MatchNextTickResult, MatchSnapshot, Side } from "./match-types";

const MATCH_MINUTE_SECONDS = MATCH_CLOCK_SECONDS / 90;

export const ASSURED_WIN_BALANCE = Object.freeze({
  /** From here on a shot of the assured side goes in while it is short of the promised lead. */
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

/** The side that is certain to win, and by at least how many goals. A bare side (stored before `by`): by 1. */
export type AssuredWin = Side | { side: Side; by: number };

function readAssured(assured: AssuredWin): { side: Side; by: number } {
  return typeof assured === "string" ? { side: assured, by: 1 } : assured;
}

/** How many goals of the promised lead are due at `minute` when the last one is due from `lastFrom`. */
function dueLead(by: number, minute: number, lastFrom: number) {
  return Math.min(by, Math.floor((minute * by) / lastFrom));
}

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
  assured: AssuredWin,
  roll: Roll,
): MatchNextTickResult | null {
  const { side, by } = readAssured(assured);
  const first = roll(0);
  if (!first || !latest) return first;
  const before = leadOf(latest, side);
  const after = leadOf(first.snapshot, side);
  const minute = Number(latest.second ?? 0) / MATCH_MINUTE_SECONDS;

  // The other side scores: only when a lead, and the part of the promise already due, survive it.
  if (after < before && after < Math.max(1, dueLead(by, minute, ASSURED_WIN_BALANCE.forceGoalFromMinute))) {
    return findRoll(roll, ASSURED_WIN_BALANCE.goalRolls, (next) => leadOf(next.snapshot, side) >= before) ?? first;
  }
  if (before >= by || after > before) return first;

  const scores = (next: MatchNextTickResult) => leadOf(next.snapshot, side) > before;
  if (
    before < dueLead(by, minute, ASSURED_WIN_BALANCE.shotsScoreFromMinute) &&
    SHOT_EVENTS.has(first.event.event) &&
    first.snapshot.highlight?.teamSide === side
  ) {
    const goal = findRoll(roll, ASSURED_WIN_BALANCE.goalRolls, scores);
    if (goal) return goal;
  }
  const goalLine = side === "home" ? 4 : 96;
  if (
    before < dueLead(by, minute, ASSURED_WIN_BALANCE.forceGoalFromMinute) &&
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

/** Full time waits for the promised lead: the clock stands at 90 and play goes on. */
export function holdsFullTime(latest: MatchSnapshot, assured: AssuredWin | null | undefined) {
  if (!assured) return false;
  const { side, by } = readAssured(assured);
  if (leadOf(latest, side) >= by) return false;
  return Number(latest.tick) < ASSURED_WIN_BALANCE.holdUntilTick;
}
