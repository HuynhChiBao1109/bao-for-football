/**
 * When and where the bodies of a foul meet (logic.md 25.55, FT1–FT6).
 *
 * The frame of a foul is built round the contact: the offender runs in, the
 * two collide, the referee whistles a moment later and everybody stands. All
 * of it follows from positions and pace; no chance is drawn here.
 */

import { getSprintMetersPerSecond } from "./match-ball-flight.util";
import { FRAMES_PER_ACTION, PITCH_LENGTH_METERS, PITCH_WIDTH_METERS } from "./match-constants";
import { clamp, getPlayerPosition } from "./match-geometry.util";
import { isInOwnPenaltyArea } from "./match-pitch.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type { InternalLineupPlayer, PositionState, SetPiecePlayerTarget } from "./match-types";

export const FOUL_CONTACT_BALANCE = Object.freeze({
  /** FT1: the run-in is seen: never shorter, and never longer than this (ms). */
  minContactMs: 300,
  maxContactMs: 1_000,
  /** Before he starts to run (s). */
  reactSeconds: 0.08,
  /** He is on his man from this close (m). */
  bodyMeters: 0.7,
  /**
   * How far apart the two stand when the whistle goes (m). A shirt is drawn
   * about 4 m wide: any nearer and the one hides the other; the client's
   * lunge covers the rest.
   */
  standMeters: 1.9,
  /** The ball lies this far in front of the fouled man (m). */
  footMeters: 0.6,
  /** A man about to be caught does not run away flat out: share of his pace, and its limit (m/s). */
  fouledPaceShare: 0.7,
  fouledMaxPace: 5,
  /** Nobody is drawn faster than this on the way to the contact (m/s). */
  maxRunPace: 9,
  /** FT3: the referee needs a moment. */
  whistleDelayMs: 140,
  /** FT4: everybody stands this long before the free kick is set up. */
  holdMs: 600,
  /** FT2: a step-in that wins or knocks the ball loose ends this long after they meet… */
  stepInAfterMs: 150,
  /** …one he goes past lets the carrier run on. */
  stepInBeatenMs: 450,
  /** FT5: played on, the contact comes this far into its frame (share). */
  playOnShare: 0.9,
  /** Share of a frame's time the engine lets players move for (BF12). */
  movementShare: 0.72,
  /** After the whistle a run carries a player on for this long at his pace (s). */
  brakeSeconds: 0.25,
});

type Metres = { x: number; y: number };

const toMetres = (point: TrajectoryPoint): Metres => ({
  x: (point.x / 100) * PITCH_WIDTH_METERS,
  y: (point.y / 100) * PITCH_LENGTH_METERS,
});
const toUnits = (point: Metres): TrajectoryPoint => ({
  x: (point.x / PITCH_WIDTH_METERS) * 100,
  y: (point.y / PITCH_LENGTH_METERS) * 100,
});
const gapOf = (left: Metres, right: Metres) => Math.hypot(left.x - right.x, left.y - right.y);

/** From `from` towards `to`, at most `metres` far. */
function advance(from: Metres, to: Metres, metres: number): Metres {
  const gap = gapOf(from, to);
  if (gap <= metres || gap < 0.0001) return { ...to };
  return { x: from.x + ((to.x - from.x) * metres) / gap, y: from.y + ((to.y - from.y) * metres) / gap };
}

/**
 * FT2: where a man running a straight line is first met by another one coming
 * at him: the earliest point of the line the other reaches in time. At the end
 * of the line he waits for him.
 */
export function getFirstMeeting(input: {
  runner: TrajectoryPoint;
  /** The end of the runner's line. */
  runnerTo: TrajectoryPoint;
  runnerPace: number;
  chaser: TrajectoryPoint;
  chaserPace: number;
  bodyMeters?: number;
  maxSeconds?: number;
}): { point: TrajectoryPoint; seconds: number } {
  const balance = FOUL_CONTACT_BALANCE;
  const from = toMetres(input.runner);
  const to = toMetres(input.runnerTo);
  const chaser = toMetres(input.chaser);
  const body = input.bodyMeters ?? balance.bodyMeters;
  const maxSeconds = input.maxSeconds ?? balance.maxContactMs / 1000;
  const at = (seconds: number) => advance(from, to, Math.max(0, input.runnerPace) * seconds);
  const step = 0.02;
  let seconds = 0;
  while (seconds < maxSeconds) {
    const reach = body + input.chaserPace * Math.max(0, seconds - balance.reactSeconds);
    if (gapOf(chaser, at(seconds)) <= reach) break;
    seconds += step;
  }
  seconds = Math.min(seconds, maxSeconds);
  return { point: toUnits(at(seconds)), seconds };
}

