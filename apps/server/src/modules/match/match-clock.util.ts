/**
 * Match clock, displayed minute and the half / full-time lifecycle.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EMatchEvent } from "./enums";
import type { MatchHistoryFrame } from "./match-history.util";
import { getMatchClockAdvanceSeconds } from "./match-flow.util";
import type { Side, MatchStep, MatchSnapshot } from "./match-types";
import { MATCH_CLOCK_SECONDS, MATCH_TICK_MS, POST_CHALLENGE_CONTROL_MS } from "./match-constants";
import { isPenaltyFoul, normalizeRole } from "./match-geometry.util";

export function getNextMatchClockSecond(latestTick: MatchSnapshot) {
  const clockFrozen = shouldFreezeMatchClock(latestTick.highlight?.event ?? null);
  const elapsedSeconds = getMatchClockAdvanceSeconds(latestTick.durationMs, clockFrozen);
  return Number(
    Math.min(MATCH_CLOCK_SECONDS, Number(latestTick.second ?? 0) + elapsedSeconds).toFixed(3),
  );
}

export function hasPostChallengeControlProtection(
  previousTicks: ReadonlyArray<MatchHistoryFrame>,
  ownerId: number,
) {
  let firstOwnerTickIndex = previousTicks.length;
  let controlledDurationMs = 0;

  for (let index = previousTicks.length - 1; index >= 0; index -= 1) {
    if (Number(previousTicks[index]?.ball?.ownerPlayerId) !== ownerId) break;
    firstOwnerTickIndex = index;
    controlledDurationMs += Math.max(0, Number(previousTicks[index]?.durationMs ?? MATCH_TICK_MS));
  }

  if (
    firstOwnerTickIndex === previousTicks.length ||
    controlledDurationMs > POST_CHALLENGE_CONTROL_MS
  ) {
    return false;
  }

  const acquisitionTick = previousTicks[firstOwnerTickIndex];
  const acquisitionEvent = acquisitionTick?.highlight?.event ?? null;
  if (
    acquisitionEvent === EMatchEvent.TACKLE ||
    acquisitionEvent === EMatchEvent.SLIDE_TACKLE ||
    acquisitionEvent === EMatchEvent.INTERCEPTION
  ) {
    return true;
  }

  const sourceTick = previousTicks[firstOwnerTickIndex - 1];
  const sourceEvent = sourceTick?.highlight?.event ?? null;
  return (
    acquisitionEvent === EMatchEvent.DRIBBLE &&
    sourceTick?.ball?.ownerPlayerId == null &&
    (sourceEvent === EMatchEvent.TACKLE || sourceEvent === EMatchEvent.SLIDE_TACKLE)
  );
}

export function shouldFreezeMatchClock(event: EMatchEvent | null) {
  return (
    event === EMatchEvent.FIRST_HALF_START ||
    event === EMatchEvent.SECOND_HALF_START ||
    event === EMatchEvent.FOUL ||
    event === EMatchEvent.FREE_KICK ||
    event === EMatchEvent.PENALTY ||
    event === EMatchEvent.CORNER_KICK ||
    event === EMatchEvent.THROW_IN ||
    event === EMatchEvent.GOAL_KICK ||
    event === EMatchEvent.GOAL_RESET ||
    event === EMatchEvent.FIRST_HALF_END ||
    event === EMatchEvent.HALF_TIME_TUNNEL
  );
}

export function getDisplayMatchMinute(clockSecond: number) {
  return Math.min(90, Math.floor(getDisplayMatchClockSecond(clockSecond) / 60));
}

export function getDisplayMatchClockSecond(clockSecond: number) {
  return Math.min(90 * 60, (clockSecond / MATCH_CLOCK_SECONDS) * 90 * 60);
}

export function getDisplayMatchClock(clockSecond: number) {
  const totalGameSeconds = getDisplayMatchClockSecond(clockSecond);
  const minute = Math.floor(totalGameSeconds / 60);
  const second = Math.floor(totalGameSeconds % 60);
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

/** logic.md 25.16: the referee ends a half only when neither side has the advantage. */
export const END_OF_HALF_BALANCE = Object.freeze({
  /** E2: a ball this close to either goal line (units) is still a live attack. */
  finalThirdUnits: 30,
  /** E3: a carrier past halfway with this few outfield defenders goal-side is a counter. */
  counterDefenders: 3,
  /** E7: after this much extra time (match minutes) he blows anyway, a penalty apart. */
  maxExtraMinutes: 2,
});

