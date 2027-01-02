import { getRollingReceiveMeeting, getSprintMetersPerSecond } from "./match-ball-flight.util";
import { type TrajectoryPoint } from "./match-skills.util";
import { PITCH_LENGTH_METERS, PITCH_WIDTH_METERS } from "./match-constants";
import {
  attackDirection,
  clamp,
  getPlayerPosition,
  pitchDistanceMeters,
} from "./match-geometry.util";
import {
  type BallTouch,
  type InternalLineupPlayer,
  type PositionState,
  type SetPiecePlayerTarget,
} from "./match-types";

/**
 * logic.md 8.5 TT3: what a Tank Tackle looks like. The man on the ball keeps it
 * where he is; the tank runs in, goes through him and comes out with the ball
 * (or knocks it on ahead of him).
 *
 * Measured before (24 matches, 77 tackles): at a first touch the tank moved 2 m
 * and the ball rolled to his feet; against a carrier from up to 14 m the man
 * on the ball ran 7 m into him. Both looked like a ball handed over.
 */
export const TANK_CHARGE_BALANCE = Object.freeze({
  /** TT3: against a carrier further away than this it is an ordinary tackle and he keeps the skill (m). */
  maxCarrierMeters: 8,
  /** …and at a first touch he only goes from this near to the ball (m). */
  maxReceiverMeters: 9,
  /** The carrier gets this far with the ball before he is caught (m). */
  carrierRunMeters: 1.2,
  /** How fast he comes in: his own sprint with this much on top, and the limit (m/s). */
  paceScale: 1.08,
  maxPace: 9,
  /** He sets off after this (s). */
  reactSeconds: 0.06,
  /** His body is at the ball from this far (m). */
  bodyMeters: 0.5,
  /** The hit is never sooner than this into the frame, and a receiver has the ball this long first (ms). */
  minContactMs: 260,
  controlMs: 90,
  /** He runs on through the man this far with the ball, or after a ball knocked loose (m). */
  throughMeters: 2,
  throughLooseMeters: 1.1,
  /** The frame after the hit (ms). */
  afterMs: 380,
  /** The man he hits is pushed back this far, and this far out of his way (m). */
  pushMeters: 1,
  pushAsideMeters: 1.3,
  /** A ball knocked loose goes at least this far ahead of him (m). */
  knockMinMeters: 2,
});

type Metres = { x: number; y: number };
const toMetres = (point: TrajectoryPoint): Metres => ({
  x: (point.x * PITCH_WIDTH_METERS) / 100,
  y: (point.y * PITCH_LENGTH_METERS) / 100,
});
const inPlay = (point: Metres): TrajectoryPoint => ({
  x: clamp((point.x * 100) / PITCH_WIDTH_METERS, 4.6, 95.4),
  y: clamp((point.y * 100) / PITCH_LENGTH_METERS, 4.6, 95.4),
});

export type TankCharge = {
  /** Where he takes the ball off the man. */
  contact: TrajectoryPoint;
  durationMs: number;
  ballTouch: BallTouch;
  /** Where the ball ends: with him, or loose. */
  ball: TrajectoryPoint;
  targets: Map<number, SetPiecePlayerTarget>;
};

/** TT3: near enough to a carrier for the skill. */
export function isInTankChargeReach(tank: TrajectoryPoint, carrier: TrajectoryPoint): boolean {
  return pitchDistanceMeters(tank, carrier) <= TANK_CHARGE_BALANCE.maxCarrierMeters;
}

/** TT3: the man on the ball (or about to take it) and where he has it when he is hit. */
export function getTankContact(input: {
  ball: TrajectoryPoint;
  /** Where a carrier is taking the ball; absent for a receiver. */
  ballTarget?: TrajectoryPoint | null;
  /** A receiver meets a rolling ball on its way. */
  rolling?: { heading: TrajectoryPoint | null; speed: number } | null;
  victim: InternalLineupPlayer;
  positionState: PositionState;
}): { point: TrajectoryPoint; atMs: number } {
  const balance = TANK_CHARGE_BALANCE;
  if (input.ballTarget) {
    const from = toMetres(input.ball);
    const to = toMetres(input.ballTarget);
    const gap = Math.hypot(to.x - from.x, to.y - from.y);
    const share = gap > 0.01 ? Math.min(1, balance.carrierRunMeters / gap) : 0;
    return {
      point: inPlay({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }),
      atMs: balance.minContactMs,
    };
  }
  const meeting = getRollingReceiveMeeting({
    ball: input.ball,
    heading: input.rolling?.heading ?? null,
    ballSpeed: input.rolling?.speed ?? 0,
    receiver: getPlayerPosition(input.positionState, input.victim),
    receiverSpeed: getSprintMetersPerSecond(input.victim.raw.stats.speed),
  });
  return {
    point: inPlay(toMetres(meeting?.ball ?? input.ball)),
    atMs: Math.max(balance.minContactMs, (meeting?.runSeconds ?? 0) * 1000 + balance.controlMs),
  };
}

