/**
 * Ball paths, loose-ball rolling, carry position, display speed and the ball race.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import {
  getPassRaceDelay,
  getPlayerAggression,
  getPlayerEngagementShare,
} from "./match-engagement.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  BALL_FLIGHT_BALANCE,
  getGroundPassArrivalSpeed,
  metersBetween as ballFlightMeters,
  rollBall,
} from "./match-ball-flight.util";
import { EMatchEvent } from "./enums";
import type { LoftedDefencePlan } from "./match-aerial-duel.util";
import { TrajectoryPoint } from "./match-skills.util";
import { PlayerAIState } from "./match-movement.util";
import { BALL_RACE_BALANCE, planBallRace, type RacePlayer } from "./match-ball-race.util";
import { isInPenaltyArea } from "./match-tactics-shape.util";
import type {
  MatchStep,
  MatchRenderPlayer,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { FRAME_DURATION_MS, FRAMES_PER_ACTION } from "./match-constants";
import { distance, normalizeRole, attackDirection, lerp, clamp } from "./match-geometry.util";

export function settleBallNearOwner(
  actor: InternalLineupPlayer,
  ball: TrajectoryPoint,
  ownerPull: number,
): TrajectoryPoint {
  return {
    x: clamp(lerp(ball.x, actor.anchors.x, ownerPull), 5, 95),
    y: clamp(lerp(ball.y, actor.anchors.y, ownerPull), 5, 95),
  };
}

export const LOOSE_BALL_BALANCE = Object.freeze({
  /** A player who gets to the ball within this time collects it in the next frame. */
  controlWindowSeconds: 0.3,
  /** How much earlier an opponent must be to take a good pass off its receiver. */
  receiverPrioritySeconds: 0.2,
  /** First-time play in front of goal: reach, pressure and range. */
  firstTimeReach: 3.6,
  firstTimePressureSeconds: 0.55,
  firstTimeShotMeters: 16,
  firstTimeClearDepth: 18,
  /** P10: chance that the receiver's first touch runs away from him. */
  heavyTouchBase: 0.01,
  heavyTouchPressure: 0.045,
  heavyTouchLength: 0.04,
  heavyTouchLofted: 0.015,
  heavyTouchTechnique: 0.07,
  /** Frames of a rolling ball nobody has reached yet. */
  raceFrameDurationMs: 460,
});

export function isOutOfPlayBall(ball: TrajectoryPoint) {
  return ball.y <= 4.2 || ball.y >= 95.8 || ball.x <= 4.2 || ball.x >= 95.8;
}

export function advanceLooseBall(snapshot: MatchSnapshot): TrajectoryPoint {
  return advanceLooseBallWithSpeed(snapshot).point;
}

/**
 * logic.md 25.51 CB4: a ball off a leg, a body or a challenge that carries no
 * roll speed of its own rolls on with part of the pace it had in its frame.
 * Passes along the ground, shots and what comes off a keeper keep their old
 * roll (BF8).
 */
function getCarriedRollSpeed(snapshot: MatchSnapshot): number | null {
  const loose = snapshot.ball.loose;
  if (loose?.rollSpeed != null) return loose.rollSpeed;
  const event = snapshot.highlight?.event;
  if (event === EMatchEvent.PASS) return null;
  // A ball knocked off his foot by a tackle has no loose state of its own.
  if (!loose && (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE)) {
    return getRollingBallSpeed(snapshot);
  }
  return loose?.source === "touch" || loose?.source === "tackle" || loose?.source === "clearance"
    ? getRollingBallSpeed(snapshot)
    : null;
}

/**
 * Where a loose ball is after the next race frame. logic.md 25.23 BF7: a ball
 * that carries a roll speed (lofted pass, clearance, 25.51 CB4) slows down over
 * time and keeps the speed it has left, over the line too (CB5); any other
 * ball keeps its old short roll.
 */
export function advanceLooseBallWithSpeed(snapshot: MatchSnapshot): {
  point: TrajectoryPoint;
  rollSpeed?: number;
} {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const rollSpeed = getCarriedRollSpeed(snapshot);
  if (rollSpeed != null) {
    const heading = getLooseBallHeading(snapshot);
    if (!heading) return { point: current, rollSpeed: 0 };
    const rolled = rollBall({
      from: current,
      heading,
      speed: rollSpeed,
      seconds: LOOSE_BALL_BALANCE.raceFrameDurationMs / 1000,
    });
    return {
      point: {
        x: clamp(rolled.point.x, 2, 98),
        y: clamp(rolled.point.y, 2, 98),
      },
      rollSpeed: rolled.speed,
    };
  }
  return { point: advanceLooseBallLegacy(snapshot) };
}

