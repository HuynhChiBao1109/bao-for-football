/**
 * logic.md 25.23 BF1–BF8: how a lofted ball, a clearance or a ball coming off
 * a player moves. Presentation timing is deterministic; how fast the ball goes
 * and how far it runs on follow the players' stats with seeded randomness.
 */

export type BallFlightPoint = { x: number; y: number };
export type BallFlightRandom = () => number;

/** Metres per pitch unit across (x) and along (y) the pitch. */
const METERS_PER_UNIT_X = 0.68;
const METERS_PER_UNIT_Y = 1.05;

export const BALL_FLIGHT_BALANCE = Object.freeze({
  /** BF1: the moment of the touch itself (s). */
  contactSeconds: 0.1,
  /** BF2: horizontal speed (m/s) of a headed clearance, weak to strong in the air. */
  headerSpeedMin: 11,
  headerSpeedMax: 17,
  /** BF2: random spread on a header's speed (±). */
  headerSpeedSpread: 0.15,
  /** BF2: share of the incoming speed a ball keeps off a leg or a body. */
  deflectionKeepMin: 0.25,
  deflectionKeepMax: 0.45,
  /** BF3: kicked clearance speed (m/s), poor to clean strike. */
  kickedSpeedMin: 16,
  kickedSpeedMax: 24,
  kickedSpeedSpread: 0.1,
  kickedContactSeconds: 0.12,
  /** BF6: horizontal speed a lofted pass keeps after it bounces: best and worst passer. */
  bounceKeepBest: 0.3,
  bounceKeepWorst: 0.55,
  bounceKeepSpread: 0.2,
  /** BF6: a headed or kicked clearance keeps this share. */
  clearanceBounceKeepMin: 0.4,
  clearanceBounceKeepMax: 0.6,
  /** BF7: speed (m/s) a bouncing, rolling ball loses every second. */
  rollDeceleration: 4,
  /** BF7: below this (m/s) it has stopped. */
  stopSpeed: 0.6,
  /** BF5: the receive frame lasts at least / at most this long (ms). */
  minReceiveMs: 400,
  maxReceiveMs: 1_000,
  /** Share of a frame's duration the players actually move (getMatchMovementDeltaSeconds). */
  movementShare: 0.72,
  /** Ball carried this far (pitch units) ahead of the player's feet. */
  carryOffsetUnits: 0.65,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, alpha: number) => from + (to - from) * alpha;
const spread = (random: BallFlightRandom, share: number) => 1 + (random() * 2 - 1) * share;

export function metersBetween(left: BallFlightPoint, right: BallFlightPoint): number {
  return Math.hypot(
    (left.x - right.x) * METERS_PER_UNIT_X,
    (left.y - right.y) * METERS_PER_UNIT_Y,
  );
}

/** Length of a path in metres. */
export function pathMeters(points: BallFlightPoint[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += metersBetween(points[index - 1], points[index]);
  }
  return total;
}

/** Point `meters` metres from `from` in the direction of `towards` (pitch units). */
export function stepAlong(
  from: BallFlightPoint,
  towards: BallFlightPoint,
  meters: number,
): BallFlightPoint {
  const length = metersBetween(from, towards);
  if (length < 1e-6) return { ...from };
  const share = meters / length;
  return {
    x: from.x + (towards.x - from.x) * share,
    y: from.y + (towards.y - from.y) * share,
  };
}

/** BF2: horizontal speed of a headed clearance. `aerial` is 0–1 (heading, jumping). */
export function getHeaderClearanceSpeed(aerial: number, random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return (
    lerp(balance.headerSpeedMin, balance.headerSpeedMax, clamp(aerial, 0, 1)) *
    spread(random, balance.headerSpeedSpread)
  );
}

/** BF2: speed of a ball that comes off a leg or a body. */
export function getDeflectionSpeed(incomingSpeed: number, random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return (
    Math.max(0, incomingSpeed) *
    lerp(balance.deflectionKeepMin, balance.deflectionKeepMax, random())
  );
}

/** BF3: speed of a kicked clearance. `quality` is the clearance quality, 0–1. */
export function getKickedClearanceSpeed(quality: number, random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return (
    lerp(balance.kickedSpeedMin, balance.kickedSpeedMax, clamp(quality, 0, 1)) *
    spread(random, balance.kickedSpeedSpread)
  );
}

/** BF3: presentation time (ms) of a kicked clearance over `meters`. */
export function getKickedClearanceDurationMs(meters: number, speed: number): number {
  return Math.round(
    (BALL_FLIGHT_BALANCE.kickedContactSeconds + Math.max(0, meters) / Math.max(1, speed)) * 1000,
  );
}

/**
 * BF1: a frame in which the ball reaches a player and comes off him. Returns
 * its duration and the share of it spent reaching the contact.
 */
export function getReboundFlightTiming(input: {
  /** Metres the ball travels to the contact, and how fast. */
  incomingMeters: number;
  incomingSpeed: number;
  /** Metres it travels after the contact, and how fast. */
  outgoingMeters: number;
  outgoingSpeed: number;
}): { durationMs: number; contactShare: number } {
  const incomingSeconds = Math.max(0, input.incomingMeters) / Math.max(1, input.incomingSpeed);
  const outgoingSeconds = Math.max(0, input.outgoingMeters) / Math.max(1, input.outgoingSpeed);
  const total = incomingSeconds + BALL_FLIGHT_BALANCE.contactSeconds + outgoingSeconds;
  return {
    durationMs: Math.round(total * 1000),
    contactShare: clamp(
      (incomingSeconds + BALL_FLIGHT_BALANCE.contactSeconds / 2) / Math.max(0.001, total),
      0.1,
      0.9,
    ),
  };
}

/**
 * BF6: horizontal speed (m/s) of a lofted pass as it comes down. The frames
 * show the flight faster than it is; a real lofted ball travels ~12–22 m/s.
 */
export function getLoftedLandingSpeed(meters: number): number {
  return clamp(11 + Math.max(0, meters) * 0.18, 12, 22);
}

/** BF6: share of its flight speed a lofted pass keeps after bouncing. */
export function getLoftedBounceKeep(loftedPass: number, random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return clamp(
    lerp(balance.bounceKeepWorst, balance.bounceKeepBest, clamp(loftedPass / 100, 0, 1)) *
      spread(random, balance.bounceKeepSpread),
    0.1,
    0.8,
  );
}

/** BF6: share of its speed a clearance keeps after bouncing. */
export function getClearanceBounceKeep(random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return lerp(balance.clearanceBounceKeepMin, balance.clearanceBounceKeepMax, random());
}

/**
 * BF7: a ball rolling at `speed` m/s for `seconds`, slowing down. Returns how
 * far it went (m) and its speed afterwards (0 once stopped).
 */
export function rollDistance(speed: number, seconds: number): { meters: number; speed: number } {
  const balance = BALL_FLIGHT_BALANCE;
  const start = Math.max(0, speed);
  if (start < balance.stopSpeed || seconds <= 0) return { meters: 0, speed: 0 };
  const stopSeconds = start / balance.rollDeceleration;
  const time = Math.min(seconds, stopSeconds);
  const meters = start * time - 0.5 * balance.rollDeceleration * time * time;
  const end = start - balance.rollDeceleration * time;
  return { meters, speed: end < balance.stopSpeed ? 0 : end };
}

/** BF7: roll a ball from `from` along `heading` (pitch-unit vector). */
export function rollBall(input: {
  from: BallFlightPoint;
  heading: BallFlightPoint;
  speed: number;
  seconds: number;
}): { point: BallFlightPoint; speed: number } {
  const roll = rollDistance(input.speed, input.seconds);
  if (roll.meters <= 0) return { point: { ...input.from }, speed: 0 };
  const towards = { x: input.from.x + input.heading.x, y: input.from.y + input.heading.y };
  return { point: stepAlong(input.from, towards, roll.meters), speed: roll.speed };
}

/** Sprint speed (m/s) from the 0–100 speed stat. */
export function getSprintMetersPerSecond(speedStat: number): number {
  return 5.5 + clamp(speedStat, 0, 100) * 0.03;
}

/**
 * BF5: the receiver of a lofted pass meets it where it has run on to; the ball
 * is never pulled back to him. Returns where he takes it, how long the frame
 * lasts and where he stands when it is at his feet.
 */
export function getLoftedReceiveMeeting(input: {
  passOrigin: BallFlightPoint;
  landing: BallFlightPoint;
  receiver: BallFlightPoint;
  receiverSpeed: number;
  /** m/s the ball still has after bouncing (BF6). */
  bounceSpeed: number;
}): { ball: BallFlightPoint; receiverAt: BallFlightPoint; durationMs: number } | null {
  const balance = BALL_FLIGHT_BALANCE;
  const gap = metersBetween(input.receiver, input.landing);
  if (gap < 0.5) return null;
  const heading = {
    x: input.landing.x - input.passOrigin.x,
    y: input.landing.y - input.passOrigin.y,
  };
  if (Math.hypot(heading.x, heading.y) < 1e-6) return null;
  const speed = Math.max(1, input.receiverSpeed);
  const reachSeconds = (balance.maxReceiveMs / 1000) * balance.movementShare * 1.3;
  // Too far to reach within one receive frame: the usual race plays it out.
  if (gap / speed > reachSeconds) return null;
  // He chases a ball that keeps rolling: settle the meeting point in two steps.
  let ball = input.landing;
  let seconds = gap / speed;
  for (let step = 0; step < 2; step += 1) {
    ball = rollBall({ from: input.landing, heading, speed: input.bounceSpeed, seconds }).point;
    seconds = metersBetween(input.receiver, ball) / speed;
  }
  if (seconds > reachSeconds) {
    // He cushions it as it drops: it runs on only as far as he can still meet it.
    let low = 0;
    let high = metersBetween(input.landing, ball);
    const towards = { x: input.landing.x + heading.x, y: input.landing.y + heading.y };
    for (let step = 0; step < 12; step += 1) {
      const middle = (low + high) / 2;
      const point = stepAlong(input.landing, towards, middle);
      if (metersBetween(input.receiver, point) / speed <= reachSeconds) low = middle;
      else high = middle;
    }
    ball = stepAlong(input.landing, towards, low);
    seconds = metersBetween(input.receiver, ball) / speed;
  }
  const durationMs = clamp(
    Math.round((seconds / balance.movementShare + 0.05) * 1000),
    balance.minReceiveMs,
    balance.maxReceiveMs,
  );
  // He arrives facing his run, with the ball just ahead of his feet.
  const run = metersBetween(input.receiver, ball);
  const receiverAt =
    run < 1e-6
      ? { ...ball }
      : stepAlong(ball, input.receiver, Math.min(run, balance.carryOffsetUnits * 0.85));
  return { ball, receiverAt, durationMs };
}
