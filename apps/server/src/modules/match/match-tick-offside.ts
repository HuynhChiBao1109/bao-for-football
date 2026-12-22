/**
 * logic.md 25.39 OF3 / OF4: the frame in which a player who was in an offside
 * position when the ball was played touches it. The pass frame before it is an
 * ordinary pass frame (OF2); here the ball reaches him, the referee whistles at
 * that touch, the ball stays at his feet and everybody slows to a stop.
 */
import {
  getLoftedReceiveMeeting,
  getRollingReceiveMeeting,
  getSprintMetersPerSecond,
  metersBetween,
  stepAlong,
} from "./match-ball-flight.util";
import { EMatchEvent } from "./enums";
import { isLoftedPassStyle } from "./match-pass-interception.util";
import { getPassStyleLabel } from "./match-pass.util";
import { buildReboundPath } from "./match-rebound.util";
import type {
  InternalLineupPlayer,
  MatchNextTickResult,
  PassCredit,
  PendingOffside,
  SetPiecePlayerTarget,
  LooseBallState,
} from "./match-types";
import type { TrajectoryPoint } from "./match-skills.util";
import { FRAMES_PER_ACTION } from "./match-constants";
import {
  clamp,
  findNearestPlayer,
  getPlayerPosition,
  normalizeRole,
  oppositeSide,
} from "./match-geometry.util";
import { createHighlight } from "./match-stats.util";
import { getLooseBallHeading, getRollingBallSpeed } from "./match-ball.util";
import { buildSnapshot } from "./match-snapshot.util";
import type { TickClockState } from "./match-tick-context";

export const OFFSIDE_TOUCH_BALANCE = Object.freeze({
  /** OF3: about how long the offside frame lasts (ms). */
  frameMs: 1_300,
  minFrameMs: 1_150,
  maxFrameMs: 1_700,
  /** A ball already at his feet is touched at once: the whistle is not held back. */
  atFeetTouchMs: 150,
  minTouchMs: 200,
  maxTouchMs: 1_000,
  /** He meets the ball with it this far in front of his body (m), as in a receive (LB3). */
  footMeters: 0.55,
  /** Share of a frame's time the engine lets players move for (BF12). */
  movementShare: 0.72,
  /** After the whistle a run carries a player on for this long at his pace (s). */
  brakeSeconds: 0.25,
});

/** When the offside frame ends and when, inside it, he touches the ball. */
export function getOffsideTouchTiming(touchMs: number): {
  durationMs: number;
  whistleAtMs: number;
  /** Trajectory point (1…frames − 1) at which the ball is at his feet. */
  contactIndex: number;
} {
  const balance = OFFSIDE_TOUCH_BALANCE;
  // The ball's path has `FRAMES_PER_ACTION` points: the touch falls on one of them.
  const contactIndex = clamp(
    Math.round((FRAMES_PER_ACTION * touchMs) / balance.frameMs),
    1,
    FRAMES_PER_ACTION - 1,
  );
  const durationMs = clamp(
    Math.round((touchMs * FRAMES_PER_ACTION) / contactIndex),
    balance.minFrameMs,
    balance.maxFrameMs,
  );
  return {
    durationMs,
    whistleAtMs: Math.round((durationMs * contactIndex) / FRAMES_PER_ACTION),
    contactIndex,
  };
}