export type FoulContact = {
  /** Where the ball lies: the spot of the free kick. */
  spot: TrajectoryPoint;
  offenderAt: TrajectoryPoint;
  fouledAt: TrajectoryPoint;
  /** Ms into the frame at which the bodies meet, the whistle goes, and the frame ends. */
  contactAtMs: number;
  whistleAtMs: number;
  durationMs: number;
};

function toTiming(seconds: number) {
  const balance = FOUL_CONTACT_BALANCE;
  const contactAtMs = Math.round(clamp(seconds * 1000, balance.minContactMs, balance.maxContactMs));
  const whistleAtMs = contactAtMs + balance.whistleDelayMs;
  return { contactAtMs, whistleAtMs, durationMs: whistleAtMs + balance.holdMs };
}

/** He gets as far as his legs carry him by the whistle. */
function runTo(from: TrajectoryPoint, to: Metres, whistleAtMs: number): Metres {
  return advance(
    toMetres(from),
    to,
    (FOUL_CONTACT_BALANCE.maxRunPace * whistleAtMs) / 1000,
  );
}

/** Next to the other man, on the side he comes from. */
function besides(body: Metres, comesFrom: Metres, metres: number): Metres {
  return gapOf(body, comesFrom) <= metres ? { ...comesFrom } : advance(body, comesFrom, metres);
}

/** Beside the fouled man on the side the offender comes from, both shirts to be seen. */
function standOff(fouledAt: Metres, comesFrom: Metres, offender: InternalLineupPlayer): Metres {
  const metres = FOUL_CONTACT_BALANCE.standMeters;
  const gap = gapOf(fouledAt, comesFrom);
  const way =
    gap > 0.15
      ? { x: (comesFrom.x - fouledAt.x) / gap, y: (comesFrom.y - fouledAt.y) / gap }
      : { x: 0, y: offender.side === "home" ? 1 : -1 };
  return { x: fouledAt.x + way.x * metres, y: fouledAt.y + way.y * metres };
}

/** FT1: a foul on the man with the ball (tackle, pull, a challenge on the release). */
export function getTackleFoulContact(input: {
  offender: InternalLineupPlayer;
  fouled: InternalLineupPlayer;
  /** Where the engine judged the challenge: it decides free kick or penalty. */
  judgedSpot: TrajectoryPoint;
  /** FT2: the challenge met him here on his carry. */
  meeting?: { point: TrajectoryPoint; seconds: number } | null;
  positionState: PositionState;
}): FoulContact {
  const balance = FOUL_CONTACT_BALANCE;
  const offenderFrom = getPlayerPosition(input.positionState, input.offender);
  const fouledFrom = getPlayerPosition(input.positionState, input.fouled);
  const state = input.positionState.players.get(input.fouled.userPlayerId);
  const velocity = toMetres({ x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) });
  const pace = Math.hypot(velocity.x, velocity.y);
  const from = toMetres(fouledFrom);
  const runsOnTo = toUnits({ x: from.x + velocity.x * 2, y: from.y + velocity.y * 2 });
  const meeting =
    input.meeting ??
    getFirstMeeting({
      runner: fouledFrom,
      runnerTo: runsOnTo,
      runnerPace: Math.min(balance.fouledMaxPace, pace * balance.fouledPaceShare),
      chaser: offenderFrom,
      chaserPace: getSprintMetersPerSecond(input.offender.raw.stats.speed),
    });
  const timing = toTiming(meeting.seconds);
  const defendingSide = input.offender.side;
  const inBox = isInOwnPenaltyArea(defendingSide, input.judgedSpot);
  const meetingPoint = toMetres(meeting.point);
  const heading =
    pace > 0.2
      ? { x: velocity.x / pace, y: velocity.y / pace }
      : { x: 0, y: input.fouled.side === "home" ? -1 : 1 };
  const place = (point: Metres) => {
    const at = toUnits(point);
    return { x: clamp(at.x, 3, 97), y: clamp(at.y, 4.6, 95.4) };
  };
  const moved = place(
    input.meeting
      ? meetingPoint
      : {
          x: meetingPoint.x + heading.x * balance.footMeters,
          y: meetingPoint.y + heading.y * balance.footMeters,
        },
  );
  // The few steps he still takes never turn a free kick into a penalty or back.
  const spot =
    isInOwnPenaltyArea(defendingSide, moved) === inBox
      ? moved
      : { x: clamp(input.judgedSpot.x, 3, 97), y: clamp(input.judgedSpot.y, 4.6, 95.4) };
  const ball = toMetres(spot);
  const fouledAt = runTo(
    fouledFrom,
    { x: ball.x - heading.x * balance.footMeters, y: ball.y - heading.y * balance.footMeters },
    timing.whistleAtMs,
  );
  const offenderAt = runTo(
    offenderFrom,
    standOff(fouledAt, toMetres(offenderFrom), input.offender),
    timing.whistleAtMs,
  );
  return { spot, fouledAt: toUnits(fouledAt), offenderAt: toUnits(offenderAt), ...timing };
}

