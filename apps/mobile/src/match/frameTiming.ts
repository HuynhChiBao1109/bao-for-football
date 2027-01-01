/**
 * The clock the match is drawn by (logic.md 21.4). Every time in an engine
 * frame is match time; the phone's clock runs `rate` times as fast: 1 or 2
 * for the live match, 0 while it is held, less than 1 in a goal replay.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */
import type { MatchSnapshot } from '@/types';

/** The two speeds of a live match (TD1). */
export type PlaybackSpeed = 1 | 2;

export function toPlaybackSpeed(value: unknown): PlaybackSpeed | null {
  return value === 1 || value === 2 ? value : null;
}

/** Shortest and longest time a frame is drawn for, in match time (ms). */
export const FRAME_DURATION_MIN_MS = 140;
export const FRAME_DURATION_MAX_MS = 5000;

const OFFSIDE_EVENT = 47;
const FOUL_EVENT = 49;

/**
 * The share of the frame that is played before the referee whistles: at the
 * touch of an offside player (logic.md 25.39 OF3), or when the offender has
 * reached the man he fouls (25.55). 0 for every other frame, and for a foul
 * the engine gives no time for.
 */
export function getWhistleShare(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  if (event !== OFFSIDE_EVENT && event !== FOUL_EVENT) return 0;
  const whistleAtMs = Number(snapshot.highlight.whistleAtMs ?? 0);
  const frameMs = Number(snapshot.durationMs ?? 0);
  return whistleAtMs > 0 && frameMs > whistleAtMs ? whistleAtMs / frameMs : 0;
}

// ─────────────────────────────────────────────────────────────── the clock

/** Match time as a function of the phone's: it bends where the rate changes and never jumps. */
export type MotionClock = { rate: number; wall: number; time: number };

export function createMotionClock(wall: number, rate: number): MotionClock {
  return { rate, wall, time: wall };
}

/** Animation frames can carry a time a little before the last change of rate: that is no time at all. */
export function readMotionClock(clock: MotionClock, wall: number) {
  return clock.time + Math.max(0, wall - clock.wall) * clock.rate;
}

export function setMotionRate(clock: MotionClock, rate: number, wall: number) {
  clock.time = readMotionClock(clock, wall);
  clock.wall = Math.max(clock.wall, wall);
  clock.rate = Math.max(0, rate);
}

// ───────────────────────────────────────────────────────── behind the server

/** TD6: how a screen that has fallen behind the server comes back to it. */
export const CATCH_UP = Object.freeze({
  /** This much behind is normal: a frame in the buffer, a skill's charge (ms of match time). */
  slackMs: 1200,
  /** Behind by this much more: the full extra pace. */
  fullAtMs: 1000,
  /** The most that is added to the pace. */
  maxExtra: 0.3,
  /** The pace moves in steps, so the drawing is not disturbed by every packet. */
  step: 0.05,
});

/**
 * How far the screen is behind: the frames that wait, without the newest one,
 * which the server itself is playing now.
 */
export function getBacklogMs(queue: readonly Pick<MatchSnapshot, 'durationMs'>[]) {
  let total = 0;
  for (let index = 0; index < queue.length - 1; index += 1) {
    total += Math.min(FRAME_DURATION_MAX_MS, Math.max(0, Number(queue[index].durationMs ?? 400)));
  }
  return total;
}

/** 1 when the screen is in step, up to 1.3 when it is far behind. */
export function getCatchUpPace(backlogMs: number) {
  const over = Math.max(0, backlogMs - CATCH_UP.slackMs) / CATCH_UP.fullAtMs;
  const extra = Math.min(1, over) * CATCH_UP.maxExtra;
  return 1 + Math.floor(extra / CATCH_UP.step + 1e-6) * CATCH_UP.step;
}

/** TD10: what is left of the celebration after its replay is run through at this pace. */
const CELEBRATION_REST_PACE = 6;

/** The rate the live match is drawn at. */
export function getLiveRate(input: {
  speed: PlaybackSpeed;
  backlogMs: number;
  /** A goal replay is on: the live match waits. */
  held: boolean;
  /** The replay of this celebration is over. */
  replayDone: boolean;
}) {
  if (input.held) return 0;
  if (input.replayDone) return input.speed * CELEBRATION_REST_PACE;
  return input.speed * getCatchUpPace(input.backlogMs);
}
