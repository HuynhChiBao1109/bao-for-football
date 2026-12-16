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

export type InterceptionPoint = { x: number; y: number };

export type InterceptionDefender = {
  id: number;
  position: InterceptionPoint;
  velocity: InterceptionPoint;
  /** 0–100 attributes. */
  speed: number;
  acceleration: number;
  tackle: number;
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
};

export type PassInterceptionResult = {
  defenderId: number;
  point: InterceptionPoint;
  kind: "lane" | "reception" | "aerial";
  chance: number;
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
  /** Pitch units of advantage that turn a reception contest fully. */
  receptionDistanceScale: 5,
  maxReceptionChance: 0.75,
  /** Even contest at the landing point, per lofted style. Crosses land among defenders. */
  aerialBaseChance: { long: 0.46, switch: 0.4, lob: 0.44, cross: 0.6 } as Record<string, number>,
  aerialDistanceScale: 7,
  maxAerialChance: 0.78,
  /** Landing-zone radius in which defenders can contest a lofted pass. */
  aerialContestRadius: 9,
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
  return clamp(1 + (defender.tackle - passerAccuracy) / 160, 0.7, 1.3);
}

type Candidate = PassInterceptionResult & { order: number };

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
    const defenderToBall = distance(start, input.to);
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
    qualityFactor(defender, input.passerAccuracy);
  return chance > 0
    ? {
        defenderId: defender.id,
        point: { ...input.to },
        kind: "aerial",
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
      const { order: _order, ...result } = candidate;
      return result;
    }
  }
  return null;
}

/** Probability that the pass is intercepted (for tests and calibration). */
export function estimatePassInterceptionChance(
  input: Omit<PassInterceptionInput, "random">,
): number {
  const lofted = isLoftedPassStyle(input.passStyle);
  const withRandom = { ...input, random: () => 0 };
  const survival = input.defenders
    .map((defender) =>
      lofted ? aerialCandidate(withRandom, defender) : groundCandidate(withRandom, defender),
    )
    .filter((candidate): candidate is Candidate => Boolean(candidate))
    .reduce((acc, candidate) => acc * (1 - candidate.chance), 1);
  return 1 - survival;
}