/**
 * logic.md 25.37 LB2: m/s a loose ball still has at the end of its frame: its
 * carried roll speed (BF6–BF7), a ground pass's pace at its target, or part of
 * the pace a rebound or a scramble showed.
 */
export function getRollingBallSpeed(snapshot: MatchSnapshot): number {
  const rollSpeed = snapshot.ball.loose?.rollSpeed;
  if (rollSpeed != null) return rollSpeed;
  // logic.md 25.51 CB4: off a player, only the way since his touch counts.
  const contact = snapshot.highlight?.contact;
  if (contact) {
    const seconds = Math.max(0.2, (Number(snapshot.durationMs ?? 400) - contact.atMs) / 1000);
    return clamp(
      (ballFlightMeters(contact, snapshot.ball) / seconds) * BALL_FLIGHT_BALANCE.looseRollKeep,
      0,
      BALL_FLIGHT_BALANCE.looseRollMaxSpeed,
    );
  }
  const from = {
    x: Number(snapshot.ball.fromX ?? snapshot.ball.x),
    y: Number(snapshot.ball.fromY ?? snapshot.ball.y),
  };
  const meters = ballFlightMeters(from, snapshot.ball);
  if (snapshot.highlight?.event === EMatchEvent.PASS) return getGroundPassArrivalSpeed(meters);
  return clamp((meters / Math.max(0.2, Number(snapshot.durationMs ?? 400) / 1000)) * 0.6, 0, 10);
}

/** Direction the ball was travelling at the end of the frame (pitch units). */
export function getLooseBallHeading(snapshot: MatchSnapshot): TrajectoryPoint | null {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const previous = [...(snapshot.ball.trajectory ?? [])]
    .reverse()
    .find(
      (point) =>
        Number.isFinite(point.x) && Number.isFinite(point.y) && distance(point, current) >= 0.04,
    ) ?? {
    x: Number(snapshot.ball.fromX ?? current.x),
    y: Number(snapshot.ball.fromY ?? current.y),
  };
  const heading = { x: current.x - previous.x, y: current.y - previous.y };
  return Math.hypot(heading.x, heading.y) < 0.02 ? null : heading;
}

function advanceLooseBallLegacy(snapshot: MatchSnapshot): TrajectoryPoint {
  const current = { x: snapshot.ball.x, y: snapshot.ball.y };
  const previousTrajectoryPoint = [...(snapshot.ball.trajectory ?? [])]
    .reverse()
    .find(
      (point) =>
        Number.isFinite(point.x) && Number.isFinite(point.y) && distance(point, current) >= 0.04,
    );
  const from = previousTrajectoryPoint ?? {
    x: Number(snapshot.ball.fromX ?? current.x),
    y: Number(snapshot.ball.fromY ?? current.y),
  };
  const vx = current.x - from.x;
  const vy = current.y - from.y;
  const speed = Math.hypot(vx, vy);

  if (speed < 0.08) return current;

  const rollDistance = clamp(speed * 0.32, 0.15, 2.6);
  return {
    x: clamp(current.x + (vx / speed) * rollDistance, 4.1, 95.9),
    y: clamp(current.y + (vy / speed) * rollDistance, 4.1, 95.9),
  };
}

export function shouldAttachBallToOwner(event: EMatchEvent | null) {
  return ![
    EMatchEvent.PASS,
    EMatchEvent.OFFSIDE,
    EMatchEvent.FREE_KICK,
    EMatchEvent.THROW_IN,
    EMatchEvent.CORNER_KICK,
    EMatchEvent.GOAL_KICK,
    EMatchEvent.PENALTY,
    EMatchEvent.BLOCK,
    EMatchEvent.SHOOT,
    EMatchEvent.GOALKEEPER_SAVE,
    EMatchEvent.GOAL,
  ].includes(event as EMatchEvent);
}

