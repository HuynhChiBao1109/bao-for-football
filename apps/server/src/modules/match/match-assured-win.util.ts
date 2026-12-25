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
 * The promise is kept within ninety minutes and the added time: the referee
 * never waits for a goal. While a goal is overdue the assured side presses:
 * each frame is the best of a few rolls for it, so the ball gets to the goal.
 * Its players are on form and the others are not until the goal comes (only
 * inside the frame: the snapshot keeps everybody's own stats). Late in the match
 * a few rolls are also played some frames ahead, and one that ends in a goal is
 * followed.
 *
 * `by` is the margin that is promised (`chac_thang: 3`). Its goals are due one
 * after another: the k-th of N from k/N of the minutes below, so a wide win is
 * built up over the match instead of in its last minutes.
 */
import { MATCH_CLOCK_SECONDS } from "./match-constants";
import { EMatchEvent } from "./enums";
import type { MatchNextTickResult, MatchRenderPlayer, MatchSnapshot, Side } from "./match-types";

const MATCH_MINUTE_SECONDS = MATCH_CLOCK_SECONDS / 90;

export const ASSURED_WIN_BALANCE = Object.freeze({
  /** From here on a shot of the assured side goes in while it is short of the promised lead. */
  shotsScoreFromMinute: 55,
  /** From here on any frame it has the ball near goal may become the goal. */
  forceGoalFromMinute: 75,
  /** Distance to the goal line (pitch units, 0–100) that counts as "near goal". */
  forceGoalMaxDistance: 32,
  goalRolls: 80,
  forceGoalRolls: 40,
  /** While a goal is overdue: the frame that helps most of this many rolls… */
  pressRolls: 6,
  /** …and of this many from this minute on. */
  latePressRolls: 16,
  latePressFromMinute: 84,
  /** Still short from this minute on: this many rolls are played this many frames ahead. */
  planFromMinute: 78,
  planRolls: 8,
  planFrames: 12,
  /** Form while a goal is overdue, and from `planFromMinute` on (0 = everybody's own stats, 1 = all the way). */
  overdueForm: 0.5,
  lateForm: 1,
  /** The stats form moves the two sides toward. */
  onFormStat: 95,
  offFormStat: 40,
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

/** How much the assured side is on form in the frame after `latest` (0–1): only while a goal is overdue. */
export function getAssuredForm(latest: MatchSnapshot | null, assured: AssuredWin): number {
  if (!latest) return 0;
  const { side, by } = readAssured(assured);
  const lead = leadOf(latest, side);
  const minute = Number(latest.second ?? 0) / MATCH_MINUTE_SECONDS;
  if (lead >= by) return 0;
  if (minute >= ASSURED_WIN_BALANCE.planFromMinute) return ASSURED_WIN_BALANCE.lateForm;
  return lead < dueLead(by, minute, ASSURED_WIN_BALANCE.forceGoalFromMinute) ? ASSURED_WIN_BALANCE.overdueForm : 0;
}

/** The lineup as it plays with `form`: up for the assured side, down for the other. Stamina is left alone. */
export function withForm(players: MatchRenderPlayer[], isAssured: boolean, form: number): MatchRenderPlayer[] {
  const target = isAssured ? ASSURED_WIN_BALANCE.onFormStat : ASSURED_WIN_BALANCE.offFormStat;
  return players.map((player) => {
    const stats = { ...player.stats } as Record<string, unknown>;
    for (const [key, value] of Object.entries(stats)) {
      if (key === "stamina" || typeof value !== "number") continue;
      if (isAssured ? value < target : value > target) stats[key] = value + (target - value) * form;
    }
    return { ...player, stats: stats as MatchRenderPlayer["stats"] };
  });
}

/** Everybody's own stats back in the frame that was played with `withForm`. */
export function restoreStats(snapshot: MatchSnapshot, own: MatchRenderPlayer[]) {
  const statsById = new Map(own.map((player) => [player.userPlayerId, player.stats]));
  for (const player of [...snapshot.homePlayers, ...snapshot.awayPlayers]) {
    player.stats = statsById.get(player.userPlayerId) ?? player.stats;
  }
}

type Roll = (seedOffset: number) => MatchNextTickResult | null;
/** The frames that follow when the match is played on with this roll, one after another. */
type PlayOn = (seedOffset: number) => Iterable<MatchSnapshot>;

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
  playOn?: PlayOn,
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

  if (playOn && minute >= ASSURED_WIN_BALANCE.planFromMinute) {
    const offset = findRollToGoal(playOn, latest.assuredRoll, side, before);
    const next = offset == null ? null : roll(offset);
    if (next) {
      next.snapshot.assuredRoll = offset;
      return next;
    }
  }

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
    const goal = findRoll(roll, ASSURED_WIN_BALANCE.forceGoalRolls, scores);
    if (goal) return goal;
  }
  if (before < dueLead(by, minute, ASSURED_WIN_BALANCE.forceGoalFromMinute)) {
    const rolls =
      minute >= ASSURED_WIN_BALANCE.latePressFromMinute
        ? ASSURED_WIN_BALANCE.latePressRolls
        : ASSURED_WIN_BALANCE.pressRolls;
    return pressOn(roll, rolls, first, side, before);
  }
  return first;
}

/** A roll that ends in a goal of `side` within the frames looked ahead: the one being followed, else the first found. */
function findRollToGoal(playOn: PlayOn, followed: number | undefined, side: Side, before: number) {
  const { planRolls, planFrames } = ASSURED_WIN_BALANCE;
  const leadsToGoal = (offset: number) => {
    let frames = 0;
    for (const snapshot of playOn(offset)) {
      const lead = leadOf(snapshot, side);
      if (lead !== before) return lead > before;
      frames += 1;
      if (frames >= planFrames) return false;
    }
    return false;
  };
  if (followed != null && leadsToGoal(followed)) return followed;
  for (let offset = 0; offset <= planRolls; offset += 1) {
    if (offset !== followed && leadsToGoal(offset)) return offset;
  }
  return null;
}

/** How much a frame helps the pressing side: a goal, then a shot or a penalty, then the ball nearer to goal. */
function getPressValue(next: MatchNextTickResult, side: Side, before: number) {
  const { snapshot, event } = next;
  const lead = leadOf(snapshot, side);
  if (lead !== before) return lead > before ? 1000 : -1000;
  const goalLine = side === "home" ? 4 : 96;
  const isOurs = snapshot.possession === side;
  const nearness = 100 - Math.abs(Number(snapshot.ball.y) - goalLine);
  if (!isOurs) return nearness * 0.2;
  const isChance = event.event === EMatchEvent.PENALTY || SHOT_EVENTS.has(event.event);
  return 100 + nearness + (isChance ? 60 : 0);
}

function pressOn(roll: Roll, rolls: number, first: MatchNextTickResult, side: Side, before: number) {
  let best = first;
  let bestValue = getPressValue(first, side, before);
  for (let offset = 1; offset <= rolls; offset += 1) {
    const next = roll(offset);
    if (!next) continue;
    const value = getPressValue(next, side, before);
    if (value > bestValue) {
      best = next;
      bestValue = value;
    }
  }
  return best;
}

function findRoll(roll: Roll, rolls: number, accepts: (next: MatchNextTickResult) => boolean) {
  for (let offset = 1; offset <= rolls; offset += 1) {
    const next = roll(offset);
    if (next && accepts(next)) return next;
  }
  return null;
}
