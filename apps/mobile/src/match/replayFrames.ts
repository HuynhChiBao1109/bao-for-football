/**
 * The replay of a goal (logic.md 21.4 TD8–TD10): the last seconds before it,
 * from the frames the app has already shown, played again in slow motion.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */
import type { MatchSnapshot } from '@/types';
import { FRAME_DURATION_MAX_MS, type PlaybackSpeed } from './frameTiming';
import { isGoalCelebration, isGoalEvent, MATCH_EVENT } from './matchEvents';

export const GOAL_REPLAY = Object.freeze({
  /** TD8: frames are taken back from the goal until this much play is in (ms of match time). */
  footageMs: 4500,
  /** The goal card has the pitch for this long first (ms of match time). */
  cardMs: 1100,
  /** How fast the build-up and the shot are shown again. */
  buildUpRate: 0.75,
  shotRate: 0.45,
  /** A match watched at x2 is shown again a little faster too. */
  fastFactor: 1.3,
  /** The ball lies in the net this long at the end (ms). */
  holdMs: 500,
  /** Frames kept to choose from. */
  historyFrames: 24,
  /** TD10: no replay for a screen that is already this far behind the server (ms of match time). */
  maxBacklogMs: 6000,
});

/** The play was dead, or is being set up, in these frames: the move starts after them. */
const DEAD_EVENTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FOUL,
  MATCH_EVENT.OFFSIDE,
  MATCH_EVENT.FREE_KICK,
  MATCH_EVENT.THROW_IN,
  MATCH_EVENT.CORNER_KICK,
  MATCH_EVENT.GOAL_KICK,
  MATCH_EVENT.PENALTY,
  MATCH_EVENT.FIRST_HALF_START,
  MATCH_EVENT.SECOND_HALF_START,
  MATCH_EVENT.GOAL_RESET,
]);

function frameIdOf(snapshot: MatchSnapshot) {
  return Number(snapshot.frameId ?? snapshot.tick ?? -1);
}

/** The frames shown so far with this one added. A gap (reconnect) or another run (restart) starts again. */
export function recordFrame(history: readonly MatchSnapshot[], snapshot: MatchSnapshot): MatchSnapshot[] {
  const last = history[history.length - 1];
  if (!last) return [snapshot];
  const step = frameIdOf(snapshot) - frameIdOf(last);
  const sameRun = (last.simulationRunId ?? null) === (snapshot.simulationRunId ?? null);
  if (sameRun && step === 0) return [...history.slice(0, -1), snapshot];
  if (!sameRun || step !== 1) return [snapshot];
  return [...history, snapshot].slice(-GOAL_REPLAY.historyFrames);
}

function isLivePlay(snapshot: MatchSnapshot) {
  const highlight = snapshot.highlight;
  return (
    (snapshot.matchStep ?? 'play') === 'play' &&
    !highlight?.kickoffWhistle &&
    !highlight?.restartHoldMs &&
    !DEAD_EVENTS.has(Number(highlight?.event ?? -1))
  );
}

/** Shown again, a frame announces nothing: no substitution, no whistle, no advantage. */
function toReplayFrame(snapshot: MatchSnapshot): MatchSnapshot {
  return {
    ...snapshot,
    substitutions: null,
    highlight: { ...snapshot.highlight, kickoffWhistle: false, advantage: null },
  };
}

/**
 * The replay of the goal that the newest frame celebrates, or null when that
 * frame is no celebration or the goal itself was not seen. The first frame
 * only says where everybody stood: the play starts with the second one.
 */
export function getReplayFrames(history: readonly MatchSnapshot[]): MatchSnapshot[] | null {
  const celebration = history[history.length - 1];
  const goalIndex = history.length - 2;
  if (!celebration || !isGoalCelebration(celebration) || goalIndex < 1) return null;
  if (!isGoalEvent(history[goalIndex])) return null;
  let first = goalIndex;
  let footage = Number(history[goalIndex].durationMs ?? 0);
  while (first > 1 && footage < GOAL_REPLAY.footageMs && isLivePlay(history[first - 1])) {
    first -= 1;
    footage += Math.min(FRAME_DURATION_MAX_MS, Number(history[first].durationMs ?? 0));
  }
  const [start, ...play] = history.slice(first - 1, goalIndex + 1).map(toReplayFrame);
  return [{ ...start, durationMs: 0 }, ...play];
}

export function getReplayRate(frame: MatchSnapshot, speed: PlaybackSpeed) {
  const rate = isGoalEvent(frame) ? GOAL_REPLAY.shotRate : GOAL_REPLAY.buildUpRate;
  return rate * (speed === 2 ? GOAL_REPLAY.fastFactor : 1);
}

// ──────────────────────────────────────────────────────────────── the camera

/** What is in view: how much larger than the whole pitch, and the centre (0..100 of the drawing). */
export type ReplayCamera = { scale: number; x: number; y: number };

export const WHOLE_PITCH: ReplayCamera = { scale: 1, x: 50, y: 50 };

const CAMERA = Object.freeze({
  maxScale: 2,
  /** Room kept round the goal and the ball, in hundredths of the pitch. */
  sideRoom: 34,
  endRoom: 13,
  /** How long the camera takes to get most of the way to where it is wanted (ms). */
  followMs: 380,
});

/**
 * TD9: the goal and the ball are both in view, so the camera closes in on the
 * goal as the ball does. Drawn coordinates: `goalAtTop` after the change of ends.
 */
export function getReplayCamera(ball: { x: number; y: number }, goalAtTop: boolean): ReplayCamera {
  const spanX = Math.abs(ball.x - 50) + CAMERA.sideRoom;
  const spanY = (goalAtTop ? ball.y : 100 - ball.y) + CAMERA.endRoom;
  const scale = Math.min(CAMERA.maxScale, Math.max(1, Math.min(100 / spanX, 100 / spanY)));
  const half = 50 / scale;
  const keepIn = (value: number) => Math.min(100 - half, Math.max(half, value));
  return { scale, x: keepIn((ball.x + 50) / 2), y: keepIn(goalAtTop ? spanY / 2 : 100 - spanY / 2) };
}

export function followCamera(from: ReplayCamera, to: ReplayCamera, elapsedMs: number): ReplayCamera {
  const share = 1 - Math.exp(-Math.max(0, elapsedMs) / CAMERA.followMs);
  const move = (a: number, b: number) => a + (b - a) * share;
  const scale = move(from.scale, to.scale);
  const half = 50 / scale;
  const keepIn = (value: number) => Math.min(100 - half, Math.max(half, value));
  return { scale, x: keepIn(move(from.x, to.x)), y: keepIn(move(from.y, to.y)) };
}

/** The camera as a move of the drawing (points), made before it is scaled about its centre. */
export function cameraOffset(camera: ReplayCamera, width: number, height: number) {
  return {
    x: ((50 - camera.x) / 100) * width * camera.scale,
    y: ((50 - camera.y) / 100) * height * camera.scale,
  };
}