export function buildOffsideTouchFrame(
  tick: TickClockState,
  contest: {
    offender: InternalLineupPlayer;
    pending: PendingOffside;
    /** Where the contest left the ball; used when no meeting point can be worked out. */
    ball: TrajectoryPoint;
    loose: LooseBallState;
  },
): MatchNextTickResult {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
  const balance = OFFSIDE_TOUCH_BALANCE;
  const { offender, pending } = contest;
  const attackingSide = offender.side;
  const freeKickSide = oppositeSide(attackingSide);
  const defending = freeKickSide === "home" ? homeLineup : awayLineup;
  const from = { x: latestTick.ball.x, y: latestTick.ball.y };
  const offenderPosition = getPlayerPosition(previousPositionState, offender);
  const offenderSpeed = getSprintMetersPerSecond(offender.raw.stats.speed);

  // LB1–LB2, BF5: he goes to the ball as in any receive. It keeps its own
  // direction and is never pulled back to him.
  const ballHeading = getLooseBallHeading(latestTick);
  const landedPassStyle = latestTick.highlight?.passStyle;
  const isLoftedLanding =
    latestTick.highlight?.event === EMatchEvent.PASS &&
    landedPassStyle != null &&
    isLoftedPassStyle(landedPassStyle);
  const loftedMeeting =
    ballHeading && (latestTick.ball.loose?.rollSpeed != null || isLoftedLanding)
      ? getLoftedReceiveMeeting({
          passOrigin: { x: from.x - ballHeading.x, y: from.y - ballHeading.y },
          landing: from,
          receiver: offenderPosition,
          receiverSpeed: offenderSpeed,
          bounceSpeed: latestTick.ball.loose?.rollSpeed ?? 0,
        })
      : null;
  const rollingMeeting = loftedMeeting
    ? null
    : getRollingReceiveMeeting({
        ball: from,
        heading: ballHeading,
        ballSpeed: getRollingBallSpeed(latestTick),
        receiver: offenderPosition,
        receiverSpeed: offenderSpeed,
      });
  const meetingPoint = loftedMeeting?.ball ?? rollingMeeting?.ball ?? contest.ball;
  // The ball stops where he touches it, in play (the lines are at 4.2 / 95.8).
  // OF4: the free kick is taken from there; the restart keeps it off the lines.
  const touchSpot = {
    x: clamp(meetingPoint.x, 4.6, 95.4),
    y: clamp(meetingPoint.y, 4.6, 95.4),
  };
  const runMeters = metersBetween(offenderPosition, touchSpot);
  const offenderAt = stepAlong(touchSpot, offenderPosition, Math.min(balance.footMeters, runMeters));
  const touchMs = loftedMeeting
    ? loftedMeeting.durationMs
    : rollingMeeting
      ? clamp(
          Math.round(rollingMeeting.runSeconds * 1000 + 50),
          balance.minTouchMs,
          balance.maxTouchMs,
        )
      : clamp(
          Math.round((Math.max(0, runMeters - balance.footMeters) / offenderSpeed) * 1000),
          balance.atFeetTouchMs,
          balance.maxTouchMs,
        );
  const timing = getOffsideTouchTiming(touchMs);

  // OF3: until the whistle everybody runs on as he was; then he slows and stands.
  const carrySeconds =
    (timing.whistleAtMs / 1000) * balance.movementShare + balance.brakeSeconds;
  const stopTargets = new Map<number, SetPiecePlayerTarget>();
  [...homeLineup, ...awayLineup].forEach((player) => {
    const state = previousPositionState.players.get(player.userPlayerId);
    const at = getPlayerPosition(previousPositionState, player);
    stopTargets.set(player.userPlayerId, {
      target: {
        x: clamp(at.x + Number(state?.vx ?? 0) * carrySeconds, 1, 99),
        y: clamp(at.y + Number(state?.vy ?? 0) * carrySeconds, 1, 99),
      },
      intent: "anchor",
      aiState: "HOLD_POSITION",
      exact: true,
      stop: true,
    });
  });
  stopTargets.set(offender.userPlayerId, {
    target: offenderAt,
    intent: "run",
    aiState: "RECEIVE_PASS",
    exact: true,
    stop: true,
  });

  const freeKickTaker =
    findNearestPlayer(
      defending,
      touchSpot,
      (player) => normalizeRole(player.role) !== "GK",
      previousPositionState,
    ) ?? defending[0];
  // OF6: the pass was counted when it was played. It is not counted again;
  // only a completion that was credited then is taken back.
  const passCredit: PassCredit = {
    side: attackingSide,
    attempted: 0,
    completed: contest.loose.passPending ? 0 : -1,
  };
  const snapshot = buildSnapshot({
    frameId,
    minute,
    second,
    tick: nextTickValue,
    matchStep: "play",
    phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    possession: freeKickSide,
    homeLineup,
    awayLineup,
    ballOwner: freeKickTaker,
    ball: touchSpot,
    // The ball is at his feet at `whistleAtMs` and rests there.
    ballPath: buildReboundPath({
      incoming: [from],
      contact: touchSpot,
      target: touchSpot,
      frames: FRAMES_PER_ACTION,
      contactShare: timing.contactIndex / FRAMES_PER_ACTION,
    }),
    highlight: {
      ...createHighlight(
        EMatchEvent.OFFSIDE,
        `Tick ${nextTickValue}: ${offender.shortName} viet vi khi nhan ${getPassStyleLabel(pending.passStyle)}`,
        freeKickSide,
        freeKickTaker.userPlayerId,
        offender.userPlayerId,
        null,
      ),
      whistleAtMs: timing.whistleAtMs,
      // From the whistle on everybody stands: the client ends every run, and
      // the ball's, where this hold begins (T10).
      restartHoldMs: timing.durationMs - timing.whistleAtMs,
    },
    activeSkill: null,
    durationMsOverride: timing.durationMs,
    focusId: offender.userPlayerId,
    pressId: null,
    forceLooseBall: true,
    lastTouchSide: attackingSide,
    setPieceTargetsOverride: stopTargets,
    passCredit,
    positionState: previousPositionState,
  });

  return {
    snapshot,
    event: {
      event: EMatchEvent.OFFSIDE,
      minute,
      teamId: freeKickTaker.teamId,
      actorPlayerId: freeKickTaker.userPlayerId,
      secondaryPlayerId: offender.userPlayerId,
      payload: {
        label: snapshot.highlight.label,
        reason: "offside",
        offenderPlayerId: offender.userPlayerId,
        passerPlayerId: pending.passerId,
        passStyle: pending.passStyle,
        lineY: pending.lineY,
        receiverWasOffsideAtPass: true,
        passWasLegal: false,
        offsideCalledOnReceive: true,
        whistleAtMs: timing.whistleAtMs,
        from,
        to: touchSpot,
        recoveredPossession: freeKickSide,
      },
    },
  };
}