/** Why the referee waits at the end of a half, or null when he can blow (E1–E7). */
function getEndOfHalfBlocker(latestTick: MatchSnapshot): "penalty" | "attack" | null {
  const balance = END_OF_HALF_BALANCE;
  const event = latestTick.highlight?.event;
  const side: Side = latestTick.possession ?? "home";
  const ball = latestTick.ball;
  // E6: a penalty given is always taken.
  if (event === EMatchEvent.PENALTY) return "penalty";
  if (event === EMatchEvent.FOUL && isPenaltyFoul(side, ball)) return "penalty";
  if (latestTick.matchStep !== "play") return null;
  const attackedGoalY = side === "home" ? 4 : 96;
  const depthToAttackedGoal = Math.abs(ball.y - attackedGoalY);
  const depthToNearestGoal = Math.min(Math.abs(ball.y - 4), Math.abs(ball.y - 96));
  // E5: a corner, or a free kick or throw-in in the attacking half / third.
  if (event === EMatchEvent.CORNER_KICK) return "attack";
  if ((event === EMatchEvent.FREE_KICK || event === EMatchEvent.FOUL) && depthToAttackedGoal < 46) {
    return "attack";
  }
  if (event === EMatchEvent.THROW_IN) {
    return depthToAttackedGoal <= balance.finalThirdUnits ? "attack" : null;
  }
  // E4: goal kicks and other restarts in the team's own half are neutral.
  if (event === EMatchEvent.GOAL_KICK) return null;
  // E2: the ball near either goal.
  if (depthToNearestGoal <= balance.finalThirdUnits) return "attack";
  // E3: a counter-attack under way.
  const attackers = side === "home" ? latestTick.homePlayers : latestTick.awayPlayers;
  const defenders = side === "home" ? latestTick.awayPlayers : latestTick.homePlayers;
  const carrier = attackers.find((player) => player.userPlayerId === ball.ownerPlayerId);
  if (carrier && depthToAttackedGoal < 46) {
    const goalSide = defenders.filter(
      (player) =>
        normalizeRole(player.role) !== "GK" &&
        Math.abs(player.y - attackedGoalY) < depthToAttackedGoal,
    ).length;
    if (goalSide <= balance.counterDefenders) return "attack";
  }
  return null;
}

function canBlowForTime(latestTick: MatchSnapshot, secondsOver: number) {
  const blocker = getEndOfHalfBlocker(latestTick);
  if (!blocker) return true;
  if (blocker === "penalty") return false;
  // E7: the clock seconds of two match minutes.
  return secondsOver >= (MATCH_CLOCK_SECONDS / 90) * END_OF_HALF_BALANCE.maxExtraMinutes;
}

export function resolveMatchLifecycleAction(
  latestTick: MatchSnapshot,
  nextTick: number,
  nextSecond: number,
): {
  event: EMatchEvent;
  label: string;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  possession?: Side;
} | null {
  const latestEvent = latestTick.highlight?.event;
  const halfTimeSecond = MATCH_CLOCK_SECONDS / 2;

  if (latestEvent === EMatchEvent.FIRST_HALF_END) {
    return {
      event: EMatchEvent.HALF_TIME_TUNNEL,
      label: "Hai doi vao duong ham",
      matchStep: "half_time",
      phase: "half_time",
    };
  }

  if (latestEvent === EMatchEvent.HALF_TIME_TUNNEL) {
    return {
      event: EMatchEvent.SECOND_HALF_START,
      label: "Hai doi ra san bat dau hiep 2",
      matchStep: "second_half_start",
      phase: "second_half",
      possession: "away",
    };
  }

  if (
    latestTick.phase === "first_half" &&
    nextSecond >= halfTimeSecond &&
    canBlowForTime(latestTick, nextSecond - halfTimeSecond)
  ) {
    return {
      event: EMatchEvent.FIRST_HALF_END,
      label: "Ket thuc hiep 1",
      matchStep: "half_time",
      phase: "half_time",
    };
  }

  if (
    latestTick.phase === "second_half" &&
    nextSecond >= MATCH_CLOCK_SECONDS &&
    canBlowForTime(latestTick, nextSecond - MATCH_CLOCK_SECONDS)
  ) {
    return {
      event: EMatchEvent.MATCH_END,
      label: "Het gio",
      matchStep: "full_time",
      phase: "full_time",
    };
  }

  return null;
}
