/**
 * Pass interception (plan.md 1.5).
 *
 * The old resolver treated any defender close to the pass segment, including
 * the marker standing next to the receiver, as "on the lane", then capped the
 * risk of short passes at 72 % while multiplying long passes below the
 * interception threshold. Short passes were cut out ~60 % of the time and long
 * balls almost never.
 *
 * This model works from real positions and velocities:
 * - Ground passes: a defender intercepts at the closest point of the ball path
 *   only if he can get there (reaction + run) before the ball does, and before
 *   the receiver would control it.
 * - Near the receiver it becomes a reception contest: the defender must be
 *   closer to the ball's arrival point than the receiver.
 * - Lofted passes (long, switch, lob, cross) fly over the lane and can only be
 *   won around the landing point.
 */

import { getJumpReach } from "./match-jump-reach.util";
import { estimateAerialDuel, type AerialDuelPlayer } from "./match-aerial-duel.util";

export type InterceptionPoint = { x: number; y: number };

export type InterceptionDefender = {
  id: number;
  position: InterceptionPoint;
  velocity: InterceptionPoint;
  /** 0–100 attributes. */
  speed: number;
  acceleration: number;
  tackle: number;
  /** logic.md 5.0: the aerial contest uses jump and heading when known. */
  jumping?: number;
  /** logic.md 25.63 JR1: centimetres. */
  height?: number;
  heading?: number;
  balance?: number;
  /** logic.md 25.66 DE2: share of the passes within reach he goes for; missing = all. */
  engagement?: number;
};

export type PassInterceptionStyle =
  | "short"
  | "back"
  | "one_touch"
  | "one_two"
  | "through"
  | "cut_back"
  | "long"
  | "switch"
  | "lob"
  | "cross";

export type PassInterceptionInput = {
  from: InterceptionPoint;
  to: InterceptionPoint;
  receiverPosition: InterceptionPoint;
  passStyle: PassInterceptionStyle | string;
  /** Passer accuracy, 0–100 (pass / vision, or long pass for lofted balls). */
  passerAccuracy: number;
  defenders: InterceptionDefender[];
  random: () => number;
  /** logic.md 25.21: with these a lofted pass is priced as an aerial duel. */
  receiver?: AerialDuelPlayer;
  attackDirection?: -1 | 1;
};

export type PassInterceptionResult = {
  defenderId: number;
  point: InterceptionPoint;
  kind: "lane" | "reception" | "aerial";
  chance: number;
  /** False: he only gets a touch and the ball spins loose (logic.md 25.4, P4). */
  isControlled: boolean;
};

export const PASS_INTERCEPTION_BALANCE = Object.freeze({
  /** Ball speed along the ground / in the air, pitch units per second. */
  groundPassSpeed: 30,
  loftedPassSpeed: 24,
  /** Seconds before a defender reacts to the pass. */
  reactionSeconds: 0.22,
  /** Distance a defender covers by stretching or sliding, pitch units. */
  reach: 1.7,
  /** Defender running speed range (pitch units per second) from the speed stat. */
  minRunSpeed: 6,
  runSpeedBySpeedStat: 6,
  /** Lane points this close to the passer are pressure, handled by tackles. */
  minimumLaneT: 0.08,
  /** From this fraction of the path on, it is a reception contest. */
  receptionT: 0.85,
  /** Converts the time margin (s) into a chance. */
  marginScale: 1.5,
  laneBaseChance: 0.45,
  maxLaneChance: 0.85,
  receptionBaseChance: 0.42,
  /** K12: ground a defender loses turning to chase a ball played behind him. */
  throughTurnUnits: 3.2,
  /** Pitch units of advantage that turn a reception contest fully. */
  receptionDistanceScale: 5,
  maxReceptionChance: 0.75,
  /** Even contest at the landing point, per lofted style. Crosses land among defenders. */
  aerialBaseChance: { long: 0.46, switch: 0.4, lob: 0.44, cross: 0.6 } as Record<string, number>,
  aerialDistanceScale: 7,
  maxAerialChance: 0.78,
  /** Landing-zone radius in which defenders can contest a lofted pass. */
  aerialContestRadius: 9,
  /** P3 / P4: share of cut-out passes that are controlled, rising with the time to spare. */
  cleanLaneBase: 0.52,
  cleanLanePerSecond: 0.9,
  cleanReceptionShare: 0.66,
  /** P2: a ground pass charged down by an opponent right in front of the passer. */
  blockDistance: 3.8,
  blockHalfWidth: 1.5,
  blockChance: 0.22,
  /** P5: misplaced passes. */
  misplacedBase: 0.018,
  misplacedSkill: 0.14,
  misplacedPressure: 0.075,
  misplacedLength: 0.1,
  misplacedStyle: {
    through: 0.035,
    one_touch: 0.03,
    cross: 0.06,
    long: 0.03,
    switch: 0.03,
    lob: 0.04,
  } as Record<string, number>,
  maxMisplacedChance: 0.34,
});

