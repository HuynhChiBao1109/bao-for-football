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
  headerSpeedMin: 9,
  headerSpeedMax: 13,
  /** BF2: random spread on a header's speed (±). */
  headerSpeedSpread: 0.15,
  /** BF2: share of the incoming speed a ball keeps off a leg or a body. */
  deflectionKeepMin: 0.25,
  deflectionKeepMax: 0.45,
  /** logic.md 25.51 CB2: a ball the keeper punches (m/s), short to long reach. */
  punchSpeedMin: 10,
  punchSpeedMax: 13,
  /** BF3 (25.51 CB2): kicked clearance speed (m/s), poor to clean strike. */
  kickedSpeedMin: 13,
  kickedSpeedMax: 18,
  kickedSpeedSpread: 0.1,
  kickedContactSeconds: 0.12,
  /** BF6: horizontal speed a lofted pass keeps after it bounces: best and worst passer. */
  bounceKeepBest: 0.3,
  bounceKeepWorst: 0.55,
  bounceKeepSpread: 0.2,
  /** BF6: a headed or kicked clearance keeps this share. */
  clearanceBounceKeepMin: 0.4,
  clearanceBounceKeepMax: 0.6,
  /** 25.51 CB5: a clearance that ends out of play slows down over the line. */
  outOfPlayTimeScale: 1.15,
  /** 25.51 CB4: share of its pace in the frame a ball off a leg or a body rolls on with. */
  looseRollKeep: 0.6,
  looseRollMaxSpeed: 10,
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

/** logic.md 25.23 BF10–BF11: how long a lofted ball is in the air. */
export type LoftedFlightKind = "lofted" | "cross" | "keeper";

export const LOFTED_FLIGHT_BALANCE = Object.freeze({
  /** BF10: seconds = base + perMeter × metres. */
  lofted: { base: 0.45, perMeter: 0.042 },
  cross: { base: 0.35, perMeter: 0.038 },
  keeper: { base: 0.6, perMeter: 0.045 },
  minSeconds: 0.8,
  maxSeconds: 3.8,
  /** BF11: time factor for kickingPower 0 and 100. */
  weakKickScale: 1.08,
  strongKickScale: 0.88,
  /** BF11: chance of a driven, flatter ball for kickingPower 0 and 100. */
  drivenChanceMin: 0.1,
  drivenChanceMax: 0.45,
  drivenScale: 0.85,
  /** BF11: random spread (±) for loftedPass 0 and 100. */
  spreadWorst: 0.08,
  spreadBest: 0.03,
});

const LOFTED_STYLES = new Set(["long", "lob", "cross", "switch"]);

export function isLoftedFlightStyle(style: string | null | undefined): boolean {
  return style != null && LOFTED_STYLES.has(style);
}

/** BF10: the kind of flight a lofted pass of this style by this passer has. */
export function getLoftedFlightKind(style: string, isKeeper: boolean): LoftedFlightKind {
  if (isKeeper) return "keeper";
  return style === "cross" ? "cross" : "lofted";
}

/** BF10: base time in the air (s) of a lofted ball over `meters`. */
export function getLoftedFlightSeconds(meters: number, kind: LoftedFlightKind): number {
  const balance = LOFTED_FLIGHT_BALANCE;
  const shape = balance[kind];
  return Math.min(
    balance.maxSeconds,
    Math.max(balance.minSeconds, shape.base + shape.perMeter * Math.max(0, meters)),
  );
}

/**
 * BF11: a stronger kick flies flatter and quicker, sometimes driven; a good
 * lofted passer weights it more evenly. Multiplies the BF10 time.
 */
export function getKickFlightScale(input: {
  kickingPower: number;
  loftedPass: number;
  random: () => number;
}): number {
  const balance = LOFTED_FLIGHT_BALANCE;
  const power = Math.min(1, Math.max(0, input.kickingPower / 100));
  const touch = Math.min(1, Math.max(0, input.loftedPass / 100));
  const strength = balance.weakKickScale + (balance.strongKickScale - balance.weakKickScale) * power;
  const drivenChance =
    balance.drivenChanceMin + (balance.drivenChanceMax - balance.drivenChanceMin) * power;
  const driven = input.random() < drivenChance ? balance.drivenScale : 1;
  const spread = balance.spreadWorst + (balance.spreadBest - balance.spreadWorst) * touch;
  return strength * driven * (1 + (input.random() * 2 - 1) * spread);
}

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