export function getBallCarryPosition(player: MatchRenderPlayer): TrajectoryPoint {
  const vx = Number(player.vx ?? player.move?.directionX ?? 0);
  const vy = Number(player.vy ?? player.move?.directionY ?? 0);
  const speed = Math.hypot(vx, vy);
  const direction =
    speed > 0.02
      ? { x: vx / speed, y: vy / speed }
      : {
          x: Number(player.move?.directionX ?? 0),
          y: Number(player.move?.directionY ?? (player.side === "home" ? -1 : 1)),
        };

  return {
    x: clamp(player.x + direction.x * 0.65, 0, 100),
    y: clamp(player.y + direction.y * 0.65, 0, 100),
  };
}

export function pathBetween(from: TrajectoryPoint, to: TrajectoryPoint): TrajectoryPoint[] {
  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const progress = (index + 1) / FRAMES_PER_ACTION;
    const t = progress * progress * (3 - 2 * progress);
    return { x: clamp(lerp(from.x, to.x, t), 4, 96), y: clamp(lerp(from.y, to.y, t), 4, 96) };
  });
}

export function fixedBallPath(x: number, y: number): TrajectoryPoint[] {
  return Array.from({ length: FRAMES_PER_ACTION }, () => ({ x, y }));
}

export type BallChaseOrder = {
  target: TrajectoryPoint;
  /** Share of a full sprint: below 1 while the ball is still on its way. */
  speedScale: number;
  /** logic.md 25.21 AD13: the cover runs to his spot, not at the ball. */
  aiState?: PlayerAIState;
};

/** logic.md 25.21 AD13: the reader attacks the drop, the second man covers it. */
export function getLoftedDefenceChase(input: {
  plan: LoftedDefencePlan | null | undefined;
  landing: TrajectoryPoint;
  flightSeconds: number | null | undefined;
  /** AD17: the receiver reads his own pass and meets it where it really drops. */
  receiverId?: number | null;
}): Map<number, BallChaseOrder> | undefined {
  const { plan } = input;
  if (!plan) return undefined;
  const flight = Math.max(0.2, input.flightSeconds ?? 1);
  // A late read: he only runs for the part of the flight after he reacts.
  const share = (id: number) => clamp((flight - (plan.delays.get(id) ?? 0)) / flight, 0.3, 1);
  const orders = new Map<number, BallChaseOrder>();
  if (input.receiverId != null) {
    // AD17: he reads his own pass like AD12; a late read is a late run.
    orders.set(input.receiverId, {
      target: { x: input.landing.x, y: input.landing.y },
      speedScale: clamp((flight - plan.receiverDelay) / flight, 0.3, 1),
      aiState: "RECEIVE_PASS",
    });
  }
  if (plan.goerId != null) {
    orders.set(plan.goerId, {
      target: { x: input.landing.x, y: input.landing.y },
      speedScale: share(plan.goerId),
      aiState: "PRESS_BALL",
    });
  }
  if (plan.coverId != null && plan.coverPoint) {
    orders.set(plan.coverId, {
      target: plan.coverPoint,
      speedScale: LOFTED_COVER_SPEED_SHARE * share(plan.coverId),
      aiState: "COVER_SPACE",
    });
  }
  return orders;
}

/** AD13: the cover gets there briskly, not flat out. */
const LOFTED_COVER_SPEED_SHARE = 0.85;

export const RACE_CHASE_BALANCE = Object.freeze({
  /** Brings the PRESS_BALL sprint up to BALL_RACE_BALANCE.sprintSpeed. */
  sprintMultiplier: 1.4,
  /** Share of the frame left after the block / save / deflection happens. */
  reactionScale: 0.62,
  /** A marker closing down the receiver stops this far goal-side of the ball. */
  closeDownGap: 1.5,
  /** logic.md 25.59 RP5: he arrives with the pass; 2.6 units and 0.82 left him nearly three metres off. */
  closeDownScale: 0.95,
  /** Chasers run through the ball instead of braking in front of it. */
  runThrough: 1.6,
  /** The shooter follows up his own shot within this distance of the rebound. */
  shooterFollowDistance: 30,
  /** Seconds behind the ball at which a pass counts as "not his any more". */
  lateReceiverSeconds: 0.25,
});