const LOFTED_STYLES = new Set(["long", "switch", "lob", "cross"]);

export function isLoftedPassStyle(style: string) {
  return LOFTED_STYLES.has(style);
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function distance(left: InterceptionPoint, right: InterceptionPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function projectOnSegment(
  point: InterceptionPoint,
  start: InterceptionPoint,
  end: InterceptionPoint,
) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared > 0
      ? clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1)
      : 0;
  return { t, point: { x: start.x + dx * t, y: start.y + dy * t } };
}

function runSpeed(defender: InterceptionDefender) {
  const balance = PASS_INTERCEPTION_BALANCE;
  return (
    balance.minRunSpeed +
    (clamp(defender.speed, 0, 100) / 100) * balance.runSpeedBySpeedStat * 0.7 +
    (clamp(defender.acceleration, 0, 100) / 100) * balance.runSpeedBySpeedStat * 0.3
  );
}

/** Where the defender will be when he reacts. */
function reactedPosition(defender: InterceptionDefender): InterceptionPoint {
  const seconds = PASS_INTERCEPTION_BALANCE.reactionSeconds;
  return {
    x: defender.position.x + defender.velocity.x * seconds,
    y: defender.position.y + defender.velocity.y * seconds,
  };
}

/** Scales a chance by defender reading of the game vs passer accuracy. */
function qualityFactor(defender: InterceptionDefender, passerAccuracy: number) {
  // logic.md 25.66 DE2: a poor tackler reads few of them (was / 160, never below 0.7).
  const gap = defender.tackle - passerAccuracy;
  return clamp(1 + gap / (gap < 0 ? 100 : 160), 0.5, 1.3) * (defender.engagement ?? 1);
}

/** In the air the defender's jump and heading count as much as his tackling. */
function aerialQualityFactor(defender: InterceptionDefender, passerAccuracy: number) {
  const aerial =
    defender.jumping != null && defender.heading != null
      ? defender.tackle * 0.3 + getJumpReach({ jumping: defender.jumping, height: defender.height }) * 0.4 + defender.heading * 0.3
      : defender.tackle;
  return clamp(1 + (aerial - passerAccuracy) / 160, 0.7, 1.3);
}

/** K12: a defender caught square has to turn; one already running back does not. */
function getTurnDelay(input: PassInterceptionInput, defender: InterceptionDefender) {
  if (input.passStyle !== "through") return 0;
  const dx = input.to.x - defender.position.x;
  const dy = input.to.y - defender.position.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return 0;
  const towardBall = (defender.velocity.x * dx + defender.velocity.y * dy) / length;
  return PASS_INTERCEPTION_BALANCE.throughTurnUnits * (1 - clamp(towardBall / 5, 0, 1));
}

type Candidate = PassInterceptionResult & { order: number; cleanShare: number };