/** logic.md 25.51 CB2: speed of a ball the keeper punches. `reach` is 0–1. */
export function getPunchClearanceSpeed(reach: number, random: BallFlightRandom): number {
  const balance = BALL_FLIGHT_BALANCE;
  return (
    lerp(balance.punchSpeedMin, balance.punchSpeedMax, clamp(reach, 0, 1)) *
    spread(random, balance.headerSpeedSpread)
  );
}

/**
 * logic.md 25.51 CB1 / CB5: seconds a cleared ball flies over `meters`, always
 * from its own speed; one that ends out of play slows down on its way out.
 */
export function getClearanceFlightSeconds(
  meters: number,
  speed: number,
  goesOut = false,
): number {
  return (
    (Math.max(0, meters) / Math.max(1, speed)) *
    (goesOut ? BALL_FLIGHT_BALANCE.outOfPlayTimeScale : 1)
  );
}

/** logic.md 25.51 CB6–CB9: how a player meets the ball inside a frame. */
export const BALL_TOUCH_BALANCE = Object.freeze({
  /** CB7: nobody is drawn running to the ball faster than this (m/s). */
  maxRunSpeed: 7.5,
  /** CB7: time to get going (s). */
  startSeconds: 0.1,
  /** Body to ball at the touch (m): a foot or a head, the keeper's hands. */
  bodyMeters: 0.5,
  handsMeters: 1,
  /** CB8: a pass that is cut out comes in this much slower than one that arrives. */
  cutPaceScale: 1.25,
  /** CB8: shortest way in, and the touch he takes afterwards. */
  minIncomingSeconds: 0.35,
  controlSeconds: 0.4,
  controlMeters: 1.4,
  /** CB9: the last part of the flight towards the man who gets there first. */
  driftSpeed: 5,
  maxDriftSpeed: 12,
  maxDriftSeconds: 0.45,
  minDriftSeconds: 0.25,
});

/** CB7: seconds he needs to be a body's length from the ball. */
export function getTouchRunSeconds(input: {
  from: BallFlightPoint;
  point: BallFlightPoint;
  sprintSpeed: number;
  bodyMeters?: number;
}): number {
  const balance = BALL_TOUCH_BALANCE;
  const run = metersBetween(input.from, input.point) - (input.bodyMeters ?? balance.bodyMeters);
  if (run <= 0) return 0;
  return balance.startSeconds + run / clamp(input.sprintSpeed, 4, balance.maxRunSpeed);
}

/** Where his body is when he plays the ball at `point`: a body's length short of it. */
export function getTouchBodySpot(
  from: BallFlightPoint,
  point: BallFlightPoint,
  bodyMeters: number = BALL_TOUCH_BALANCE.bodyMeters,
): BallFlightPoint {
  return metersBetween(from, point) <= bodyMeters
    ? { x: from.x, y: from.y }
    : stepAlong(point, from, bodyMeters);
}

/**
 * CB9: the ball is already where the duel is. It flies on towards the man who
 * gets to it while he steps in; both meet at `point` after `seconds`.
 */
export function planTouchAtBall(input: {
  ball: BallFlightPoint;
  from: BallFlightPoint;
  sprintSpeed: number;
  bodyMeters?: number;
}): { point: BallFlightPoint; seconds: number } {
  const balance = BALL_TOUCH_BALANCE;
  const body = input.bodyMeters ?? balance.bodyMeters;
  const gap = metersBetween(input.from, input.ball) - body;
  if (gap <= 0) return { point: { ...input.ball }, seconds: balance.minDriftSeconds };
  const run = clamp(input.sprintSpeed, 4, balance.maxRunSpeed);
  // Both close the gap: he after getting going, the ball all the time.
  const closing = (ballSpeed: number) =>
    (gap + run * balance.startSeconds) / (run + ballSpeed);
  let ballSpeed: number = balance.driftSpeed;
  let seconds = closing(ballSpeed);
  if (seconds > balance.maxDriftSeconds) {
    ballSpeed = clamp(
      (gap - run * (balance.maxDriftSeconds - balance.startSeconds)) / balance.maxDriftSeconds,
      balance.driftSpeed,
      balance.maxDriftSpeed,
    );
    seconds = closing(ballSpeed);
  }
  seconds = Math.max(balance.minDriftSeconds, seconds);
  return {
    point: stepAlong(input.ball, input.from, Math.min(gap, ballSpeed * seconds)),
    seconds,
  };
}

