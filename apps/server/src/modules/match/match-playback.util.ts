/**
 * How fast a live match is played (plan.md 10, decision 6; logic.md 21.4 TD).
 *
 * The engine always computes the same match: only the real time between two
 * frames changes, `durationMs / speed`. Pure numbers here; the timers are in
 * MatchService.
 */

export const MATCH_PLAYBACK = Object.freeze({
  /** TD1: never slower than x1. */
  speeds: [1, 2] as const,
  defaultSpeed: 1 as const,
  /** TD2: the real time a frame is given, whatever the speed (ms). */
  minFrameRealMs: 120,
  /** The longest a single frame may last at x1 (ms). */
  maxFrameMs: 10_000,
});

export type MatchPlaybackSpeed = (typeof MATCH_PLAYBACK.speeds)[number];

/** What a client reads in GET /matches/:id. */
export type MatchPlaybackState = {
  speed: MatchPlaybackSpeed;
  /** TD3: may the asking user change it? */
  canChange: boolean;
};

/** Why a user may not change the speed of a match. */
export type PlaybackRefusal = "not_your_match" | "second_coach";

/** The speed a request asks for, or null when there is no such speed. */
export function parsePlaybackSpeed(value: unknown): MatchPlaybackSpeed | null {
  return MATCH_PLAYBACK.speeds.find((speed) => speed === value) ?? null;
}

/**
 * TD3: only a coach of the match, and only while no second person coaches the
 * other side: he would watch and command at a pace he did not choose.
 */
export function getPlaybackRefusal(
  userId: number | string | null | undefined,
  coachIds: ReadonlyArray<number | string | null | undefined>,
): PlaybackRefusal | null {
  const user = String(userId ?? "");
  const coaches = coachIds.filter((id) => id != null && String(id) !== "").map(String);
  if (!user || !coaches.includes(user)) return "not_your_match";
  return coaches.some((id) => id !== user) ? "second_coach" : null;
}

/** TD2: real milliseconds from one frame to the next. */
export function getFrameRealMs(
  durationMs: unknown,
  speed: MatchPlaybackSpeed,
  fallbackMs: number,
): number {
  const duration = Number(durationMs);
  const frameMs = Number.isFinite(duration) && duration > 0 ? duration : fallbackMs;
  return Math.max(
    MATCH_PLAYBACK.minFrameRealMs,
    Math.min(MATCH_PLAYBACK.maxFrameMs, frameMs) / speed,
  );
}

/** TD4: the speed changes in the middle of a frame: what is left of it is played at the new one. */
export function rescaleRemainingMs(
  remainingMs: number,
  from: MatchPlaybackSpeed,
  to: MatchPlaybackSpeed,
): number {
  return (Math.max(0, remainingMs) * from) / to;
}
