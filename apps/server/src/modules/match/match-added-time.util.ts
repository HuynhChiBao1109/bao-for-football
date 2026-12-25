/**
 * logic.md 25.43: added time. The referee counts what each half loses to goals,
 * cards, substitutions and dead balls; at 45:00 and 90:00 the board shows whole
 * minutes, and the half goes on that long before he may blow (25.16).
 */
import { MATCH_CLOCK_SECONDS } from "./match-constants";
import { EMatchEvent } from "./enums";
import { createDeterministicSkillRandom } from "./match-random.util";
import type { MatchAddedTime, MatchSnapshot } from "./match-types";

/** Clock seconds in one match minute. */
export const MATCH_MINUTE_SECONDS = MATCH_CLOCK_SECONDS / 90;

export const ADDED_TIME_BALANCE = Object.freeze({
  /** BG1: match seconds a half loses by itself, and with each of these. */
  base: 20,
  goal: 35,
  penalty: 40,
  redCard: 40,
  yellowCard: 15,
  /** One stoppage used to substitute, however many come on. */
  substitutionWindow: 25,
  foul: 6,
  corner: 5,
  throwIn: 2,
  goalKick: 3,
  /** BG2: how far the referee's own count is off, either way (match seconds). */
  judgement: 30,
  /** BG2: [fewest, most] minutes on the board. */
  firstHalf: [1, 5] as const,
  secondHalf: [2, 8] as const,
});

type Half = MatchAddedTime["half"];

export function getHalfOfPhase(phase: MatchSnapshot["phase"]): Half {
  return phase === "first_half" || phase === "half_time" ? 1 : 2;
}

/** Clock second of 45:00 or 90:00. */
export function getRegularEndSecond(half: Half): number {
  return half === 1 ? MATCH_CLOCK_SECONDS / 2 : MATCH_CLOCK_SECONDS;
}

/**
 * BG3: clock second at which the time of the half being played is up, or null
 * while the board has not been shown: until then nobody blows.
 */
export function getHalfEndSecond(snapshot: Pick<MatchSnapshot, "phase" | "addedTime">): number | null {
  const half = getHalfOfPhase(snapshot.phase);
  const added = snapshot.addedTime;
  if (added?.half !== half || added.minutes == null) return null;
  return getRegularEndSecond(half) + added.minutes * MATCH_MINUTE_SECONDS;
}

/** "34", or "90+2" in the second minute past 90:00. */
export function getMatchMinuteLabel(clockSecond: number, phase: MatchSnapshot["phase"]): string {
  const half = getHalfOfPhase(phase);
  const over = clockSecond - getRegularEndSecond(half);
  if (over <= 0) return String(Math.max(1, Math.floor(clockSecond / MATCH_MINUTE_SECONDS)));
  return `${half * 45}+${Math.floor(over / MATCH_MINUTE_SECONDS) + 1}`;
}

function countCards(snapshot: MatchSnapshot | null, card: "yellow" | "red") {
  if (!snapshot) return 0;
  return [...snapshot.homePlayers, ...snapshot.awayPlayers].filter((player) => player.card === card).length;
}

function countSubstitutionWindows(snapshot: MatchSnapshot | null) {
  return (
    (snapshot?.substitutions?.home.subWindowsUsed ?? 0) + (snapshot?.substitutions?.away.subWindowsUsed ?? 0)
  );
}

/** BG1: match seconds lost in the frame `next`, played after `latest`. */
export function getLostSeconds(latest: MatchSnapshot | null, next: MatchSnapshot): number {
  const balance = ADDED_TIME_BALANCE;
  const goalsOf = (snapshot: MatchSnapshot | null) =>
    Number(snapshot?.homeScore ?? 0) + Number(snapshot?.awayScore ?? 0);
  let lost = Math.max(0, goalsOf(next) - goalsOf(latest)) * balance.goal;
  // A second yellow turns the card red; a player sent off leaves the lists in the next frame.
  lost += Math.max(0, countCards(next, "yellow") - countCards(latest, "yellow")) * balance.yellowCard;
  lost += Math.max(0, countCards(next, "red") - countCards(latest, "red")) * balance.redCard;
  lost +=
    Math.max(0, countSubstitutionWindows(next) - countSubstitutionWindows(latest)) * balance.substitutionWindow;

  const event = next.highlight?.event ?? null;
  if (event !== (latest?.highlight?.event ?? null)) {
    if (event === EMatchEvent.FOUL) lost += balance.foul;
    else if (event === EMatchEvent.PENALTY) lost += balance.penalty;
    else if (event === EMatchEvent.CORNER_KICK) lost += balance.corner;
    else if (event === EMatchEvent.THROW_IN) lost += balance.throwIn;
    else if (event === EMatchEvent.GOAL_KICK) lost += balance.goalKick;
  }
  return lost;
}

/** BG2: the minutes on the board. `roll` (0–1) is the referee's own count. */
export function getBoardMinutes(half: Half, lostSeconds: number, roll: number): number {
  const balance = ADDED_TIME_BALANCE;
  const [fewest, most] = half === 1 ? balance.firstHalf : balance.secondHalf;
  const seconds = balance.base + lostSeconds + (roll * 2 - 1) * balance.judgement;
  return Math.min(most, Math.max(fewest, Math.round(seconds / 60)));
}

/** The added time a new frame carries: the count of its half, and the board once the half is up. */
export function advanceAddedTime(
  latest: MatchSnapshot | null,
  next: MatchSnapshot,
  simulationSeed: number,
): MatchAddedTime {
  const half = getHalfOfPhase(next.phase);
  const previous: MatchAddedTime =
    latest?.addedTime?.half === half ? latest.addedTime : { half, lostSeconds: 0, minutes: null };
  if (previous.minutes != null || (next.phase !== "first_half" && next.phase !== "second_half")) {
    return previous;
  }
  const lostSeconds = previous.lostSeconds + getLostSeconds(latest, next);
  if (Number(next.second ?? 0) < getRegularEndSecond(half)) return { half, lostSeconds, minutes: null };
  const roll = createDeterministicSkillRandom(Math.abs(Math.floor(simulationSeed)) + half * 101, 4543)();
  return { half, lostSeconds, minutes: getBoardMinutes(half, lostSeconds, roll) };
}