export function toRacePlayers(
  lineups: InternalLineupPlayer[][],
  positionState: PositionState,
  /** logic.md 25.66 DE6: the side whose pass this is. */
  passSide: InternalLineupPlayer["side"] | null = null,
): RacePlayer[] {
  return lineups.flat().map((player) => {
    const state = positionState.players.get(player.userPlayerId);
    const position = state ? { x: state.x, y: state.y } : { x: player.anchors.x, y: player.anchors.y };
    return {
      id: player.userPlayerId,
      side: player.side,
      isGoalkeeper: normalizeRole(player.role) === "GK",
      position,
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
      // logic.md 5.10 PB11: a Fox in the Box reads loose balls in the box first.
      speed:
        player.playStyle === "fox_in_the_box" && isInPenaltyArea(position, player.side)
          ? player.raw.stats.speed + FOX_LOOSE_BALL_PACE * Number(player.playStyleStrength ?? 0.75)
          : player.raw.stats.speed,
      stamina: player.stamina,
      tackle: player.raw.stats.tackle,
      aggression: getPlayerAggression(player),
      balance: player.raw.stats.balance,
      delay:
        (state?.aiState === "KEEPER_DIVE"
          ? 0.55
          : player.tackleState?.phase === "recovery"
            ? 0.5
            : 0) +
        (passSide != null && player.side !== passSide && normalizeRole(player.role) !== "GK"
          ? getPassRaceDelay(getPlayerEngagementShare(player))
          : 0),
    };
  });
}

/** logic.md 5.10 PB11: speed points the Fox in the Box gains in a loose-ball race in the box. */
const FOX_LOOSE_BALL_PACE = 8;

/** Sprint orders for a frame in which nobody controls the ball (logic.md 25.2, 25.4). */
export function planSnapshotBallRace(input: {
  matchStep: MatchStep;
  event: EMatchEvent | null;
  controlledOwnerId: number | null;
  intendedReceiverId: number | null;
  passPending: boolean;
  ball: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  actionDeltaSeconds: number;
  lineups: InternalLineupPlayer[][];
  positionState: PositionState;
  keeperActionId: number | null;
  committedIds: number[];
  shooterId: number | null;
}): Map<number, BallChaseOrder> {
  const orders = new Map<number, BallChaseOrder>();
  const isRaceEvent =
    input.event === EMatchEvent.PASS ||
    input.event === EMatchEvent.INTERCEPTION ||
    input.event === EMatchEvent.BLOCK ||
    input.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.event === EMatchEvent.SHOOT ||
    input.event === EMatchEvent.TACKLE ||
    input.event === EMatchEvent.SLIDE_TACKLE ||
    input.event === EMatchEvent.SKILL_USED;
  if (input.matchStep !== "play" || input.controlledOwnerId != null || !isRaceEvent) return orders;
  if (isOutOfPlayBall(input.ball)) return orders;

  const balance = RACE_CHASE_BALANCE;
  const passSide =
    input.event === EMatchEvent.PASS && input.intendedReceiverId != null
      ? (input.lineups.flat().find((player) => player.userPlayerId === input.intendedReceiverId)
          ?.side ?? null)
      : null;
  const players = toRacePlayers(input.lineups, input.positionState, passSide);
  const excludeIds = new Set(input.committedIds);
  if (input.keeperActionId != null) excludeIds.add(input.keeperActionId);
  const plan = planBallRace({ players, point: input.ball, excludeIds });
  const runThrough = (from: TrajectoryPoint, target: TrajectoryPoint) => {
    const gap = distance(from, target);
    if (gap < BALL_RACE_BALANCE.reach) return target;
    return {
      x: clamp(target.x + ((target.x - from.x) / gap) * balance.runThrough, 3, 97),
      y: clamp(target.y + ((target.y - from.y) / gap) * balance.runThrough, 3, 97),
    };
  };

  const receiver =
    input.event === EMatchEvent.PASS && input.intendedReceiverId != null
      ? (plan.arrivals.find((item) => item.player.id === input.intendedReceiverId) ?? null)
      : null;
  if (receiver) {
    const receiverIsLate =
      input.passPending ||
      receiver.seconds > input.actionDeltaSeconds + balance.lateReceiverSeconds;
    plan.chasers.forEach((chaser, playerId) => {
      if (playerId === receiver.player.id) return;
      const arrival = plan.arrivals.find((item) => item.player.id === playerId);
      if (!arrival) return;
      const isTeammate = arrival.player.side === receiver.player.side;
      // The pass is on its way to a man who will be there: his team-mates keep
      // their jobs, one opponent closes him down.
      if (!receiverIsLate && (isTeammate || chaser.role !== "first")) return;
      const beatsReceiver =
        arrival.seconds + BALL_RACE_BALANCE.duelSeconds < receiver.seconds || receiverIsLate;
      if (beatsReceiver) {
        orders.set(playerId, {
          target: runThrough(arrival.player.position, chaser.target),
          speedScale: 1,
        });
        return;
      }
      if (arrival.player.isGoalkeeper) return;
      if (arrival.seconds > receiver.seconds + BALL_RACE_BALANCE.secondChaserSeconds) return;
      const towardOwnGoal = -attackDirection(arrival.player.side);
      orders.set(playerId, {
        target: {
          x: clamp(input.ball.x + (50 - input.ball.x) * 0.03, 5, 95),
          y: clamp(input.ball.y + towardOwnGoal * balance.closeDownGap, 5, 95),
        },
        speedScale: balance.closeDownScale,
      });
    });
    return orders;
  }

  const isFirstMoment =
    input.event === EMatchEvent.BLOCK ||
    input.event === EMatchEvent.GOALKEEPER_SAVE ||
    input.event === EMatchEvent.SHOOT ||
    input.event === EMatchEvent.INTERCEPTION;
  plan.chasers.forEach((chaser, playerId) => {
    const arrival = plan.arrivals.find((item) => item.player.id === playerId);
    if (!arrival) return;
    orders.set(playerId, {
      target:
        chaser.role === "first" || chaser.role === "keeper"
          ? runThrough(arrival.player.position, chaser.target)
          : chaser.target,
      speedScale: isFirstMoment ? balance.reactionScale : 1,
    });
  });
  // The shooter goes for the ball itself, even when the plan would have him
  // wait for the second ball on the other side (a saved penalty).
  const shooter = plan.arrivals.find((item) => item.player.id === input.shooterId);
  if (
    shooter &&
    plan.chasers.get(shooter.player.id)?.role !== "first" &&
    !excludeIds.has(shooter.player.id) &&
    shooter.distance <= balance.shooterFollowDistance
  ) {
    orders.set(shooter.player.id, { target: input.ball, speedScale: balance.reactionScale });
  }
  return orders;
}