/** FT6: a foul in the fight for a loose or a dropping ball: both go to it. */
export function getLooseFoulContact(input: {
  offender: InternalLineupPlayer;
  fouled: InternalLineupPlayer;
  spot: TrajectoryPoint;
  positionState: PositionState;
}): FoulContact {
  const balance = FOUL_CONTACT_BALANCE;
  const ball = toMetres(input.spot);
  const offenderFrom = getPlayerPosition(input.positionState, input.offender);
  const fouledFrom = getPlayerPosition(input.positionState, input.fouled);
  const runSeconds = (player: InternalLineupPlayer, from: TrajectoryPoint) =>
    balance.reactSeconds +
    Math.max(0, gapOf(toMetres(from), ball) - balance.footMeters) /
      getSprintMetersPerSecond(player.raw.stats.speed);
  const timing = toTiming(
    Math.max(runSeconds(input.offender, offenderFrom), runSeconds(input.fouled, fouledFrom)),
  );
  const fouledAt = runTo(
    fouledFrom,
    besides(ball, toMetres(fouledFrom), balance.footMeters),
    timing.whistleAtMs,
  );
  const offenderAt = runTo(
    offenderFrom,
    standOff(fouledAt, toMetres(offenderFrom), input.offender),
    timing.whistleAtMs,
  );
  return {
    spot: { ...input.spot },
    fouledAt: toUnits(fouledAt),
    offenderAt: toUnits(offenderAt),
    ...timing,
  };
}

/** Until the whistle everybody runs on as he was; then he slows and stands. */
export function getStopTargets(input: {
  players: InternalLineupPlayer[];
  positionState: PositionState;
  whistleAtMs: number;
}): Map<number, SetPiecePlayerTarget> {
  const balance = FOUL_CONTACT_BALANCE;
  const seconds = (input.whistleAtMs / 1000) * balance.movementShare + balance.brakeSeconds;
  return new Map(
    input.players.map((player) => {
      const state = input.positionState.players.get(player.userPlayerId);
      const at = getPlayerPosition(input.positionState, player);
      const target: SetPiecePlayerTarget = {
        target: {
          x: clamp(at.x + Number(state?.vx ?? 0) * seconds, 1, 99),
          y: clamp(at.y + Number(state?.vy ?? 0) * seconds, 1, 99),
        },
        intent: "anchor",
        aiState: "HOLD_POSITION",
        exact: true,
        stop: true,
      };
      return [player.userPlayerId, target];
    }),
  );
}

