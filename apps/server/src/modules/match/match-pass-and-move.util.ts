/**
 * logic.md 26.10: pass and move. After a pass the passer usually does not stay
 * on the line he passed along (where the receiver can only play it straight
 * back): he runs to a spot that gives the receiver a new angle.
 *
 * Everything here is a chance or a weighted score, never an on/off rule:
 * moving after a short pass is easy, so nearly everybody does it; vision makes
 * the chosen spot better, fatigue and long passes make the run less likely.
 */
import { metersBetween, PITCH } from "./match-pitch.util";
import { toMatchRole } from "./match-roles.util";

export type PassAndMovePoint = { x: number; y: number };
export type PassAndMoveSide = "home" | "away";

export const PASS_AND_MOVE_BALANCE = Object.freeze({
  /** PM1: chance a fresh player makes the run after a short pass. */
  baseMoveChance: 0.92,
  /** PM1: the chance starts to fall after a pass this long (metres)... */
  fullChancePassMeters: 22,
  /** ...and is down to minLongPassShare of it at this length. */
  lowChancePassMeters: 40,
  minLongPassShare: 0.2,
  /** PM1: share of the chance kept by an exhausted player (stamina ratio 0). */
  exhaustedMoveShare: 0.55,
  /** PM1: rings round the receiver the new spot is picked from (metres). */
  supportRingsMeters: [10, 13, 16, 18] as readonly number[],
  angleSteps: 24,
  /** PM1: angle change from the old line that counts fully (degrees). */
  fullAngleChangeDegrees: 75,
  /** PM1: below this angle change the spot counts against itself. */
  neutralAngleChangeDegrees: 30,
  /** PM1: a run this long is comfortable; longer runs cost more. */
  comfortableRunMeters: 16,
  /** PM1: lane clearance (metres) that counts fully. */
  openLaneMeters: 6,
  /** PM1: a teammate closer than this to the spot makes it crowded. */
  teammateSpacingMeters: 8,
  /** PM2: CB and DM: going further forward than this costs more and more. */
  deepRoleForwardMeters: 6,
  /** PM1: precision of the pick: weight temperature at vision 0 and vision 100. */
  pickTemperatureLowVision: 0.35,
  pickTemperatureHighVision: 0.08,
  /** PM6: frames the run stays active, also while the receiver keeps the ball. */
  durationTicks: 6,
  /** PM3: the passer counts as having left the old line once this far from it. */
  movedAwayMeters: 8,
});

/** PM2: how much each role wants the new spot to be further forward. */
const PROGRESSION_WEIGHT: Record<string, number> = {
  CB: 0.15,
  DM: 0.3,
  FB: 0.6,
  CM: 0.7,
  AM: 1,
  W: 1,
  ST: 1,
};

export type PassAndMoveInput = {
  side: PassAndMoveSide;
  passerId: number;
  passerRole: string;
  /** Where the passer stands when he plays the ball. */
  origin: PassAndMovePoint;
  receiverId: number;
  /** Where the receiver will take the ball. */
  receiveSpot: PassAndMovePoint;
  teammates: { id: number; position: PassAndMovePoint }[];
  opponents: { position: PassAndMovePoint }[];
  /** 0–100: reads where the new angle is (precision of the pick). */
  vision: number;
  /** 0–100: a quick player accepts a longer run. */
  acceleration: number;
  /** 0–1: a tired player makes the run less often. */
  staminaRatio: number;
  random: () => number;
};

const toMeters = (point: PassAndMovePoint) => ({
  x: (point.x / PITCH.coordinateMax) * PITCH.widthMeters,
  y: (point.y / PITCH.coordinateMax) * PITCH.lengthMeters,
});

const fromMeters = (point: PassAndMovePoint) => ({
  x: (point.x / PITCH.widthMeters) * PITCH.coordinateMax,
  y: (point.y / PITCH.lengthMeters) * PITCH.coordinateMax,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);

/** Seeded random numbers for the pick (the engine is deterministic). */
export function createPassAndMoveRandom(seed: number): () => number {
  let state = Math.floor(Math.abs(seed)) % 2147483647 || 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Metres from `point` to the segment from → to (all in metres). */
function distanceToSegment(point: PassAndMovePoint, from: PassAndMovePoint, to: PassAndMovePoint) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const share =
    lengthSquared === 0
      ? 0
      : clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared, 0, 1);
  return Math.hypot(point.x - (from.x + dx * share), point.y - (from.y + dy * share));
}

function angleBetweenDegrees(left: PassAndMovePoint, right: PassAndMovePoint) {
  const lengths = Math.hypot(left.x, left.y) * Math.hypot(right.x, right.y);
  if (lengths === 0) return 180;
  return (Math.acos(clamp((left.x * right.x + left.y * right.y) / lengths, -1, 1)) * 180) / Math.PI;
}

/** PM1: chance that the passer makes a run to a new angle after this pass. */
export function getPassAndMoveChance(input: {
  passerRole: string;
  passMeters: number;
  staminaRatio: number;
}) {
  // The keeper stays in his goal: that is his position, not a choice.
  if (toMatchRole(input.passerRole) === "GK") return 0;
  const balance = PASS_AND_MOVE_BALANCE;
  const longPass = clamp01(
    (input.passMeters - balance.fullChancePassMeters) /
      (balance.lowChancePassMeters - balance.fullChancePassMeters),
  );
  const lengthShare = 1 - (1 - balance.minLongPassShare) * longPass;
  const fatigueShare =
    balance.exhaustedMoveShare + (1 - balance.exhaustedMoveShare) * clamp01(input.staminaRatio);
  return balance.baseMoveChance * lengthShare * fatigueShare;
}