export function alignBallPathEndpoint(
  path: TrajectoryPoint[],
  endpoint: TrajectoryPoint,
): TrajectoryPoint[] {
  if (!path.length) {
    return [{ ...endpoint }];
  }

  const sourceEnd = path[path.length - 1];
  const correction = {
    x: endpoint.x - sourceEnd.x,
    y: endpoint.y - sourceEnd.y,
  };
  const divisor = Math.max(1, path.length - 1);

  return path.map((point, index) => {
    const progress = index / divisor;
    const correctionShare = progress * progress;
    return {
      x: clamp(point.x + correction.x * correctionShare, 0, 100),
      y: clamp(point.y + correction.y * correctionShare, 0, 100),
    };
  });
}

export function getBallVisualSpeed(
  event: EMatchEvent | null,
  activeSkill: EPlayerSkill | null,
  from?: TrajectoryPoint,
  to?: TrajectoryPoint,
  durationMs = FRAME_DURATION_MS,
) {
  if (activeSkill === EPlayerSkill.SHOOT_THUNDER) return 10.5;
  if (activeSkill === EPlayerSkill.KAISER_SHOT) return 11;
  if (activeSkill === EPlayerSkill.EAGLE_EYE) return 6;
  if (activeSkill === EPlayerSkill.DRIBBLE_MAGIC) {
    return 5.5;
  }
  if (activeSkill === EPlayerSkill.LIGHTNING_DRIBBLE) return 8;
  if (activeSkill === EPlayerSkill.TANK_TACKLE) return 5.5;
  if (
    event === EMatchEvent.PENALTY ||
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.GOALKEEPER_SAVE
  ) {
    return 10;
  }

  if (event === EMatchEvent.PASS) {
    const travelDistance = from && to ? distance(from, to) : 12;
    const presentationSeconds = Math.max(0.2, durationMs / 1000);
    return clamp(4.6 + (travelDistance / presentationSeconds) * 0.055, 5, 9.5);
  }
  if (activeSkill) return 9;
  return 5;
}