function groundCandidate(
  input: PassInterceptionInput,
  defender: InterceptionDefender,
): Candidate | null {
  const balance = PASS_INTERCEPTION_BALANCE;
  const start = reactedPosition(defender);
  const projection = projectOnSegment(start, input.from, input.to);
  if (projection.t < balance.minimumLaneT) return null;

  const pathLength = distance(input.from, input.to);
  const ballSeconds = (pathLength * projection.t) / balance.groundPassSpeed;
  const gap = Math.max(0, distance(start, projection.point) - balance.reach);
  const defenderSeconds = balance.reactionSeconds + gap / runSpeed(defender);
  const margin = ballSeconds - defenderSeconds;

  if (projection.t >= balance.receptionT) {
    // Reception contest: whoever is nearer the arrival point gets there first.
    const defenderToBall = distance(start, input.to) + getTurnDelay(input, defender);
    const receiverToBall = distance(input.receiverPosition, input.to);
    const advantage = receiverToBall - defenderToBall;
    const chance =
      clamp(
        balance.receptionBaseChance + advantage / balance.receptionDistanceScale,
        0,
        balance.maxReceptionChance,
      ) * qualityFactor(defender, input.passerAccuracy);
    return advantage > -1.5 && chance > 0
      ? {
          defenderId: defender.id,
          point: { ...input.to },
          kind: "reception",
          isControlled: true,
          cleanShare: balance.cleanReceptionShare,
          chance: clamp(chance, 0, balance.maxReceptionChance),
          order: projection.t,
        }
      : null;
  }

  if (margin < -0.4) return null;
  const chance =
    clamp(balance.laneBaseChance + margin * balance.marginScale, 0, balance.maxLaneChance) *
    qualityFactor(defender, input.passerAccuracy);
  return chance > 0
    ? {
        defenderId: defender.id,
        point: projection.point,
        kind: "lane",
        isControlled: true,
        cleanShare: clamp(balance.cleanLaneBase + margin * balance.cleanLanePerSecond, 0.25, 0.92),
        chance: clamp(chance, 0, balance.maxLaneChance),
        order: projection.t,
      }
    : null;
}

function aerialCandidate(
  input: PassInterceptionInput,
  defender: InterceptionDefender,
): Candidate | null {
  const balance = PASS_INTERCEPTION_BALANCE;
  const flightSeconds = distance(input.from, input.to) / balance.loftedPassSpeed;
  const start = reactedPosition(defender);
  // A lofted ball gives defenders the flight time to move under it.
  const covered = Math.max(0, flightSeconds - balance.reactionSeconds) * runSpeed(defender);
  const defenderToLanding = Math.max(0, distance(start, input.to) - covered * 0.55);
  if (defenderToLanding > balance.aerialContestRadius) return null;
  const receiverToLanding = Math.max(
    0,
    distance(input.receiverPosition, input.to) - covered * 0.55,
  );
  const advantage = receiverToLanding - defenderToLanding;
  const base = balance.aerialBaseChance[input.passStyle] ?? balance.aerialBaseChance.long;
  const chance =
    clamp(base + advantage / balance.aerialDistanceScale, 0, balance.maxAerialChance) *
    aerialQualityFactor(defender, input.passerAccuracy);
  return chance > 0
    ? {
        defenderId: defender.id,
        point: { ...input.to },
        kind: "aerial",
        isControlled: true,
        cleanShare: 1,
        chance: clamp(chance, 0, balance.maxAerialChance),
        order: 1,
      }
    : null;
}

/**
 * Returns the defender who wins the ball, or null when the pass arrives.
 * Defenders are tried in the order the ball reaches them, so the first one on
 * the path gets the first chance.
 */
export function resolvePassInterception(
  input: PassInterceptionInput,
): PassInterceptionResult | null {
  const lofted = isLoftedPassStyle(input.passStyle);
  const candidates = input.defenders
    .map((defender) =>
      lofted ? aerialCandidate(input, defender) : groundCandidate(input, defender),
    )
    .filter((candidate): candidate is Candidate => Boolean(candidate))
    .sort((left, right) => left.order - right.order || left.defenderId - right.defenderId);

  for (const candidate of candidates) {
    if (input.random() < candidate.chance) {
      const { order: _order, cleanShare, ...result } = candidate;
      return { ...result, isControlled: cleanShare >= 1 || input.random() < cleanShare };
    }
  }
  return null;
}

