/**
 * logic.md 25.51 CB1–CB9: a ball headed or punched away. One way of working
 * out how long it takes, how fast it goes, how it rolls on and who meets it
 * where, for open play, duels in the air, corners and free kicks.
 */
import { getKeeperRunMps } from "./match-keeper-claim.util";
import { getJumpReach } from "./match-jump-reach.util";
import {
  BALL_TOUCH_BALANCE,
  getClearanceBounceKeep,
  getClearanceFlightSeconds,
  getHeaderClearanceSpeed,
  getPunchClearanceSpeed,
  getSprintMetersPerSecond,
  getTouchBodySpot,
  getTouchRunSeconds,
  metersBetween,
  planTouchAtBall,
} from "./match-ball-flight.util";
import { isOutOfPlayBall } from "./match-ball.util";
import { FRAMES_PER_ACTION } from "./match-constants";
import { clamp, getPlayerPosition, normalizeRole } from "./match-geometry.util";
import { createDeterministicSkillRandom } from "./match-random.util";
import { buildReboundPath } from "./match-rebound.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type { BallTouch, InternalLineupPlayer, PositionState } from "./match-types";

/** Shortest frame of a ball played away (ms). */
const MIN_AWAY_FRAME_MS = 460;
/** logic.md 25.57 TC4: he is up at the ball when the frame opens; a beat to see it (s). */
const JUMP_TOUCH_SECONDS = 0.09;
/** AD7: a ball that drops off two heads falls this fast (m/s). */
const KNOCK_DOWN_METERS_PER_SECOND = 5;

export type AwayFlight = { durationMs: number; rollSpeed: number; ballTouch: BallTouch };

/** logic.md 25.65 TM2: a keeper coming out is slower than an outfield player at a sprint. */
function getRunMps(player: InternalLineupPlayer) {
  return normalizeRole(player.role) === "GK"
    ? getKeeperRunMps(player.raw.stats.speed)
    : getSprintMetersPerSecond(player.raw.stats.speed);
}

/** logic.md 25.23 BF2: 0–1 strength in the air (heading, jumping). */
export function getAerialQuality(player: InternalLineupPlayer) {
  const stats = player.raw.stats;
  return clamp(
    (Number(stats.heading ?? stats.finish) * 0.6 + getJumpReach({ jumping: Number(stats.jumping ?? stats.balance), height: stats.height }) * 0.4) /
      100,
    0,
    1,
  );
}

/** CB2: 0–1 how well a keeper reaches a ball he punches. */
export function getPunchQuality(keeper: InternalLineupPlayer) {
  const stats = keeper.raw.stats;
  return clamp((stats.gkReach * 0.6 + stats.gkKeeping * 0.4) / 100, 0, 1);
}

function planAway(input: {
  by: InternalLineupPlayer;
  from: TrajectoryPoint;
  point: TrajectoryPoint;
  /** Seconds into the frame at which he meets it. */
  touchSeconds: number;
  target: TrajectoryPoint;
  isPunch: boolean;
}): AwayFlight {
  const { by, point, target, isPunch } = input;
  const random = createDeterministicSkillRandom(
    Math.round(point.x * 100) * 7 + Math.round(point.y * 100),
    by.userPlayerId,
  );
  const speed = isPunch
    ? getPunchClearanceSpeed(getPunchQuality(by), random)
    : getHeaderClearanceSpeed(getAerialQuality(by), random);
  const seconds =
    input.touchSeconds +
    getClearanceFlightSeconds(metersBetween(point, target), speed, isOutOfPlayBall(target));
  return {
    durationMs: Math.max(MIN_AWAY_FRAME_MS, Math.round(seconds * 1000)),
    rollSpeed: speed * getClearanceBounceKeep(random),
    ballTouch: {
      playerId: by.userPlayerId,
      point,
      atMs: Math.round(input.touchSeconds * 1000),
      spot: getTouchBodySpot(input.from, point, getBodyMeters(isPunch)),
      ...(isPunch ? { aiState: "KEEPER_CATCH" as const } : {}),
    },
  };
}