/** CB8: he takes the ball a step on, the way he was running and towards his attack. */
export function getCutOutTouch(input: {
  from: BallFlightPoint;
  point: BallFlightPoint;
  attackDirection: number;
}): { ball: BallFlightPoint; body: BallFlightPoint } {
  const balance = BALL_TOUCH_BALANCE;
  const run = {
    x: (input.point.x - input.from.x) * METERS_PER_UNIT_X,
    y: (input.point.y - input.from.y) * METERS_PER_UNIT_Y,
  };
  const length = Math.hypot(run.x, run.y);
  const share = length > 0.3 ? 1 / length : 0;
  const heading = { x: run.x * share, y: run.y * share + input.attackDirection * 0.6 };
  const size = Math.max(1e-6, Math.hypot(heading.x, heading.y));
  const ahead = (meters: number) => ({
    x: clamp(input.point.x + ((heading.x / size) * meters) / METERS_PER_UNIT_X, 4.6, 95.4),
    y: clamp(input.point.y + ((heading.y / size) * meters) / METERS_PER_UNIT_Y, 4.6, 95.4),
  });
  return {
    ball: ahead(balance.controlMeters),
    body: ahead(balance.controlMeters - balance.bodyMeters),
  };
}

/** BF3: presentation time (ms) of a kicked clearance over `meters`. */
export function getKickedClearanceDurationMs(
  meters: number,
  speed: number,
  goesOut = false,
): number {
  return Math.round(
    (BALL_FLIGHT_BALANCE.kickedContactSeconds + getClearanceFlightSeconds(meters, speed, goesOut)) *
      1000,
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

/** logic.md 25.37 LB2: m/s a ground pass still has when it reaches its target. */
export function getGroundPassArrivalSpeed(meters: number): number {
  return clamp(5 + Math.max(0, meters) * 0.2, 6, 12);
}

export const ROLLING_RECEIVE_BALANCE = Object.freeze({
  /** Closer than this (m) he is already at the ball. */
  atBallMeters: 0.35,
  /** He meets the ball at most this much later than his straight run to it (s). */
  maxLateSeconds: 0.15,
  /** Further than this run (s) one receive frame cannot show it: the race decides. */
  reachSeconds: 0.95,
  /** The receive frame lasts at least / at most (ms). */
  minFrameMs: 400,
  maxFrameMs: 1_000,
  /** Body behind the ball when he takes it (m). */
  bodyBehindBallMeters: 0.55,
});

/**
 * logic.md 25.37 LB1–LB2: a rolling ball keeps its direction and slows; the
 * taker runs to where he meets it. When he would meet it much later than his
 * straight run, it runs on only that far (he stretches for it). Never behind
 * the ball's own direction of travel.
 */
export function getRollingReceiveMeeting(input: {
  ball: BallFlightPoint;
  /** Pitch-unit direction the ball travels; null when it stands still. */
  heading: BallFlightPoint | null;
  /** m/s it still has. */
  ballSpeed: number;
  receiver: BallFlightPoint;
  receiverSpeed: number;
}): { ball: BallFlightPoint; runSeconds: number } | null {
  const balance = ROLLING_RECEIVE_BALANCE;
  const speed = Math.max(1, input.receiverSpeed);
  const gap = metersBetween(input.receiver, input.ball);
  if (gap < balance.atBallMeters) return null;
  const direct = gap / speed;
  if (direct > balance.reachSeconds) return null;
  const heading = input.heading;
  const ballAt = (seconds: number) =>
    heading && input.ballSpeed > 0
      ? rollBall({ from: input.ball, heading, speed: input.ballSpeed, seconds }).point
      : input.ball;
  const allowed = Math.min(balance.reachSeconds, direct + balance.maxLateSeconds);
  // Earliest moment he can be where the ball is.
  let meetSeconds = -1;
  for (let seconds = 0; seconds <= balance.reachSeconds + 1e-9; seconds += 0.02) {
    if (metersBetween(input.receiver, ballAt(seconds)) / speed <= seconds) {
      meetSeconds = seconds;
      break;
    }
  }
  if (meetSeconds >= 0 && meetSeconds <= allowed) {
    return { ball: ballAt(meetSeconds), runSeconds: meetSeconds };
  }
  // He stretches for it: it gets no further than he can reach in `allowed`.
  let stopAt = 0;
  for (let seconds = 0; seconds <= allowed + 1e-9; seconds += 0.02) {
    if (metersBetween(input.receiver, ballAt(seconds)) / speed <= allowed) stopAt = seconds;
  }
  const point = ballAt(stopAt);
  return { ball: point, runSeconds: metersBetween(input.receiver, point) / speed };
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