/** P2: the opponent in front of the passer gets a leg in the way. */
export function resolvePassBlock(
  input: Pick<PassInterceptionInput, "from" | "to" | "passStyle" | "defenders" | "random">,
): { defenderId: number; point: InterceptionPoint } | null {
  const balance = PASS_INTERCEPTION_BALANCE;
  if (isLoftedPassStyle(input.passStyle)) return null;
  const length = distance(input.from, input.to);
  if (length < 0.5) return null;
  const heading = {
    x: (input.to.x - input.from.x) / length,
    y: (input.to.y - input.from.y) / length,
  };
  const blocker = input.defenders
    .map((defender) => {
      const offset = {
        x: defender.position.x - input.from.x,
        y: defender.position.y - input.from.y,
      };
      const ahead = offset.x * heading.x + offset.y * heading.y;
      const aside = Math.abs(offset.x * heading.y - offset.y * heading.x);
      return { defender, ahead, aside };
    })
    .filter(
      (item) =>
        item.ahead > 0.6 &&
        item.ahead <= Math.min(balance.blockDistance, length) &&
        item.aside <= balance.blockHalfWidth,
    )
    .sort((left, right) => left.ahead - right.ahead)[0];
  if (!blocker) return null;
  const chance =
    balance.blockChance *
    (1 - blocker.ahead / (balance.blockDistance * 1.6)) *
    // DE2: whoever stands there may be hit, but few forwards stick out a leg.
    (0.4 + 0.6 * (blocker.defender.engagement ?? 1));
  if (input.random() >= chance) return null;
  return {
    defenderId: blocker.defender.id,
    point: {
      x: input.from.x + heading.x * blocker.ahead,
      y: input.from.y + heading.y * blocker.ahead,
    },
  };
}

/** P5: how likely the pass is over-hit, under-hit or off line. */
export function getMisplacedPassChance(input: {
  passerAccuracy: number;
  /** 0–1: how close the nearest opponent is to the passer. */
  pressure: number;
  passDistance: number;
  passStyle: PassInterceptionStyle | string;
}) {
  const balance = PASS_INTERCEPTION_BALANCE;
  return clamp(
    balance.misplacedBase +
      clamp((88 - input.passerAccuracy) / 100, 0, 0.6) * balance.misplacedSkill +
      clamp(input.pressure, 0, 1) * balance.misplacedPressure +
      clamp((input.passDistance - 18) / 45, 0, 1) * balance.misplacedLength +
      (balance.misplacedStyle[input.passStyle] ?? 0),
    0.005,
    balance.maxMisplacedChance,
  );
}

/** P5: where a misplaced pass ends up: mostly too long or too short, partly off line. */
export function getMisplacedPassTarget(input: {
  from: InterceptionPoint;
  to: InterceptionPoint;
  random: () => number;
}): InterceptionPoint {
  const length = Math.max(1, distance(input.from, input.to));
  const heading = {
    x: (input.to.x - input.from.x) / length,
    y: (input.to.y - input.from.y) / length,
  };
  const size = 3.5 + clamp(length / 45, 0, 1) * 5.5 * (0.5 + input.random() * 0.5);
  const along = (input.random() < 0.62 ? 1 : -0.8) * size * (0.35 + input.random() * 0.65);
  const aside = (input.random() * 2 - 1) * size;
  return {
    x: clamp(input.to.x + heading.x * along - heading.y * aside, 1.5, 98.5),
    y: clamp(input.to.y + heading.y * along + heading.x * aside, 1.5, 98.5),
  };
}

/** Probability that the pass is intercepted (for tests and calibration). */
export function estimatePassInterceptionChance(
  input: Omit<PassInterceptionInput, "random">,
): number {
  const lofted = isLoftedPassStyle(input.passStyle);
  if (lofted && input.receiver && input.attackDirection) {
    // AD9: the chance of losing the ball where the lofted pass comes down.
    return estimateAerialDuel({
      from: input.from,
      landing: input.to,
      passStyle: input.passStyle,
      receiver: input.receiver,
      defenders: input.defenders,
      attackDirection: input.attackDirection,
    }).lossChance;
  }
  const withRandom = { ...input, random: () => 0 };
  const survival = input.defenders
    .map((defender) =>
      lofted ? aerialCandidate(withRandom, defender) : groundCandidate(withRandom, defender),
    )
    .filter((candidate): candidate is Candidate => Boolean(candidate))
    .reduce((acc, candidate) => acc * (1 - candidate.chance), 1);
  return 1 - survival;
}
