/**
 * logic.md 25.56 (ST1–ST6): which kind of shot a situation allows and how much
 * it asks for it. A driven shot needs room to swing the leg, a curled one an
 * open body and a yard of space, a ball in the air is met with the head; the
 * plain shot is for everything else. Pure numbers in, weights out: which one he
 * picks is drawn by the caller.
 */

type Point = { x: number; y: number };

/** The kinds an ordinary shot (no skill) can be, as the attacking AI names them. */
export type OrdinaryShotStyle = "normal" | "placed" | "power" | "long_range" | "first_time";

export const SHOT_TYPE_BALANCE = Object.freeze({
  /** ST1: an opponent this near (metres) leaves no room for the back-swing. */
  strikeRoomMeters: 3,
  /** ST1: the back-swing (seconds); an opponent who gets this near (metres) in that time closes it. */
  windUpSeconds: 0.35,
  smotherMeters: 1,
  /** ST1: how readily he hits it hard when he can, close in and from longShotMeters. */
  powerNear: 0.45,
  powerFar: 1.9,
  powerNearMeters: 11,
  longShotMeters: 26,
  /** ST3: room (metres) and body angle a curled shot needs, and where it belongs (metres to goal). */
  curlRoomMeters: 1.5,
  curlMinAlignment: 0.6,
  curlFromMeters: 8,
  curlToMeters: 22,
  curlFadeMeters: 5,
  curlWeight: 1.1,
  /** ST3: per 100 points of finishing and technique above 70. */
  curlSkill: 2.2,
  /** ST3: a curled shot in the hands of an average finisher is worth this much more, ± by his skill. */
  curlDanger: 1.38,
  curlDangerSkill: 0.5,
  /** ST5: how far (metres to goal) a ball in the air is headed at goal. */
  headerMaxMeters: 16,
  /** Weight of a first-time finish of a ground ball. */
  firstTimeWeight: 0.9,
  /** Score the kinds he did not pick are behind by. */
  notPickedPenalty: 8,
});

const X_METERS = 0.68;
const Y_METERS = 1.05;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export type ShotOpponent = {
  position: Point;
  /** Pitch units per second. */
  velocity: Point;
  /** 0–100. */
  speed: number;
  acceleration: number;
};

/** ST1: metres to the nearest outfield opponent, 99 without one. */
export function getShooterRoom(ball: Point, opponents: ReadonlyArray<{ position: Point }>): number {
  return Math.min(
    99,
    ...opponents.map((opponent) =>
      Math.hypot((opponent.position.x - ball.x) * X_METERS, (opponent.position.y - ball.y) * Y_METERS),
    ),
  );
}

/**
 * ST1: is there room to swing the leg? Not with an outfield opponent within
 * `strikeRoomMeters`, nor with one who is on him before the foot comes through:
 * from the way he runs now, his speed and his acceleration.
 */
export function hasRoomToStrike(ball: Point, opponents: readonly ShotOpponent[]): boolean {
  const balance = SHOT_TYPE_BALANCE;
  const seconds = balance.windUpSeconds;
  return opponents.every((opponent) => {
    const dx = (ball.x - opponent.position.x) * X_METERS;
    const dy = (ball.y - opponent.position.y) * Y_METERS;
    const meters = Math.hypot(dx, dy);
    if (meters < balance.strikeRoomMeters) return false;
    const closing =
      (opponent.velocity.x * X_METERS * dx + opponent.velocity.y * Y_METERS * dy) / meters;
    const topSpeed = 6 + (clamp(opponent.speed, 0, 100) / 100) * 3.2;
    const pickUp = 3 + (clamp(opponent.acceleration, 0, 100) / 100) * 3;
    const run = Math.min(
      topSpeed * seconds,
      Math.max(0, closing * seconds + 0.5 * pickUp * seconds * seconds),
    );
    return meters - run > balance.smotherMeters;
  });
}

/** ST3: 0–1, how much of a curling position it is: range, body angle and a yard of room. */
export function getCurlFit(input: {
  distanceMeters: number;
  roomMeters: number;
  bodyAlignment: number;
}): number {
  const balance = SHOT_TYPE_BALANCE;
  if (input.roomMeters < balance.curlRoomMeters || input.bodyAlignment < balance.curlMinAlignment) {
    return 0;
  }
  const outside = Math.max(
    0,
    balance.curlFromMeters - input.distanceMeters,
    input.distanceMeters - balance.curlToMeters,
  );
  return (
    clamp(1 - outside / balance.curlFadeMeters, 0, 1) *
    clamp(0.5 + (input.roomMeters - balance.curlRoomMeters) / 4, 0.5, 1) *
    clamp(input.bodyAlignment, 0, 1)
  );
}

/** ST3: 0.8–1.3, how good a curler he is: finishing, technique and the foot it falls to. */
export function getCurlQuality(input: { finish: number; technique: number; footFit: number }): number {
  const skill = (input.finish * 0.55 + input.technique * 0.45 - 70) / 100;
  return clamp(1 + skill * 0.9 + (input.footFit - 0.85) * 0.5, 0.8, 1.3);
}

/** ST3: what a curled shot is worth against a plain one from the same spot. */
export function getCurlDanger(quality: number): number {
  const balance = SHOT_TYPE_BALANCE;
  return balance.curlDanger + balance.curlDangerSkill * (quality - 1);
}

/** ST2–ST3: how much the situation asks for each kind; 0 = not on. */
export function getShotStyleWeights(input: {
  distanceMeters: number;
  roomMeters: number;
  bodyAlignment: number;
  hasRoomToStrike: boolean;
  /** A ground ball played first time. */
  isFirstTouch: boolean;
  finish: number;
  technique: number;
  shotPower: number;
}): Record<"normal" | "placed" | "power" | "first_time", number> {
  const balance = SHOT_TYPE_BALANCE;
  const skill = (input.finish * 0.55 + input.technique * 0.45 - 70) / 100;
  const far = clamp(
    (input.distanceMeters - balance.powerNearMeters) /
      (balance.longShotMeters - balance.powerNearMeters),
    0,
    1,
  );
  return {
    normal: 1,
    placed:
      balance.curlWeight * getCurlFit(input) * clamp(1 + balance.curlSkill * skill, 0.35, 1.7),
    power: input.hasRoomToStrike
      ? (balance.powerNear + (balance.powerFar - balance.powerNear) * far) *
        clamp(1 + (input.shotPower - 70) / 60, 0.5, 1.5)
      : 0,
    first_time: input.isFirstTouch
      ? balance.firstTimeWeight * clamp(0.6 + input.technique / 175, 0.6, 1.2)
      : 0,
  };
}

/** Draws one key by weight; `roll` is 0–1. */
export function pickShotStyle<T extends string>(weights: Record<T, number>, roll: number): T {
  const entries = (Object.entries(weights) as [T, number][]).filter(([, weight]) => weight > 0);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let left = clamp(roll, 0, 0.999999) * total;
  for (const [key, weight] of entries) {
    left -= weight;
    if (left < 0) return key;
  }
  return entries[entries.length - 1][0];
}