export function buildTankCharge(input: {
  tank: InternalLineupPlayer;
  victim: InternalLineupPlayer;
  contact: { point: TrajectoryPoint; atMs: number };
  /** He comes out with the ball; else it is knocked loose. */
  wins: boolean;
  /** Where the engine's knock sends a loose ball, from the contact (pitch units). */
  knock?: TrajectoryPoint | null;
  positionState: PositionState;
}): TankCharge {
  const balance = TANK_CHARGE_BALANCE;
  const from = toMetres(getPlayerPosition(input.positionState, input.tank));
  const victimFrom = toMetres(getPlayerPosition(input.positionState, input.victim));
  const at = toMetres(input.contact.point);
  const gap = Math.hypot(at.x - from.x, at.y - from.y);
  // Standing on the ball already: he goes the way his side attacks.
  const along =
    gap > 0.3
      ? { x: (at.x - from.x) / gap, y: (at.y - from.y) / gap }
      : { x: 0, y: attackDirection(input.tank.side) };
  const pace = Math.min(
    balance.maxPace,
    getSprintMetersPerSecond(input.tank.raw.stats.speed) * balance.paceScale,
  );
  const atMs = Math.round(
    Math.max(
      input.contact.atMs,
      (balance.reactSeconds + Math.max(0, gap - balance.bodyMeters) / pace) * 1000,
    ),
  );
  const through = input.wins ? balance.throughMeters : balance.throughLooseMeters;
  const tankAt = { x: at.x + along.x * through, y: at.y + along.y * through };
  // The side of the line the man stood on is the side he is pushed out to.
  const offLine = (victimFrom.x - at.x) * -along.y + (victimFrom.y - at.y) * along.x;
  const side = offLine >= 0 ? 1 : -1;
  const victimAt = {
    x: at.x + along.x * balance.pushMeters - along.y * side * balance.pushAsideMeters,
    y: at.y + along.y * balance.pushMeters + along.x * side * balance.pushAsideMeters,
  };
  let ball = { x: tankAt.x + along.x * 0.5, y: tankAt.y + along.y * 0.5 };
  if (!input.wins) {
    const knock = {
      x: ((input.knock?.x ?? 0) * PITCH_WIDTH_METERS) / 100,
      y: ((input.knock?.y ?? 0) * PITCH_LENGTH_METERS) / 100,
    };
    // Hit through the man, the ball goes on ahead: never back the way he came.
    const ahead = knock.x * along.x + knock.y * along.y;
    const aside = knock.x * -along.y + knock.y * along.x;
    const forward = Math.max(balance.knockMinMeters, Math.abs(ahead));
    ball = {
      x: at.x + along.x * forward - along.y * aside,
      y: at.y + along.y * forward + along.x * aside,
    };
  }
  const tankSpot = inPlay(tankAt);
  return {
    contact: input.contact.point,
    durationMs: atMs + balance.afterMs,
    ballTouch: {
      playerId: input.tank.userPlayerId,
      point: input.contact.point,
      atMs,
      spot: tankSpot,
      aiState: "TACKLE_COMMIT",
    },
    ball: inPlay(ball),
    targets: new Map<number, SetPiecePlayerTarget>([
      [
        input.tank.userPlayerId,
        { target: tankSpot, intent: "press", aiState: "TACKLE_COMMIT", exact: true },
      ],
      [
        input.victim.userPlayerId,
        {
          target: inPlay(victimAt),
          intent: "recover",
          aiState: "TACKLE_RECOVERY",
          exact: true,
          stop: true,
        },
      ],
    ]),
  };
}