/** FT1, FT4: where everybody is when the whistle goes. */
export function getFoulTargets(input: {
  contact: FoulContact;
  offender: InternalLineupPlayer;
  fouled: InternalLineupPlayer;
  players: InternalLineupPlayer[];
  positionState: PositionState;
}): Map<number, SetPiecePlayerTarget> {
  const targets = getStopTargets({
    players: input.players,
    positionState: input.positionState,
    whistleAtMs: input.contact.whistleAtMs,
  });
  targets.set(input.fouled.userPlayerId, {
    target: input.contact.fouledAt,
    intent: "recover",
    aiState: "TACKLE_RECOVERY",
    exact: true,
    stop: true,
  });
  targets.set(input.offender.userPlayerId, {
    target: input.contact.offenderAt,
    intent: "press",
    aiState: "TACKLE_COMMIT",
    exact: true,
    stop: true,
  });
  return targets;
}

/** The ball goes with the fouled man to the spot and rests there from the whistle on. */
export function getFoulBallPath(from: TrajectoryPoint, contact: FoulContact): TrajectoryPoint[] {
  const share = contact.whistleAtMs / contact.durationMs;
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const done = Math.min(1, (index + 1) / FRAMES_PER_ACTION / share);
    return {
      x: from.x + (contact.spot.x - from.x) * done,
      y: from.y + (contact.spot.y - from.y) * done,
    };
  });
}

/** What the client needs to show the foul in time (FT3, FT7). */
export function getFoulTimingFields(contact: FoulContact) {
  return {
    contactAtMs: contact.contactAtMs,
    whistleAtMs: contact.whistleAtMs,
    restartHoldMs: contact.durationMs - contact.whistleAtMs,
  };
}

/** FT5: played on: he is on the fouled man's heels when the frame ends. */
export function getPlayOnOffenderTarget(input: {
  offender: InternalLineupPlayer;
  /** Where the fouled man gets to in this frame. */
  fouledTo: TrajectoryPoint;
  durationMs: number;
  positionState: PositionState;
}): SetPiecePlayerTarget {
  const from = getPlayerPosition(input.positionState, input.offender);
  const target = runTo(
    from,
    besides(toMetres(input.fouledTo), toMetres(from), FOUL_CONTACT_BALANCE.bodyMeters),
    input.durationMs,
  );
  return {
    target: toUnits(target),
    intent: "press",
    aiState: "TACKLE_COMMIT",
    exact: true,
    stop: true,
  };
}

/** FT2: how long the frame of a step-in lasts, so that both can run to where they meet. */
export function getStepInDurationMs(meetingSeconds: number, isBeaten: boolean): number {
  const balance = FOUL_CONTACT_BALANCE;
  return Math.round(
    meetingSeconds * 1000 + (isBeaten ? balance.stepInBeatenMs : balance.stepInAfterMs),
  );
}

/** FT2: both are where they met when the frame ends; a carrier who got past is beyond it. */
export function getStepInTargets(input: {
  defender: InternalLineupPlayer;
  actor: InternalLineupPlayer;
  meetingPoint: TrajectoryPoint;
  /** Where a carrier who beats him gets to. */
  pastPoint: TrajectoryPoint | null;
  durationMs: number;
  positionState: PositionState;
}): Map<number, SetPiecePlayerTarget> {
  const balance = FOUL_CONTACT_BALANCE;
  const actorFrom = getPlayerPosition(input.positionState, input.actor);
  const defenderFrom = getPlayerPosition(input.positionState, input.defender);
  const ball = toMetres(input.meetingPoint);
  const metAt = besides(ball, toMetres(actorFrom), balance.footMeters);
  const actorAt = runTo(
    actorFrom,
    input.pastPoint ? toMetres(input.pastPoint) : metAt,
    input.durationMs,
  );
  const defenderAt = runTo(
    defenderFrom,
    besides(metAt, toMetres(defenderFrom), balance.bodyMeters),
    input.durationMs,
  );
  return new Map<number, SetPiecePlayerTarget>([
    [
      input.defender.userPlayerId,
      { target: toUnits(defenderAt), intent: "press", aiState: "TACKLE_COMMIT", exact: true },
    ],
    [
      input.actor.userPlayerId,
      {
        target: toUnits(actorAt),
        intent: input.pastPoint ? "run" : "recover",
        aiState: input.pastPoint ? "DRIBBLE" : "TACKLE_RECOVERY",
        exact: true,
        stop: !input.pastPoint,
      },
    ],
  ]);
}