const getBodyMeters = (isPunch: boolean) =>
  isPunch ? BALL_TOUCH_BALANCE.handsMeters : BALL_TOUCH_BALANCE.bodyMeters;

/** logic.md 25.57 TC4: he meets the ball where it is, as soon as he is there. */
function planJumpTouch(ball: TrajectoryPoint, from: TrajectoryPoint) {
  const run = Math.max(0, metersBetween(from, ball) - BALL_TOUCH_BALANCE.bodyMeters);
  return {
    point: { x: ball.x, y: ball.y },
    seconds: Math.max(JUMP_TOUCH_SECONDS, run / BALL_TOUCH_BALANCE.maxRunSpeed),
  };
}

/** CB9: the ball is already at the duel; he steps in and plays it away. */
export function planAwayAtDrop(input: {
  by: InternalLineupPlayer;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  positions: PositionState;
  isPunch?: boolean;
  /** logic.md 25.57 TC4: he has jumped for it: he meets it at once, where it is. */
  isUnderIt?: boolean;
}): AwayFlight {
  const isPunch = Boolean(input.isPunch);
  const from = getPlayerPosition(input.positions, input.by);
  const touch = input.isUnderIt
    ? planJumpTouch(input.ball, from)
    : planTouchAtBall({
        ball: input.ball,
        from,
        sprintSpeed: getRunMps(input.by),
        bodyMeters: getBodyMeters(isPunch),
      });
  return planAway({
    by: input.by,
    from,
    point: touch.point,
    touchSeconds: touch.seconds,
    target: input.target,
    isPunch,
  });
}

/** CB7: the ball is kicked in this frame and headed away where it comes down. */
export function planAwayOnDelivery(input: {
  by: InternalLineupPlayer;
  contact: TrajectoryPoint;
  incomingSeconds: number;
  target: TrajectoryPoint;
  positions: PositionState;
}): AwayFlight {
  const from = getPlayerPosition(input.positions, input.by);
  return planAway({
    by: input.by,
    from,
    point: input.contact,
    touchSeconds: Math.max(
      input.incomingSeconds,
      getTouchRunSeconds({
        from,
        point: input.contact,
        sprintSpeed: getRunMps(input.by),
      }),
    ),
    target: input.target,
    isPunch: false,
  });
}

/** AD7: off two heads it only drops; the man who touched it goes on after it. */
export function planKnockDown(input: {
  by: InternalLineupPlayer;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  positions: PositionState;
  /** logic.md 25.57 TC4. */
  isUnderIt?: boolean;
}): { durationMs: number; ballTouch: BallTouch } {
  const touch = input.isUnderIt
    ? planJumpTouch(input.ball, getPlayerPosition(input.positions, input.by))
    : planTouchAtBall({
        ball: input.ball,
        from: getPlayerPosition(input.positions, input.by),
        sprintSpeed: getRunMps(input.by),
      });
  const seconds =
    touch.seconds + metersBetween(touch.point, input.target) / KNOCK_DOWN_METERS_PER_SECOND;
  return {
    durationMs: Math.max(MIN_AWAY_FRAME_MS, Math.round(seconds * 1000)),
    ballTouch: {
      playerId: input.by.userPlayerId,
      point: touch.point,
      atMs: Math.round(touch.seconds * 1000),
    },
  };
}

/** CB6: the path of the frame, turning where he meets the ball. */
export function getTouchPath(
  from: TrajectoryPoint,
  flight: { durationMs?: number; ballTouch: BallTouch },
  target: TrajectoryPoint,
): TrajectoryPoint[] {
  return buildReboundPath({
    incoming: [from],
    contact: flight.ballTouch.point,
    target,
    frames: FRAMES_PER_ACTION,
    contactShare: flight.ballTouch.atMs / Math.max(1, flight.durationMs ?? 1),
  });
}