/**
 * PM3: how far the passer still is on the line the ball came along: 1 where
 * he passed from, 0 once he is movedAwayMeters from it.
 */
export function getStillOnPassLineShare(current: PassAndMovePoint, origin: PassAndMovePoint) {
  return clamp01(1 - metersBetween(current, origin) / PASS_AND_MOVE_BALANCE.movedAwayMeters);
}

/**
 * PM1–PM2: the spot the passer runs to after his pass, or null when he does
 * not make the run this time (chance) or nothing on the pitch fits.
 */
export function findPassAndMoveSpot(input: PassAndMoveInput): PassAndMovePoint | null {
  const balance = PASS_AND_MOVE_BALANCE;
  const chance = getPassAndMoveChance({
    passerRole: input.passerRole,
    passMeters: metersBetween(input.origin, input.receiveSpot),
    staminaRatio: input.staminaRatio,
  });
  if (input.random() >= chance) return null;

  const role = toMatchRole(input.passerRole);
  const forward = input.side === "home" ? -1 : 1;
  const depthOf = (point: PassAndMovePoint) => point.y * forward;
  const receiver = toMeters(input.receiveSpot);
  const origin = toMeters(input.origin);
  const oldLine = { x: origin.x - receiver.x, y: origin.y - receiver.y };
  const opponents = input.opponents.map((opponent) => toMeters(opponent.position));
  const mates = input.teammates
    .filter((mate) => mate.id !== input.passerId && mate.id !== input.receiverId)
    .map((mate) => toMeters(mate.position));
  // Offside: beyond the second-last opponent and the ball, in their half.
  const opponentDepths = opponents.map(depthOf).sort((left, right) => right - left);
  const offsideDepth = Math.max(opponentDepths[1] ?? -Infinity, depthOf(receiver));
  const halfwayDepth = depthOf({ x: 0, y: PITCH.lengthMeters / 2 });
  const progressionWeight = PROGRESSION_WEIGHT[role] ?? 0.7;
  const isDeepRole = role === "CB" || role === "DM";
  const runCostScale = 1.2 - 0.4 * clamp01(input.acceleration / 100);

  const candidates: { point: PassAndMovePoint; score: number }[] = [];
  for (const radius of balance.supportRingsMeters) {
    for (let step = 0; step < balance.angleSteps; step += 1) {
      const angle = (step / balance.angleSteps) * Math.PI * 2;
      const spot = {
        x: receiver.x + Math.cos(angle) * radius,
        y: receiver.y + Math.sin(angle) * radius,
      };
      const units = fromMeters(spot);
      // The pitch is the only hard limit.
      if (units.x < 4 || units.x > 96 || units.y < 6 || units.y > 94) continue;
      const angleChange = angleBetweenDegrees(oldLine, {
        x: spot.x - receiver.x,
        y: spot.y - receiver.y,
      });
      const run = Math.hypot(spot.x - origin.x, spot.y - origin.y);
      const depth = depthOf(spot);
      const forwardRun = depth - depthOf(origin);
      const lane = Math.min(99, ...opponents.map((opponent) => distanceToSegment(opponent, receiver, spot)));
      const space = Math.min(
        99,
        ...opponents.map((opponent) => Math.hypot(opponent.x - spot.x, opponent.y - spot.y)),
      );
      const nearestMate = Math.min(99, ...mates.map((mate) => Math.hypot(mate.x - spot.x, mate.y - spot.y)));
      const offsideRisk = depth > halfwayDepth ? clamp01((depth - (offsideDepth - 2)) / 2) : 0;
      const score =
        clamp(
          (angleChange - balance.neutralAngleChangeDegrees) /
            (balance.fullAngleChangeDegrees - balance.neutralAngleChangeDegrees),
          -1,
          1,
        ) *
          1.2 +
        clamp((lane - 1) / (balance.openLaneMeters - 1), -0.4, 1) * 1.4 +
        clamp01(space / 8) +
        clamp((depth - depthOf(receiver)) / 18, -0.6, 1) * progressionWeight -
        (isDeepRole ? clamp01((forwardRun - balance.deepRoleForwardMeters) / 6) : 0) -
        offsideRisk * 3 -
        (run / balance.comfortableRunMeters) * 0.5 * runCostScale -
        clamp01((run - balance.comfortableRunMeters) / 6) -
        clamp01((balance.teammateSpacingMeters - nearestMate) / balance.teammateSpacingMeters) * 0.8;
      candidates.push({ point: units, score });
    }
  }
  if (!candidates.length) return null;

  // Vision is precision: a high-vision player nearly always finds the best
  // angle, a low-vision one settles for a decent one more often.
  const temperature =
    balance.pickTemperatureLowVision +
    (balance.pickTemperatureHighVision - balance.pickTemperatureLowVision) *
      clamp01(input.vision / 100);
  const best = Math.max(...candidates.map((candidate) => candidate.score));
  const weights = candidates.map((candidate) => Math.exp((candidate.score - best) / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = input.random() * total;
  let picked = candidates[candidates.length - 1];
  for (let index = 0; index < candidates.length; index += 1) {
    roll -= weights[index];
    if (roll <= 0) {
      picked = candidates[index];
      break;
    }
  }
  return { x: Number(picked.point.x.toFixed(2)), y: Number(picked.point.y.toFixed(2)) };
}
